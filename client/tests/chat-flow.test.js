import test from "node:test";
import assert from "node:assert/strict";
import { suggestedPrompts, selectSuggestedPrompt } from "../src/services/creativePrompts.js";
import { createConversationTurn, getConversationView } from "../src/services/conversationFlow.js";
import { streamChat } from "../src/services/chatService.js";

async function withFetch(mockFetch, run) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockFetch;
  try { await run(); } finally { globalThis.fetch = originalFetch; }
}

const snapshot = {
  id: "response-1", status: "completed", phase: "finished", conversationId: "conversation-1",
  outputText: "Hello! What would you like to create?", artifacts: [], pendingInputs: [], error: null,
};
const sseResponse = (events) => new Response(events, { status: 200, headers: { "Content-Type": "text/event-stream" } });

for (const prompt of suggestedPrompts) {
  test(`suggestion selects prompt without submitting: ${prompt.title}`, () => {
    let selected = "";
    const result = selectSuggestedPrompt(prompt.copy, (value) => { selected = value; });
    assert.equal(result, true);
    assert.equal(selected, prompt.copy);
  });
}

test("simple prompt creates a visible user turn and working assistant turn", () => {
  const ids = ["user-1", "assistant-1"];
  const turn = createConversationTurn(" hi ", () => ids.shift());
  assert.equal(turn.title, "hi");
  assert.deepEqual(turn.userMessage, { id: "user-1", role: "user", text: "hi", status: "complete" });
  assert.deepEqual(turn.assistantMessage, { id: "assistant-1", role: "assistant", text: "", artifacts: [], status: "streaming" });
  assert.equal(getConversationView([turn.userMessage, turn.assistantMessage]), "chat");
  assert.equal(getConversationView([]), "welcome");
});

test("streamed Agent response is parsed and passed to the conversation", async () => {
  const received = [];
  await withFetch(async () => sseResponse(`data: ${JSON.stringify(snapshot)}\n\nevent: done\ndata: {}\n\n`), async () => {
    await streamChat({ prompt: "hi", onSnapshot: (value) => received.push(value) });
  });
  assert.equal(received.length, 1);
  assert.equal(received[0].outputText, snapshot.outputText);
  assert.equal(received[0].conversationId, "conversation-1");
});

test("HTTP 403 explains fal Agent key permission and preserves retry guidance", async () => {
  await withFetch(async () => new Response(JSON.stringify({ error: "This API key requires the AGENT preset permissions" }), { status: 403 }), async () => {
    await assert.rejects(streamChat({ prompt: "hi", onSnapshot() {} }), /HTTP 403.*Agent permissions.*saved.*retry/i);
  });
});

for (const status of [400, 500]) {
  test(`HTTP ${status} produces a useful chat error`, async () => {
    await withFetch(async () => new Response("not-json", { status }), async () => {
      await assert.rejects(streamChat({ prompt: "hi", onSnapshot() {} }), new RegExp(`HTTP ${status}`));
    });
  });
}

test("network errors become recoverable chat errors", async () => {
  await withFetch(async () => { throw new TypeError("offline"); }, async () => {
    await assert.rejects(streamChat({ prompt: "hi", onSnapshot() {} }), /Could not reach.*saved/i);
  });
});

test("invalid stream JSON is rejected with a useful message", async () => {
  await withFetch(async () => sseResponse("data: {invalid json}\n\n"), async () => {
    await assert.rejects(streamChat({ prompt: "hi", onSnapshot() {} }), /invalid JSON.*saved/i);
  });
});

test("empty body and empty event stream do not masquerade as success", async () => {
  await withFetch(async () => new Response(null, { status: 200 }), async () => {
    await assert.rejects(streamChat({ prompt: "hi", onSnapshot() {} }), /empty response stream/i);
  });
  await withFetch(async () => sseResponse("event: done\ndata: {}\n\n"), async () => {
    await assert.rejects(streamChat({ prompt: "hi", onSnapshot() {} }), /empty response/i);
  });
});

test("streamed errors and unexpected snapshot shapes are handled", async () => {
  await withFetch(async () => sseResponse(`event: error\ndata: ${JSON.stringify({ error: "Agent execution failed" })}\n\n`), async () => {
    await assert.rejects(streamChat({ prompt: "hi", onSnapshot() {} }), /Agent could not complete/i);
  });
  await withFetch(async () => sseResponse("data: {\"outputText\":\"missing status\"}\n\n"), async () => {
    await assert.rejects(streamChat({ prompt: "hi", onSnapshot() {} }), /missing its status/i);
  });
});

test("retry after 403 can recover on a later successful response", async () => {
  let calls = 0;
  const received = [];
  await withFetch(async () => {
    calls += 1;
    if (calls === 1) return new Response("{}", { status: 403 });
    return sseResponse(`data: ${JSON.stringify(snapshot)}\n\n`);
  }, async () => {
    await assert.rejects(streamChat({ prompt: "hi", onSnapshot() {} }), /HTTP 403/);
    await streamChat({ prompt: "hi", onSnapshot: (value) => received.push(value) });
  });
  assert.equal(calls, 2);
  assert.equal(received[0].outputText, snapshot.outputText);
});
