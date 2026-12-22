import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChatMessages,
  Icon,
  PromptComposer,
  Sidebar,
  WelcomeScreen,
} from "./components/ChatUI.jsx";
import { LoginScreen } from "./components/LoginScreen.jsx";
import { Toast } from "./components/Toast.jsx";
import {
  checkSession,
  logoutEvaluator,
  UnauthorizedError,
} from "./services/authService.js";
import { streamChat, uploadReferenceImage } from "./services/chatService.js";
import {
  createConversationTurn,
  getConversationView,
} from "./services/conversationFlow.js";
import {
  DEFAULT_EDITING_MODEL,
  DEFAULT_GENERATION_MODEL,
  getModelInfo,
  isEditingModel,
} from "./services/models.js";
import "./App.css";

const STORAGE_CONVERSATIONS_KEY = "creativeflow.conversations.v1";
const STORAGE_ACTIVE_KEY = "creativeflow.activeId.v1";

function loadSavedConversations() {
  try {
    const raw = window.localStorage.getItem(STORAGE_CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === "string")
      .map((item) => ({
        ...item,
        messages: Array.isArray(item.messages)
          ? item.messages.map((msg) =>
              msg?.status === "streaming"
                ? {
                    ...msg,
                    status: msg.text || msg.artifacts?.length ? "complete" : "error",
                    error:
                      msg.error ||
                      (msg.text || msg.artifacts?.length
                        ? ""
                        : "Request was interrupted. Retry to continue."),
                  }
                : msg,
            )
          : [],
      }));
  } catch {
    return [];
  }
}

function loadSavedActiveId(savedConversations) {
  try {
    const id = window.localStorage.getItem(STORAGE_ACTIVE_KEY);
    if (id && savedConversations.some((item) => item.id === id)) return id;
  } catch {
    // Ignore storage access errors
  }
  return null;
}

const createConversation = () => ({
  id: crypto.randomUUID(),
  title: "New creation",
  messages: [],
  conversationId: null,
});

