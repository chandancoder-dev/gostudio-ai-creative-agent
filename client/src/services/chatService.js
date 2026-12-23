import { UnauthorizedError } from "./authService.js";

const API_BASE =
  import.meta.env?.VITE_API_BASE_URL ||
  (import.meta.env?.DEV ? "http://localhost:5000/api" : "/api");

function statusMessage(status) {
  if (status === 400)
    return "CreativeFlow rejected this request (HTTP 400). Check the prompt and try again.";
  if (status === 403)
    return "fal denied this request (HTTP 403). The configured FAL_KEY needs Agent permissions. The conversation is saved; fix the key permissions and retry.";
  if (status >= 500)
    return `CreativeFlow could not complete this request (HTTP ${status}). Your message is saved; try again in a moment.`;
  return `The CreativeFlow API returned HTTP ${status}. Your message is saved; please retry.`;
}

async function readErrorMessage(response) {
  const body = await response.text().catch(() => "");
  let detail = "";
  if (body) {
    try {
      const parsed = JSON.parse(body);
      detail = parsed?.error?.message ?? parsed?.error ?? parsed?.message ?? "";
    } catch {
      // An API proxy or server can return a plain-text error body.
      detail = "";
    }
  }
  if (response.status === 403) return statusMessage(403);
  if (detail && typeof detail === "string")
    return `${statusMessage(response.status)} ${detail}`;
  return statusMessage(response.status);
}

function normalizeSnapshot(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(
      "The Agent returned an unexpected response. Your message is saved; please retry.",
    );
  }
  if (typeof value.status !== "string") {
    throw new Error(
      "The Agent response was missing its status. Your message is saved; please retry.",
    );
  }
  if (value.outputText != null && typeof value.outputText !== "string") {
    throw new Error(
      "The Agent returned invalid response text. Your message is saved; please retry.",
    );
  }
  if (value.artifacts != null && !Array.isArray(value.artifacts)) {
    throw new Error(
      "The Agent returned invalid media data. Your message is saved; please retry.",
    );
  }
  if (value.pendingInputs != null && !Array.isArray(value.pendingInputs)) {
    throw new Error(
      "The Agent returned invalid input data. Your message is saved; please retry.",
    );
  }
  const artifacts = (value.artifacts ?? [])
    .filter((artifact) => artifact && typeof artifact === "object")
    .map((artifact) => ({
      id:
        typeof artifact.id === "string"
          ? artifact.id
          : `artifact-${Math.random().toString(36).slice(2)}`,
      title:
        typeof artifact.title === "string" ? artifact.title : "Generated media",
      files: Array.isArray(artifact.files)
        ? artifact.files
            .filter(
              (file) =>
                file && typeof file.url === "string" && file.url.length > 0,
            )
            .map((file) => ({
              url: file.url,
              mimeType: typeof file.mimeType === "string" ? file.mimeType : "",
              role: typeof file.role === "string" ? file.role : "",
            }))
        : [],
    }));
  return {
    id: typeof value.id === "string" ? value.id : "",
    status: value.status,
    phase: typeof value.phase === "string" ? value.phase : "running",
    progressLabel:
      typeof value.progressLabel === "string" ? value.progressLabel : "",
    conversationId:
      typeof value.conversationId === "string" ? value.conversationId : null,
    outputText: value.outputText ?? "",
    artifacts,
    pendingInputs: (value.pendingInputs ?? []).filter(
      (input) => input && typeof input === "object",
    ),
    error:
      value.error &&
      typeof value.error === "object" &&
      typeof value.error.message === "string"
        ? { message: value.error.message }
        : null,
  };
}

function decodeEvent(frame) {
  const lines = frame.split(/\r?\n/);
  const event =
    lines
      .find((line) => line.startsWith("event:"))
      ?.slice(6)
      .trim() || "message";
  const data = lines
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  return { event, data };
}

const ALLOWED_UPLOAD_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () =>
      reject(new Error("Could not read the selected image file."));
    reader.readAsDataURL(file);
  });
}

export async function uploadReferenceImage(file) {
  if (!file) throw new Error("Select an image file to upload.");
  if (!ALLOWED_UPLOAD_TYPES.has(file.type)) {
    throw new Error(
      "Unsupported image format. Please choose a PNG, JPEG, WebP, or GIF image.",
    );
  }
  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Reference images must be 8 MB or smaller.");
  }
  const dataUrl = await readFileAsDataUrl(file);
  let response;
  try {
    response = await fetch(`${API_BASE}/upload`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        dataUrl,
        fileName: file.name,
        mimeType: file.type,
      }),
    });
  } catch {
    throw new Error(
      "Could not reach the CreativeFlow API to upload your image. Check that the server is running.",
    );
  }
  if (response.status === 401) {
    throw new UnauthorizedError();
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.url) {
    throw new Error(
      payload?.error ||
        `Image upload failed (HTTP ${response.status || 500}). Please try again.`,
    );
  }
  return payload;
}

const MIME_TO_EXT = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
};

