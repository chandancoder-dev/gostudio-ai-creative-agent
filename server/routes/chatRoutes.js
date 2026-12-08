import { Router } from "express";
import { streamAgent, validateChatInput } from "../services/agentService.js";

const router = Router();

router.post("/chat/stream", async (req, res) => {
  const input = validateChatInput(req.body);
  if (input.error) return res.status(400).json({ error: input.error });

  res.status(200);
  res.set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  const controller = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) controller.abort();
  });
  try {
    for await (const snapshot of streamAgent({
      ...input,
      signal: controller.signal,
    })) {
      if (res.destroyed) break;
      res.write(`data: ${JSON.stringify(snapshot)}\n\n`);
    }
    if (!res.destroyed) res.write("event: done\ndata: {}\n\n");
  } catch (error) {
    console.error("Agent stream failed:", error);
    if (!res.destroyed)
      res.write(
        `event: error\ndata: ${JSON.stringify({ error: error.message || "The agent could not complete this request. Check your fal key and try again." })}\n\n`,
      );
  } finally {
    if (!res.destroyed) res.end();
  }
});

router.post("/chat/artifacts/:id", async (req, res) => {
  try {
    const artifact = await (
      await import("../client.js")
    ).agent.artifacts.retrieve(req.params.id);
    res.json({
      id: artifact.id,
      files: (artifact.files ?? []).map((file) => ({
        url: file.url,
        mimeType: file.mime_type ?? file.mimeType ?? "",
      })),
    });
  } catch (error) {
    console.error("Artifact retrieval failed:", error);
    res
      .status(502)
      .json({
        error:
          "Could not retrieve this media. Try refreshing the conversation.",
      });
  }
});

export default router;
