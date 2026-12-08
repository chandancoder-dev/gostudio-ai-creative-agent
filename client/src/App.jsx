import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChatMessages,
  Icon,
  PromptComposer,
  Sidebar,
  WelcomeScreen,
} from "./components/ChatUI.jsx";
import { Toast } from "./components/Toast.jsx";
import { streamChat } from "./services/chatService.js";
import {
  createConversationTurn,
  getConversationView,
} from "./services/conversationFlow.js";
import "./App.css";

const createConversation = () => ({
  id: crypto.randomUUID(),
  title: "New creation",
  messages: [],
  conversationId: null,
});

function App() {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const toastActiveRef = useRef(false);
  const toastCooldownRef = useRef(0);
  const active = conversations.find((item) => item.id === activeId);
  const messages = Array.isArray(active?.messages) ? active.messages : [];
  const title = active?.title || "Your creative space";

  const showToast = useCallback((message) => {
    const now = Date.now();
    if (toastActiveRef.current || now < toastCooldownRef.current) return;
    toastActiveRef.current = true;
    toastCooldownRef.current = now + 500;
    setToast({ id: crypto.randomUUID(), message });
  }, []);

  const dismissToast = useCallback((toastId) => {
    setToast((current) => {
      if (!current || current.id !== toastId) return current;
      toastActiveRef.current = false;
      return null;
    });
  }, []);

  const updateMessage = useCallback((conversationKey, messageKey, update) => {
    setConversations((items) =>
      items.map((item) =>
        item.id === conversationKey
          ? {
              ...item,
              messages: item.messages.map((message) =>
                message.id === messageKey ? { ...message, ...update } : message,
              ),
            }
          : item,
      ),
    );
  }, []);

  const runPrompt = useCallback(
    async (rawPrompt, options = {}) => {
      const text = typeof rawPrompt === "string" ? rawPrompt.trim() : "";
      if ((!text && !options.answerInput) || loading) return;

      const isNewConversation = !active || options.newConversation;
      const conversation = isNewConversation ? createConversation() : active;
      let assistantId = options.assistantId || options.retry || null;

      if (!options.retry && !options.answerInput) {
        const turn = createConversationTurn(text);
        if (!turn) return;
        assistantId = turn.assistantMessage.id;
        setConversations((items) => {
          if (isNewConversation)
            return [
              {
                ...conversation,
                title: turn.title,
                messages: [turn.userMessage, turn.assistantMessage],
              },
              ...items,
            ];
          return items.map((item) =>
            item.id === conversation.id
              ? {
                  ...item,
                  title: item.messages.length === 0 ? turn.title : item.title,
                  messages: [
                    ...(Array.isArray(item.messages) ? item.messages : []),
                    turn.userMessage,
                    turn.assistantMessage,
                  ],
                }
              : item,
          );
        });
        if (isNewConversation) setActiveId(conversation.id);
      } else if (options.answerInput) {
        assistantId = options.messageId;
        setConversations((items) =>
          items.map((item) =>
            item.id === conversation.id
              ? {
                  ...item,
                  messages: (Array.isArray(item.messages)
                    ? item.messages
                    : []
                  ).map((message) =>
                    message.id === options.messageId
                      ? { ...message, status: "streaming", error: "" }
                      : message,
                  ),
                }
              : item,
          ),
        );
      } else {
        updateMessage(conversation.id, assistantId, {
          error: "",
          status: "streaming",
        });
      }

      setPrompt("");
      setLoading(true);
      try {
        await streamChat({
          prompt: text,
          conversationId: conversation.conversationId,
          responseId: options.responseId,
          answerInput: options.answerInput,
          inputRequestId: options.inputRequestId,
          onSnapshot: (snapshot) => {
            if (snapshot.conversationId)
              setConversations((items) =>
                items.map((item) =>
                  item.id === conversation.id
                    ? { ...item, conversationId: snapshot.conversationId }
                    : item,
                ),
              );
            updateMessage(conversation.id, assistantId, {
              text: snapshot.outputText,
              artifacts: snapshot.artifacts,
              pendingInputs: snapshot.pendingInputs,
              status:
                snapshot.phase === "waiting_for_input"
                  ? "waiting"
                  : ["completed", "failed", "incomplete", "cancelled"].includes(
                        snapshot.status,
                      )
                    ? "complete"
                    : "streaming",
              error: snapshot.error?.message || "",
              responseId: snapshot.id,
            });
          },
        });
        updateMessage(conversation.id, assistantId, { status: "complete" });
      } catch (error) {
        updateMessage(conversation.id, assistantId, {
          status: "error",
          error:
            error instanceof Error
              ? error.message
              : "Something went wrong. Your message is saved; please retry.",
        });
      } finally {
        setLoading(false);
      }
    },
    [active, loading, updateMessage],
  );
  const submit = useCallback(
    (text = prompt) => runPrompt(text),
    [prompt, runPrompt],
  );
  const selectConversation = (id) => {
    if (loading) return;
    setActiveId(id);
    setMobileSidebarOpen(false);
  };
  const newChat = () => {
    if (loading) return;
    setActiveId(null);
    setPrompt("");
    setMobileSidebarOpen(false);
  };
  const retry = (messageId, answerInput, inputRequestId) => {
    const message = messages.find((item) => item.id === messageId);
    if (!message) return;
    if (answerInput)
      runPrompt("", {
        answerInput,
        inputRequestId,
        messageId,
        responseId: message.responseId,
      });
    else
      runPrompt(
        messages.filter((item) => item.role === "user").at(-1)?.text || "",
        { retry: message.id },
      );
  };

  const settings = () =>
    showToast("Model and workspace settings are planned for a future release.");
  const profileSettings = () =>
    showToast("Profile and sign-in are planned for a future release.");
  const shareConversation = () =>
    showToast("Conversation sharing is planned for a future release.");
  const attachment = () =>
    showToast(
      "Image and video reference uploads are planned for a future release.",
    );
  const countLabel = useMemo(
    () =>
      `${conversations.length} ${conversations.length === 1 ? "creation" : "creations"}`,
    [conversations.length],
  );

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMobileSidebarOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  return (
    <div className="app-shell">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileSidebarOpen}
        onToggle={() => setCollapsed((value) => !value)}
        onClose={() => setMobileSidebarOpen(false)}
        conversations={conversations}
        activeId={activeId}
        onSelect={selectConversation}
        onNew={newChat}
        onSettings={settings}
      />
      <main className="main-panel">
        <header className="chat-header">
          <div className="header-left">
            <button
              className="mobile-menu icon-button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Icon name="panel" />
            </button>
            <div className="header-title">
              <span className="header-context">
                WORKSPACE <Icon name="chevron" size={12} />
              </span>
              <strong>{title}</strong>
            </div>
          </div>
          <div className="header-right">
            <span className="online-status">
              <i />
              Agent ready
            </span>
            <button className="share-button" onClick={shareConversation}>
              Share
            </button>
            <button
              className="avatar-user"
              aria-label="Workspace profile settings"
              onClick={profileSettings}
            >
              CF
            </button>
          </div>
        </header>
        <div className="chat-stage">
          {getConversationView(messages) === "welcome" ? (
            <WelcomeScreen onPrompt={setPrompt} />
          ) : (
            <ChatMessages messages={messages} onRetry={retry} />
          )}
          <PromptComposer
            value={prompt}
            onChange={setPrompt}
            onSubmit={() => submit()}
            loading={loading}
            onAttachment={attachment}
          />
        </div>
        <footer className="stage-footer">
          <span>✳ Made for the beautifully curious</span>
          <span>{countLabel}</span>
        </footer>
      </main>
      {toast && <Toast key={toast.id} toast={toast} onDismiss={dismissToast} />}
    </div>
  );
}

export default App;
