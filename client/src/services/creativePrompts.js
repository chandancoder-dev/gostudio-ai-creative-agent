export const suggestedPrompts = [
  {
    icon: "image",
    title: "A Product That Pops",
    copy: "Create a studio campaign photo for a sculptural glass perfume bottle on dark stone",
    tag: "GENERATE",
    mode: "generate",
    model: "fal-ai/flux/dev",
    requiresImage: false,
  },
  {
    icon: "attach",
    title: "Transform Your Image",
    copy: "Upload a reference image and change the lighting to warm golden-hour studio tones",
    tag: "EDIT",
    mode: "edit",
    model: "fal-ai/nano-banana/edit",
    requiresImage: true,
  },
  {
    icon: "spark",
    title: "A World of Your Own",
    copy: "Imagine a dreamy editorial magazine cover for an architecture issue about tomorrow",
    tag: "CONCEPT",
    mode: "generate",
    model: "fal-ai/nano-banana-2",
    requiresImage: false,
  },
];

export function selectSuggestedPrompt(prompt, onSelect) {
  if (
    typeof prompt !== "string" ||
    !prompt.trim() ||
    typeof onSelect !== "function"
  )
    return false;
  onSelect(prompt);
  return true;
}
