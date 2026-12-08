const API_BASE =
  import.meta.env?.VITE_API_BASE_URL || "http://localhost:5000/api";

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

export async function streamChat({
  prompt,
  conversationId,
  responseId,
  inputRequestId,
  answerInput,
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
      body: JSON.stringify({
        prompt,
        conversationId,
        responseId,
        inputRequestId,
        answerInput,
      }),
    });
  } catch {
    throw new Error(
      "Could not reach the CreativeFlow API. Check that the server is running and retry. Your message is saved.",
    );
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
