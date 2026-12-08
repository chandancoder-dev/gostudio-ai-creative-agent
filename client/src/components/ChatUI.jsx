import { useEffect, useRef } from "react";
import {
  selectSuggestedPrompt,
  suggestedPrompts,
} from "../services/creativePrompts.js";

export function Icon({ name, size = 18, ...props }) {
  const paths = {
    plus: (
      <>
        <path d="M12 5v14M5 12h14" />
      </>
    ),
    panel: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M9 4v16" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path
          d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z"
          transform="translate(-1 -1) scale(.96)"
        />
      </>
    ),
    send: (
      <>
        <path d="m22 2-7 20-4-9-9-4Z" />
        <path d="M22 2 11 13" />
      </>
    ),
    image: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="m21 15-5-5L5 21" />
      </>
    ),
    video: (
      <>
        <rect x="3" y="5" width="13" height="14" rx="2" />
        <path d="m16 10 5-3v10l-5-3" />
      </>
    ),
    spark: (
      <>
        <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" />
        <path d="m19 14 1.1 2.9L23 18l-2.9 1.1L19 22l-1.1-2.9L15 18l2.9-1.1L19 14Z" />
      </>
    ),
    arrow: (
      <>
        <path d="M5 12h14M13 6l6 6-6 6" />
      </>
    ),
    download: (
      <>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <path d="m7 10 5 5 5-5M12 15V3" />
      </>
    ),
    attach: (
      <>
        <path d="m21 11.5-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L16 6" />
      </>
    ),
    close: (
      <>
        <path d="m18 6-12 12M6 6l12 12" />
      </>
    ),
    chevron: (
      <>
        <path d="m9 18 6-6-6-6" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}

