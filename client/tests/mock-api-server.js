import { createServer } from "node:http";

const cors = {
  "Access-Control-Allow-Origin": "http://127.0.0.1:5174",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
};
const server = createServer((request, response) => {
  response.setHeader("Access-Control-Allow-Origin", cors["Access-Control-Allow-Origin"]);
  if (request.method === "OPTIONS") {
    response.writeHead(204, cors);
    response.end();
    return;
  }
  if (request.method !== "POST" || request.url !== "/api/chat/stream") {
    response.writeHead(404, { ...cors, "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: "Test endpoint not found." }));
    return;
  }

  let body = "";
  request.on("data", (chunk) => { body += chunk; });
  request.on("end", () => {
    let payload;
    try { payload = JSON.parse(body); } catch {
      response.writeHead(400, { ...cors, "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "Invalid test request JSON." }));
      return;
    }
    if (payload.prompt === "mock-403") {
      response.writeHead(403, { ...cors, "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "This API key requires the AGENT preset permissions" }));
      return;
    }
    const snapshot = {
      id: `mock-${Date.now()}`,
      status: "completed",
      phase: "finished",
      conversationId: "mock-conversation",
      outputText: `Mock Agent response: ${payload.prompt || "continued conversation"}`,
      artifacts: [],
      pendingInputs: [],
      error: null,
    };
    response.writeHead(200, { ...cors, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" });
    response.write(`data: ${JSON.stringify(snapshot)}\n\n`);
    response.end("event: done\ndata: {}\n\n");
  });
});

server.listen(5001, "127.0.0.1", () => console.log("Local mock chat API listening on 127.0.0.1:5001"));
