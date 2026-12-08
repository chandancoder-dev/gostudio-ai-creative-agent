import { agent } from "../client.js";

const MAX_PROMPT_LENGTH = 100_000;

export const PERMITTED_MODELS = Object.freeze({
  generation: [
    "fal-ai/flux/schnell",
    "fal-ai/flux/dev",
    "fal-ai/nano-banana",
    "fal-ai/nano-banana-2",
    "openai/gpt-image-2",
  ],
  editing: [
    "fal-ai/nano-banana/edit",
    "fal-ai/nano-banana-2/edit",
    "openai/gpt-image-2/edit",
  ],
});

const GENERATION_MODEL_SET = new Set(PERMITTED_MODELS.generation);
const EDITING_MODEL_SET = new Set(PERMITTED_MODELS.editing);
const ALL_PERMITTED_MODELS = new Set([
  ...PERMITTED_MODELS.generation,
  ...PERMITTED_MODELS.editing,
]);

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
  const imageUrl =
    typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
  const model = typeof body.model === "string" ? body.model.trim() : "";

  if (!prompt && !(answerInput && responseId && inputRequestId))
    return { error: "Write a prompt to get started." };
  if (prompt.length > MAX_PROMPT_LENGTH)
    return { error: "Prompts must be 100,000 characters or fewer." };
  const conversationId =
    typeof body.conversationId === "string" ? body.conversationId.trim() : "";
  if (conversationId.length > 300) return { error: "Invalid conversation ID." };
  if (model && !ALL_PERMITTED_MODELS.has(model))
    return { error: `Unsupported model "${model}". Select one of the 8 permitted models.` };
  if (imageUrl && !/^https?:\/\//i.test(imageUrl))
    return { error: "Reference image URL must be a valid HTTP(S) URL." };

  return {
    prompt,
    conversationId,
    responseId,
    inputRequestId,
    answerInput,
    imageUrl,
    model,
  };
}

function normalizeArtifactFiles(artifact) {
  const rawFiles = Array.isArray(artifact?.files) ? artifact.files : [];
  const files = rawFiles
    .filter((file) => file && typeof (file.url ?? file.file_url) === "string")
    .map((file) => ({
      url: file.url ?? file.file_url,
      mimeType: file.mime_type ?? file.mimeType ?? "",
      role: file.role ?? "",
    }))
    .filter((file) => file.url.length > 0);

  if (files.length === 0) {
    const fallbackUrl =
      (typeof artifact?.data?.url === "string" && artifact.data.url) ||
      (typeof artifact?.metadata?.url === "string" && artifact.metadata.url) ||
      "";
    if (fallbackUrl) {
      files.push({
        url: fallbackUrl,
        mimeType:
          artifact?.media_type === "image"
            ? "image/png"
            : artifact?.media_type === "video"
              ? "video/mp4"
              : "",
        role: "output",
      });
    }
  }
  return files;
}

function extractProgress(response) {
  const operations = Array.isArray(response?.output)
    ? response.output.filter((item) => item?.type === "fal.operation")
    : [];
  const activeOp =
    operations.find((op) => op.status === "in_progress") ?? operations.at(-1);
  if (activeOp?.progress?.message) return activeOp.progress.message;
  if (activeOp?.name && activeOp.status === "in_progress") {
    return `Running ${activeOp.name}...`;
  }
  const activities = Array.isArray(response?.fal?.activities)
    ? response.fal.activities
    : [];
  const runningActivity = activities.find((act) => act?.status === "running");
  if (runningActivity?.label) return runningActivity.label;
  return "";
}

export function serializeResponse(response) {
  const seenIds = new Set();
  const rawArtifacts = [
    ...(Array.isArray(response.artifacts) ? response.artifacts : []),
    ...(Array.isArray(response.final_artifacts) ? response.final_artifacts : []),
  ].filter((artifact) => {
    if (!artifact || typeof artifact !== "object") return false;
    if (artifact.id && seenIds.has(artifact.id)) return false;
    if (artifact.id) seenIds.add(artifact.id);
    return true;
  });

  return {
    id: response.id,
    status: response.status,
    phase: response.fal?.phase ?? "running",
    progressLabel: extractProgress(response),
    conversationId: response.fal?.conversation_id ?? null,
    outputText: response.output_text ?? "",
    artifacts: rawArtifacts.map((artifact) => ({
      id: artifact.id,
      title: artifact.title ?? artifact.name ?? "Generated media",
      mediaType: artifact.media_type ?? "",
      kind: artifact.kind ?? "media",
      files: normalizeArtifactFiles(artifact),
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

function buildAgentInput(prompt, imageUrl, model) {
  const effectiveText =
    model && EDITING_MODEL_SET.has(model)
      ? `${prompt}\n\n[Preferred image editing model: ${model}]`
      : prompt;

  if (imageUrl) {
    return [
      {
        role: "user",
        content: [
          { type: "input_image", image_url: imageUrl },
          { type: "input_text", text: effectiveText },
        ],
      },
    ];
  }
  return effectiveText;
}

function buildFalOptions(model) {
  if (model && GENERATION_MODEL_SET.has(model)) {
    return {
      generation_settings_overrides: {
        preferredModels: { "text-to-image": model },
        groups: { "text-to-image": { model } },
      },
    };
  }
  return undefined;
}

export async function* streamAgent({
  prompt,
  conversationId,
  responseId,
  inputRequestId,
  answerInput,
  imageUrl,
  model,
  signal,
}) {
  let stream;
  if (responseId && answerInput && inputRequestId) {
    await agent.responses.answer(responseId, {
      input_request_id: inputRequestId,
      answer: answerInput,
    });
    stream = agent.responses.stream(responseId, { signal });
  } else {
    const input = buildAgentInput(prompt, imageUrl, model);
    const falOptions = buildFalOptions(model);
    const request = {
      input,
      ...(conversationId ? { conversation: conversationId } : {}),
      ...(falOptions ? { fal: falOptions } : {}),
    };
    stream = agent.stream(request, { signal });
  }
  for await (const response of stream) yield serializeResponse(response);
}
