export function createConversationTurn(
  prompt,
  createId = () => crypto.randomUUID(),
) {
  const text = typeof prompt === "string" ? prompt.trim() : "";
  if (!text) return null;
  return {
    title: `${text.slice(0, 36)}${text.length > 36 ? "…" : ""}`,
    userMessage: { id: createId(), role: "user", text, status: "complete" },
    assistantMessage: {
      id: createId(),
      role: "assistant",
      text: "",
      artifacts: [],
      status: "streaming",
    },
  };
}

export function getConversationView(messages) {
  return Array.isArray(messages) && messages.length > 0 ? "chat" : "welcome";
}