export function Sidebar({
  collapsed,
  mobileOpen,
  onToggle,
  onClose,
  conversations,
  activeId,
  onSelect,
  onNew,
  onSettings,
}) {
  const compact = collapsed && !mobileOpen;
  const closeSidebar = mobileOpen ? onClose : onToggle;
  return (
    <>
      <button
        className={`sidebar-overlay ${mobileOpen ? "sidebar-overlay--visible" : ""}`}
        type="button"
        onClick={onClose}
        aria-label="Close navigation"
        tabIndex={mobileOpen ? 0 : -1}
      />
      <aside
        className={`sidebar ${compact ? "sidebar--collapsed" : ""} ${mobileOpen ? "sidebar--mobile-open" : ""}`}
        aria-label="Main navigation"
      >
        <div className="sidebar-top">
          <button
            className="brand"
            onClick={onNew}
            aria-label="CreativeFlow home"
          >
            <span className="brand-mark">
              <Icon name="spark" size={19} />
            </span>
            {!compact && (
              <span className="brand-name">
                creativeflow<span>AI</span>
              </span>
            )}
          </button>
          <button
            className="icon-button collapse-button"
            onClick={closeSidebar}
            aria-label={
              mobileOpen
                ? "Close sidebar"
                : compact
                  ? "Expand sidebar"
                  : "Collapse sidebar"
            }
          >
            <Icon name={mobileOpen ? "close" : "panel"} />
          </button>
        </div>
        <button
          className="new-chat"
          onClick={onNew}
          title={compact ? "New chat" : undefined}
        >
          <Icon name="plus" />
          {!compact && <span>New chat</span>}
        </button>
        {!compact && (
          <div className="conversation-list">
            <div className="section-label">RECENTS</div>
            {conversations.length ? (
              conversations.map((item) => (
                <button
                  key={item.id}
                  className={`conversation-item ${activeId === item.id ? "is-active" : ""}`}
                  onClick={() => onSelect(item.id)}
                  title={item.title}
                >
                  <span className="conversation-dot" />
                  <span className="conversation-label">{item.title}</span>
                </button>
              ))
            ) : (
              <p className="empty-recents">Your creations will show up here.</p>
            )}
          </div>
        )}
        <div className="sidebar-bottom">
          <button
            className="settings-link"
            onClick={onSettings}
            title={compact ? "Settings" : undefined}
          >
            <Icon name="settings" />
            {!compact && <span>Settings</span>}
          </button>
          <div className="profile">
            <div className="avatar-small">CF</div>
            {!compact && (
              <div className="profile-copy">
                <strong>Creative studio</strong>
                <small>Personal workspace</small>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
export function WelcomeScreen({ onPrompt }) {
  return (
    <div className="welcome">
      <div className="welcome-kicker">
        <span className="live-dot" /> YOUR CREATIVE PARTNER
      </div>
      <h1>
        Ideas, meet <span>imagination.</span>
      </h1>
      <p className="welcome-copy">
        Dream it up. Shape it together. Create images and videos from a simple
        conversation.
      </p>
      <div className="suggestion-grid">
        {suggestedPrompts.map((item, index) => (
          <button
            type="button"
            className={`suggestion-card suggestion-card--${index}`}
            key={item.title}
            onClick={() => selectSuggestedPrompt(item.copy, onPrompt)}
          >
            <span className="suggestion-art">
              <Icon name={item.icon} size={21} />
              <span className="art-tag">{item.tag}</span>
            </span>
            <span className="suggestion-title">{item.title}</span>
            <span className="suggestion-copy">{item.copy}</span>
            <span className="suggestion-arrow">
              <Icon name="arrow" size={16} />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
function MediaArtifact({ artifact }) {
  const files = Array.isArray(artifact?.files)
    ? artifact.files.filter(
        (file) => file && typeof file.url === "string" && file.url.length > 0,
      )
    : [];
  const videoFile = files.find(
    (file) =>
      file.mimeType?.startsWith("video/") ||
      /\.(mp4|webm|mov)(\?|$)/i.test(file.url),
  );
  const file =
    videoFile ??
    files.find(
      (item) =>
        item.mimeType?.startsWith("image/") ||
        /\.(png|jpe?g|webp|gif)(\?|$)/i.test(item.url),
    ) ??
    files[0];
  if (!file?.url) return null;
  return (
    <div className="media-card">
      <div className="media-preview">
        {videoFile ? (
          <video src={videoFile.url} controls playsInline preload="metadata" />
        ) : (
          <img
            src={file.url}
            alt={
              typeof artifact.title === "string"
                ? artifact.title
                : "AI generated artwork"
            }
          />
        )}
      </div>
      <div className="media-meta">
        <div>
          <span className="media-type">{videoFile ? "VIDEO" : "IMAGE"}</span>
          <span className="media-title">
            {typeof artifact.title === "string"
              ? artifact.title
              : "Your creation"}
          </span>
        </div>
        <a
          className="download-button"
          href={file.url}
          target="_blank"
          rel="noreferrer"
          download
          aria-label="Download media"
        >
          <Icon name="download" size={16} />
          <span>Save</span>
        </a>
      </div>
    </div>
  );
}
function Message({ message, onRetry }) {
  const safeText = typeof message.text === "string" ? message.text : "";
  const artifacts = Array.isArray(message.artifacts)
    ? message.artifacts.filter((item) => item && typeof item === "object")
    : [];
  const pendingInputs = Array.isArray(message.pendingInputs)
    ? message.pendingInputs.filter((item) => item && typeof item === "object")
    : [];
  const pending = pendingInputs[0];
  const inputRequestId = pending?.id ?? pending?.input_request_id;
  const isApproval =
    pending?.kind === "approval" || pending?.type === "approval";
  const questions =
    pending?.questions ?? (pending?.question ? [pending.question] : []);
  const continueResponse = () => {
    if (!inputRequestId) return;
    if (isApproval)
      return onRetry(
        message.id,
        { kind: "approval", decision: "approve" },
        inputRequestId,
      );
    const answers = questions.map((question) => {
      const firstOption = question.options?.[0];
      return {
        question_id: question.id,
        selected_option_ids: firstOption ? [firstOption.id] : [],
        ...(question.allow_text && !firstOption
          ? { text: "Use your best creative judgment." }
          : {}),
      };
    });
    onRetry(message.id, { kind: "answers", answers }, inputRequestId);
  };
  const questionCopy =
    questions
      .map((question) => question.text ?? question.prompt ?? "")
      .filter(Boolean)
      .join(" ") ||
    pending?.prompt ||
    "The agent needs a little more direction.";
  return (
    <article className={`message message--${message.role}`}>
      <div className="message-avatar">
        {message.role === "user" ? "Y" : <Icon name="spark" size={16} />}
      </div>
      <div className="message-body">
        <div className="message-author">
          {message.role === "user" ? "You" : "CreativeFlow"}
          <span>
            {message.role === "assistant" && message.status === "streaming"
              ? "Working on it"
              : ""}
          </span>
        </div>
        <div className="message-text">
          {safeText ||
            (message.status === "streaming" ? (
              <span className="typing">
                <i />
                <i />
                <i />
              </span>
            ) : (
              ""
            ))}
        </div>
        {artifacts.length > 0 && (
          <div className="media-grid">
            {artifacts.map((artifact) => (
              <MediaArtifact key={artifact.id} artifact={artifact} />
            ))}
          </div>
        )}
        {pending && (
          <div className="approval-card">
            <strong>
              {isApproval ? "Approval needed" : "A quick question"}
            </strong>
            <p>{questionCopy}</p>
            <button onClick={continueResponse}>
              {isApproval
                ? "Approve and continue"
                : "Continue with the first suggested option"}{" "}
              <Icon name="arrow" size={15} />
            </button>
          </div>
        )}
        {message.error && (
          <div className="error-card">
            <span>{message.error}</span>
            <button onClick={() => onRetry(message.id)}>Try again</button>
          </div>
        )}
      </div>
    </article>
  );
}
export function ChatMessages({ messages, onRetry }) {
  const bottomRef = useRef(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);
  const safeMessages = Array.isArray(messages)
    ? messages.filter(
        (message) =>
          message &&
          typeof message === "object" &&
          (message.role === "assistant" || message.role === "user"),
      )
    : [];
  return (
    <div className="messages-scroll">
      <div className="messages-inner">
        {safeMessages.map((message, index) => (
          <Message
            key={
              typeof message.id === "string" ? message.id : `message-${index}`
            }
            message={message}
            onRetry={onRetry}
          />
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}

export function PromptComposer({
  value,
  onChange,
  onSubmit,
  loading,
  onAttachment,
}) {
  const textarea = useRef(null);
  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onSubmit();
    }
  };
  useEffect(() => {
    if (textarea.current) {
      textarea.current.style.height = "auto";
      textarea.current.style.height = `${Math.min(textarea.current.scrollHeight, 160)}px`;
    }
  }, [value]);
  return (
    <div className="composer-wrap">
      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <textarea
          ref={textarea}
          rows="1"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Describe what you want to create..."
          disabled={loading}
          aria-label="Your prompt"
        />
        <div className="composer-tools">
          <div className="composer-hint">
            <button
              type="button"
              className="icon-button attach-button"
              onClick={onAttachment}
              aria-label="Attachments are planned for a future release"
            >
              <Icon name="attach" size={17} />
            </button>
            <span>
              <kbd>↵</kbd> to send <b>·</b> <kbd>shift ↵</kbd> new line
            </span>
          </div>
          <button
            className="send-button"
            type="submit"
            disabled={loading || !value.trim()}
            aria-label="Send prompt"
          >
            {loading ? (
              <span className="spinner" />
            ) : (
              <Icon name="send" size={18} />
            )}
          </button>
        </div>
      </form>
      <p className="composer-footnote">
        CreativeFlow can make mistakes. Review generated work before you use it.
      </p>
    </div>
  );
}
