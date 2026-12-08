import { agent } from "../client.js";

const MAX_PROMPT_LENGTH = 100_000;

export function validateChatInput(body = {}) {
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const answerInput =
    body.answerInput && typeof body.answerInput === "object"
      ? body.answerInput
      : null;
  const responseId =
    typeof body.responseId === "string" ? body.responseId.trim() : "";
  const inputRequestId =
    typeof body.inputRequestId === "string" ? body.inputRequestId.trim() : "";
  if (!prompt && !(answerInput && responseId && inputRequestId))
    return { error: "Write a prompt to get started." };
  if (prompt.length > MAX_PROMPT_LENGTH)
    return { error: "Prompts must be 100,000 characters or fewer." };
  const conversationId =
    typeof body.conversationId === "string" ? body.conversationId.trim() : "";
  if (conversationId.length > 300) return { error: "Invalid conversation ID." };
  return { prompt, conversationId, responseId, inputRequestId, answerInput };
}

export function serializeResponse(response) {
  return {
    id: response.id,
    status: response.status,
    phase: response.fal?.phase ?? "running",
    conversationId: response.fal?.conversation_id ?? null,
    outputText: response.output_text ?? "",
    artifacts: (response.artifacts ?? []).map((artifact) => ({
      id: artifact.id,
      title: artifact.title ?? artifact.name ?? "Generated media",
      files: (artifact.files ?? []).map((file) => ({
        url: file.url,
        mimeType: file.mime_type ?? file.mimeType ?? "",
        role: file.role ?? "",
      })),
    })),
    pendingInputs: response.pending_inputs ?? [],
    error: response.error
      ? {
          message:
            response.error.message ??
            "The agent could not complete this request.",
        }
      : null,
  };
}

export async function* streamAgent({
  prompt,
  conversationId,
  responseId,
  inputRequestId,
  answerInput,
  signal,
}) {
  let stream;
  if (responseId && answerInput && inputRequestId) {
    await agent.responses.answer(responseId, {
      input_request_id: inputRequestId,
      answer: answerInput,
    });
    stream = agent.responses.stream(responseId, { signal });
  } else if (conversationId) {
    stream = agent.stream(
      { conversation: conversationId, input: prompt },
      { signal },
    );
  } else {
    stream = agent.stream({ input: prompt }, { signal });
  }
  for await (const response of stream) yield serializeResponse(response);
}