function App() {
  const [authState, setAuthState] = useState({
    checking: true,
    user: null,
    sessionNotice: "",
  });
  const [conversations, setConversations] = useState(() =>
    loadSavedConversations(),
  );
  const [activeId, setActiveId] = useState(() =>
    loadSavedActiveId(loadSavedConversations()),
  );
  const [prompt, setPrompt] = useState("");
  const [selectedModel, setSelectedModel] = useState(DEFAULT_GENERATION_MODEL);
  const [attachment, setAttachment] = useState(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [loading, setLoading] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const fileInputRef = useRef(null);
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
      const currentAttachment = options.attachment ?? attachment;
      const activeModel = options.model ?? selectedModel;

      if (
        !options.retry &&
        !options.answerInput &&
        isEditingModel(activeModel) &&
        !currentAttachment?.url &&
        !conversation.conversationId
      ) {
        showToast("Attach a reference image first to use an image editing model.");
        fileInputRef.current?.click();
        return;
      }

      if (!options.retry && !options.answerInput) {
        const turn = createConversationTurn(text);
        if (!turn) return;
        const userMessage = currentAttachment?.url
          ? {
              ...turn.userMessage,
              attachment: {
                url: currentAttachment.url,
                fileName: currentAttachment.fileName,
              },
              model: activeModel,
            }
          : { ...turn.userMessage, model: activeModel };
        assistantId = turn.assistantMessage.id;
        setConversations((items) => {
          if (isNewConversation)
            return [
              {
                ...conversation,
                title: turn.title,
                messages: [userMessage, turn.assistantMessage],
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
                    userMessage,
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
          progressLabel: "",
        });
      }

      setPrompt("");
      if (!options.retry && !options.answerInput) {
        setAttachment(null);
      }
      setLoading(true);
      try {
        await streamChat({
          prompt: text,
          conversationId: conversation.conversationId,
          responseId: options.responseId,
          answerInput: options.answerInput,
          inputRequestId: options.inputRequestId,
          imageUrl: currentAttachment?.url || "",
          model: activeModel,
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
              progressLabel: snapshot.progressLabel || "",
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
        updateMessage(conversation.id, assistantId, {
          status: "complete",
          progressLabel: "",
        });
      } catch (error) {
        if (error instanceof UnauthorizedError || error?.status === 401) {
          updateMessage(conversation.id, assistantId, {
            status: "error",
            progressLabel: "",
            error: "Session expired. Sign in again to continue.",
          });
          setAuthState({
            checking: false,
            user: null,
            sessionNotice: "Your session has expired. Please sign in again.",
          });
          return;
        }
        updateMessage(conversation.id, assistantId, {
          status: "error",
          progressLabel: "",
          error:
            error instanceof Error
              ? error.message
              : "Something went wrong. Your message is saved; please retry.",
        });
      } finally {
        setLoading(false);
      }
    },
    [active, attachment, loading, selectedModel, showToast, updateMessage],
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
    else {
      const lastUser = messages.filter((item) => item.role === "user").at(-1);
      runPrompt(lastUser?.text || "", {
        retry: message.id,
        attachment: lastUser?.attachment ?? null,
        model: lastUser?.model ?? selectedModel,
      });
    }
  };

  const handleSelectFile = useCallback(
    async (file) => {
      if (!file || uploadingAttachment || loading) return;
      const previewUrl = URL.createObjectURL(file);
      setAttachment({ fileName: file.name, previewUrl, url: "" });
      setUploadingAttachment(true);
      try {
        const uploaded = await uploadReferenceImage(file);
        setAttachment({
          fileName: uploaded.fileName || file.name,
          url: uploaded.url,
          previewUrl,
          mimeType: uploaded.mimeType,
        });
        if (!isEditingModel(selectedModel)) {
          setSelectedModel(DEFAULT_EDITING_MODEL);
          showToast(
            `Switched to ${getModelInfo(DEFAULT_EDITING_MODEL).label} for image editing.`,
          );
        }
      } catch (error) {
        URL.revokeObjectURL(previewUrl);
        setAttachment(null);
        if (error instanceof UnauthorizedError || error?.status === 401) {
          setAuthState({
            checking: false,
            user: null,
            sessionNotice: "Your session has expired. Please sign in again.",
          });
          return;
        }
        showToast(
          error instanceof Error
            ? error.message
            : "Could not upload reference image.",
        );
      } finally {
        setUploadingAttachment(false);
      }
    },
    [loading, selectedModel, showToast, uploadingAttachment],
  );

  const handleRemoveAttachment = useCallback(() => {
    if (attachment?.previewUrl) URL.revokeObjectURL(attachment.previewUrl);
    setAttachment(null);
    if (isEditingModel(selectedModel) && !active?.conversationId) {
      setSelectedModel(DEFAULT_GENERATION_MODEL);
    }
  }, [active?.conversationId, attachment, selectedModel]);

  const handleSelectSuggestion = useCallback(
    (item) => {
      setPrompt(item.copy);
      if (item.model) setSelectedModel(item.model);
      if (item.requiresImage && !attachment) {
        showToast("Choose a reference image to edit, or adjust the prompt.");
        fileInputRef.current?.click();
      }
    },
    [attachment, showToast],
  );

  useEffect(() => {
    try {
      const toPersist = conversations.slice(0, 30).map((conv) => ({
        ...conv,
        messages: Array.isArray(conv.messages)
          ? conv.messages.map((msg) =>
              msg?.attachment?.previewUrl
                ? {
                    ...msg,
                    attachment: {
                      url: msg.attachment.url,
                      fileName: msg.attachment.fileName,
                    },
                  }
                : msg,
            )
          : [],
      }));
      window.localStorage.setItem(
        STORAGE_CONVERSATIONS_KEY,
        JSON.stringify(toPersist),
      );
      if (activeId) {
        window.localStorage.setItem(STORAGE_ACTIVE_KEY, activeId);
      } else {
        window.localStorage.removeItem(STORAGE_ACTIVE_KEY);
      }
    } catch {
      // Ignore quota or storage errors
    }
  }, [activeId, conversations]);

  const settings = () =>
    showToast(
      `Active model: ${getModelInfo(selectedModel).label}. Switch models anytime in the composer.`,
    );
  const profileSettings = () =>
    showToast("Profile and sign-in are planned for a future release.");
  const shareConversation = () =>
    showToast("Conversation sharing is planned for a future release.");
  const countLabel = useMemo(
    () =>
      `${conversations.length} ${conversations.length === 1 ? "creation" : "creations"}`,
    [conversations.length],
  );

  useEffect(() => {
    let cancelled = false;
    checkSession()
      .then((result) => {
        if (cancelled) return;
        setAuthState({
          checking: false,
          user: result.authenticated ? result.user : null,
          sessionNotice: "",
        });
      })
      .catch(() => {
        if (cancelled) return;
        setAuthState({ checking: false, user: null, sessionNotice: "" });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = useCallback(async () => {
    await logoutEvaluator();
    setMobileSidebarOpen(false);
    setAuthState({ checking: false, user: null, sessionNotice: "" });
  }, []);

  const handleDownloadError = useCallback(
    (error) => {
      if (error instanceof UnauthorizedError || error?.status === 401) {
        setAuthState({
          checking: false,
          user: null,
          sessionNotice: "Your session has expired. Please sign in again.",
        });
        return;
      }
      showToast(
        error instanceof Error
          ? error.message
          : typeof error === "string"
            ? error
            : "Could not download the generated image.",
      );
    },
    [showToast],
  );

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMobileSidebarOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  if (authState.checking) {
    return (
      <div className="auth-shell">
        <div className="auth-checking">
          <span className="spinner" />
          <span>Checking session...</span>
        </div>
      </div>
    );
  }

  if (!authState.user) {
    return (
      <LoginScreen
        initialNotice={authState.sessionNotice}
        onAuthenticated={(user) =>
          setAuthState({ checking: false, user, sessionNotice: "" })
        }
      />
    );
  }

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
        onLogout={handleLogout}
        username={authState.user.username}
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
            <WelcomeScreen
              onPrompt={setPrompt}
              onSelectSuggestion={handleSelectSuggestion}
            />
          ) : (
            <ChatMessages
              messages={messages}
              onRetry={retry}
              onDownloadError={handleDownloadError}
            />
          )}
          <PromptComposer
            value={prompt}
            onChange={setPrompt}
            onSubmit={() => submit()}
            loading={loading}
            selectedModel={selectedModel}
            onModelChange={setSelectedModel}
            attachment={attachment}
            uploadingAttachment={uploadingAttachment}
            onSelectFile={handleSelectFile}
            onRemoveAttachment={handleRemoveAttachment}
            fileInputRef={fileInputRef}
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
