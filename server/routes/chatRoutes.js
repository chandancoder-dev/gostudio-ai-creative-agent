import { Router } from "express";
import { falClient } from "../client.js";
import {
  PERMITTED_MODELS,
  streamAgent,
  validateChatInput,
} from "../services/agentService.js";

const router = Router();
const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MIME_TO_EXT = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
};

function isTrustedFalMediaUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "fal.media" || host.endsWith(".fal.media");
  } catch {
    return false;
  }
}

function sanitizeDownloadFilename(rawName, contentType) {
  const base =
    typeof rawName === "string" && rawName.trim()
      ? rawName.trim().replace(/[^a-zA-Z0-9._-]+/g, "-")
      : "creativeflow-generated-image";
  const ext = MIME_TO_EXT[contentType?.split(";")[0]?.trim()?.toLowerCase()];
  if (/\.[a-z0-9]{2,5}$/i.test(base)) return base;
  return `${base}.${ext || "png"}`;
}

router.get("/models", (_req, res) => {
  res.json({ models: PERMITTED_MODELS });
});

router.get("/download", async (req, res) => {
  const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
  if (!rawUrl || !isTrustedFalMediaUrl(rawUrl)) {
    return res.status(400).json({
      error: "Downloads are restricted to trusted fal.media URLs.",
    });
  }
  try {
    const upstream = await fetch(rawUrl, {
      signal: AbortSignal.timeout(15_000),
    });
    if (!upstream.ok) {
      return res.status(502).json({
        error: `Could not download media (HTTP ${upstream.status}).`,
      });
    }
    const contentType =
      upstream.headers.get("content-type") || "application/octet-stream";
    const filename = sanitizeDownloadFilename(req.query.filename, contentType);
    const arrayBuffer = await upstream.arrayBuffer();
    res.set({
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, max-age=300",
    });
    res.send(Buffer.from(arrayBuffer));
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      return res.status(504).json({
        error: "Timed out while retrieving the generated media.",
      });
    }
    console.error("Media download failed:", error);
    res.status(502).json({
      error: "Could not retrieve the generated media for download.",
    });
  }
});

router.post("/upload", async (req, res) => {
  const { dataUrl, fileName, mimeType } = req.body ?? {};
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
    return res.status(400).json({ error: "Select a valid image file to upload." });
  }
  const match = dataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return res.status(400).json({ error: "Invalid image encoding." });
  }
  const resolvedMime = (mimeType || match[1] || "").toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(resolvedMime)) {
    return res.status(400).json({
      error: "Unsupported image format. Please use PNG, JPEG, WebP, or GIF.",
    });
  }
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_UPLOAD_BYTES) {
    return res.status(400).json({
      error: "Image size must be 8 MB or smaller.",
    });
  }
  try {
    const blob = new Blob([buffer], { type: resolvedMime });
    const url = await falClient.storage.upload(blob);
    res.json({
      url,
      mimeType: resolvedMime,
      fileName: typeof fileName === "string" && fileName.trim() ? fileName.trim() : "reference-image",
      sizeBytes: buffer.byteLength,
    });
  } catch (error) {
    console.error("Reference image upload failed:", error);
    res.status(502).json({
      error: "Could not upload the reference image. Check your fal key and try again.",
    });
  }
});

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
