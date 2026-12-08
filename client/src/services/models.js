export const GENERATION_MODELS = [
  {
    id: "fal-ai/flux/schnell",
    label: "FLUX Schnell",
    category: "generation",
    hint: "Fast text-to-image generation",
  },
  {
    id: "fal-ai/flux/dev",
    label: "FLUX Dev",
    category: "generation",
    hint: "Detailed studio & editorial imagery",
  },
  {
    id: "fal-ai/nano-banana",
    label: "Nano Banana",
    category: "generation",
    hint: "Balanced creative image generation",
  },
  {
    id: "fal-ai/nano-banana-2",
    label: "Nano Banana 2",
    category: "generation",
    hint: "High-fidelity concept generation",
  },
  {
    id: "openai/gpt-image-2",
    label: "GPT Image 2",
    category: "generation",
    hint: "Instruction-following image generation",
  },
];

export const EDITING_MODELS = [
  {
    id: "fal-ai/nano-banana/edit",
    label: "Nano Banana Edit",
    category: "editing",
    hint: "Fast reference-image editing",
  },
  {
    id: "fal-ai/nano-banana-2/edit",
    label: "Nano Banana 2 Edit",
    category: "editing",
    hint: "High-precision image editing",
  },
  {
    id: "openai/gpt-image-2/edit",
    label: "GPT Image 2 Edit",
    category: "editing",
    hint: "Instruction-guided image editing",
  },
];

export const ALL_MODELS = [...GENERATION_MODELS, ...EDITING_MODELS];

export const DEFAULT_GENERATION_MODEL = GENERATION_MODELS[0].id;
export const DEFAULT_EDITING_MODEL = EDITING_MODELS[0].id;

export function isEditingModel(modelId) {
  return EDITING_MODELS.some((model) => model.id === modelId);
}

export function getModelInfo(modelId) {
  return ALL_MODELS.find((model) => model.id === modelId) ?? GENERATION_MODELS[0];
}