export function buildDownloadFilename(title, mimeType, url) {
  const cleanTitle =
    typeof title === "string" &&
    title.trim() &&
    !/^(your creation|generated media)$/i.test(title.trim())
      ? title
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 48)
      : "generated-image";
  const base = cleanTitle.startsWith("creativeflow")
    ? cleanTitle
    : `creativeflow-${cleanTitle || "generated-image"}`;
  const normalizedMime = mimeType?.split(";")[0]?.trim()?.toLowerCase() || "";
  const urlExtMatch =
    typeof url === "string"
      ? url.match(/\.(png|jpe?g|webp|gif|mp4|webm)(\?|$)/i)
      : null;
  const ext =
    MIME_TO_EXT[normalizedMime] ||
    (urlExtMatch ? urlExtMatch[1].toLowerCase().replace("jpeg", "jpg") : "png");
  return `${base}.${ext}`;
}

function triggerBlobDownload(blob, filename) {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

export async function downloadMediaFile({ url, title, mimeType }) {
  if (!url || typeof url !== "string") {
    throw new Error("No media URL is available to download.");
  }
  const initialFilename = buildDownloadFilename(title, mimeType, url);

  try {
    const directResponse = await fetch(url, { mode: "cors" });
    if (directResponse.ok) {
      const blob = await directResponse.blob();
      const resolvedFilename = buildDownloadFilename(
        title,
        blob.type || mimeType,
        url,
      );
      triggerBlobDownload(blob, resolvedFilename);
      return resolvedFilename;
    }
  } catch {
    // Fall back to backend download proxy when CORS blocks direct fetch.
  }

  let proxyResponse;
  try {
    const params = new URLSearchParams({
      url,
      filename: initialFilename,
    });
    proxyResponse = await fetch(`${API_BASE}/download?${params.toString()}`, {
      credentials: "include",
    });
  } catch {
    throw new Error(
      "Could not reach the CreativeFlow API to download this image. Check that the server is running.",
    );
  }
  if (proxyResponse.status === 401) {
    throw new UnauthorizedError();
  }
  if (!proxyResponse.ok) {
    const payload = await proxyResponse.json().catch(() => ({}));
    throw new Error(
      payload?.error ||
        `Could not download this image (HTTP ${proxyResponse.status}).`,
    );
  }
  const blob = await proxyResponse.blob();
  const resolvedFilename = buildDownloadFilename(
    title,
    blob.type || mimeType,
    url,
  );
  triggerBlobDownload(blob, resolvedFilename);
  return resolvedFilename;
}

export async function streamChat({
  prompt,
  conversationId,
  responseId,
  inputRequestId,
  answerInput,
  imageUrl,
  model,
  onSnapshot,
}) {
  let response;
  try {
    response = await fetch(`${API_BASE}/chat/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      credentials: "include",
      body: JSON.stringify({
        prompt,
        conversationId,
        responseId,
        inputRequestId,
        answerInput,
        imageUrl,
        model,
      }),
    });
  } catch {
    throw new Error(
      "Could not reach the CreativeFlow API. Check that the server is running and retry. Your message is saved.",
    );
  }

  if (response?.status === 401) {
    throw new UnauthorizedError();
  }

  if (!response || !response.ok) {
    const status = response?.status || 0;
    if (!response)
      throw new Error(
        "The CreativeFlow API returned no response. Your message is saved; please retry.",
      );
    throw new Error(await readErrorMessage(response));
  }
  if (!response.body || typeof response.body.getReader !== "function") {
    throw new Error(
      "The CreativeFlow API returned an empty response stream. Your message is saved; please retry.",
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sawSnapshot = false;
  const processFrame = (frame) => {
    if (!frame.trim()) return;
    const { event, data } = decodeEvent(frame);
    if (!data || event === "done") return;
    let payload;
    try {
      payload = JSON.parse(data);
    } catch {
      throw new Error(
        "CreativeFlow received invalid JSON from the Agent stream. Your message is saved; please retry.",
      );
    }
    if (event === "error") {
      const detail =
        typeof payload?.error === "string"
          ? payload.error
          : "The Agent stream failed unexpectedly.";
      if (/403|permission|AGENT preset/i.test(detail))
        throw new Error(statusMessage(403));
      throw new Error(
        `The Agent could not complete this request. Your message is saved; please retry. ${detail}`,
      );
    }
    const snapshot = normalizeSnapshot(payload);
    sawSnapshot = true;
    onSnapshot(snapshot);
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
      let boundary;
      while ((boundary = buffer.match(/\r?\n\r?\n/))) {
        const index = boundary.index;
        processFrame(buffer.slice(0, index));
        buffer = buffer.slice(index + boundary[0].length);
      }
      if (done) break;
    }
    if (buffer.trim()) processFrame(buffer);
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error(
      "The Agent stream stopped unexpectedly. Your message is saved; please retry.",
    );
  } finally {
    reader.releaseLock?.();
  }

  if (!sawSnapshot)
    throw new Error(
      "The Agent returned an empty response. Your message is saved; please retry.",
    );
}
