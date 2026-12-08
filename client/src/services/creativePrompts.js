export const suggestedPrompts = [
  {
    icon: "image",
    title: "A product that pops",
    copy: "Create a studio campaign for a sculptural glass perfume bottle",
    tag: "IMAGE",
  },
  {
    icon: "video",
    title: "A scene in motion",
    copy: "Make a cinematic 5 second video of a quiet Tokyo street in the rain",
    tag: "VIDEO",
  },
  {
    icon: "spark",
    title: "A world of your own",
    copy: "Imagine a dreamy editorial cover for a design magazine about tomorrow",
    tag: "CREATIVE",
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
