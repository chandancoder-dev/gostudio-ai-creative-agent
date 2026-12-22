import { useEffect, useRef, useState } from "react";
import { downloadMediaFile } from "../services/chatService.js";
import {
  selectSuggestedPrompt,
  suggestedPrompts,
} from "../services/creativePrompts.js";
import { EDITING_MODELS, GENERATION_MODELS } from "../services/models.js";
import { MarkdownMessage } from "./MarkdownMessage.jsx";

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
    logout: (
      <>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
      </>
    ),
    eye: (
      <>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    eyeOff: (
      <>
        <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
        <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
        <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
        <line x1="2" y1="2" x2="22" y2="22" />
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
  onLogout,
  username,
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
          {onLogout && (
            <button
              className="settings-link logout-link"
              onClick={onLogout}
              title={compact ? "Log out" : undefined}
            >
              <Icon name="logout" />
              {!compact && <span>Log out</span>}
            </button>
          )}
          <div className="profile">
            <div className="avatar-small">CF</div>
            {!compact && (
              <div className="profile-copy">
                <strong>{username || "Creative studio"}</strong>
                <small>Evaluator session</small>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
export function WelcomeScreen({ onPrompt, onSelectSuggestion }) {
  const handleCardClick = (item) => {
    if (typeof onSelectSuggestion === "function") {
      onSelectSuggestion(item);
      return;
    }
    selectSuggestedPrompt(item.copy, onPrompt);
  };
  return (
    <div className="welcome">
      <div className="welcome-kicker">
        <span className="live-dot" /> VERSION 1 · IMAGE GENERATION &amp; EDITING
      </div>
      <h1>
        Ideas, meet <span>imagination.</span>
      </h1>
      <p className="welcome-copy">
        Dream it up. Shape it together. Generate and edit studio-grade images
        from a simple conversation.
      </p>
      <div className="suggestion-grid">
        {suggestedPrompts.map((item, index) => (
          <button
            type="button"
            className={`suggestion-card suggestion-card--${index}`}
            key={item.title}
            onClick={() => handleCardClick(item)}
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
      <div className="v2-banner" aria-label="Version 2 roadmap">
        <span className="v2-badge">VERSION 2 · COMING SOON</span>
        <span>
          Video generation, video editing, audio &amp; 3D workflows are planned
          for Version 2.
        </span>
      </div>
    </div>
  );
}
function SaveMediaButton({ url, title, mimeType, onError }) {
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadMediaFile({ url, title, mimeType });
    } catch (error) {
      onError?.(error);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <button
      type="button"
      className="download-button"
      onClick={handleDownload}
      disabled={downloading}
      aria-label={downloading ? "Downloading media" : "Download media"}
    >
      {downloading ? (
        <span className="spinner spinner--sm" />
      ) : (
        <Icon name="download" size={16} />
      )}
      <span>{downloading ? "Saving..." : "Save"}</span>
    </button>
  );
}

function MediaArtifact({ artifact, onPreview, onDownloadError }) {
  const files = Array.isArray(artifact?.files)
    ? artifact.files.filter(
        (file) => file && typeof file.url === "string" && file.url.length > 0,
      )
    : [];
  const videoFile = files.find(
    (file) =>
      file.mimeType?.startsWith("video/") ||
      artifact?.mediaType === "video" ||
      /\.(mp4|webm|mov)(\?|$)/i.test(file.url),
  );
  const file =
    videoFile ??
    files.find(
      (item) =>
        item.mimeType?.startsWith("image/") ||
        artifact?.mediaType === "image" ||
        /\.(png|jpe?g|webp|gif)(\?|$)/i.test(item.url),
    ) ??
    files[0];
  if (!file?.url) return null;
  const title =
    typeof artifact.title === "string" && artifact.title
      ? artifact.title
      : "Your creation";
  return (
    <div className="media-card">
      <div className="media-preview">
        {videoFile ? (
          <video src={videoFile.url} controls playsInline preload="metadata" />
        ) : (
          <button
            type="button"
            className="media-preview-button"
            onClick={() =>
              onPreview?.({ url: file.url, title, mimeType: file.mimeType })
            }
            aria-label={`Preview ${title}`}
          >
            <img src={file.url} alt={title} />
          </button>
        )}
      </div>
      <div className="media-meta">
        <div>
          <span className="media-type">{videoFile ? "VIDEO" : "IMAGE"}</span>
          <span className="media-title">{title}</span>
        </div>
        <SaveMediaButton
          url={file.url}
          title={title}
          mimeType={file.mimeType}
          onError={onDownloadError}
        />
      </div>
    </div>
  );
}
function Message({ message, onRetry, onPreview, onDownloadError }) {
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
              ? message.progressLabel || "Working on it"
              : ""}
          </span>
        </div>
        {message.role === "user" && message.attachment?.url && (
          <div className="user-attachment">
            <img
              src={message.attachment.url}
              alt={message.attachment.fileName || "Reference image"}
            />
            <span>{message.attachment.fileName || "Reference image"}</span>
          </div>
        )}
        {message.role === "assistant" ? (
          safeText ? (
            <MarkdownMessage content={safeText} />
          ) : message.status === "streaming" ? (
            <div className="message-text">
              <span className="typing">
                <i />
                <i />
                <i />
              </span>
            </div>
          ) : null
        ) : (
          <div className="message-text">{safeText}</div>
        )}
        {artifacts.length > 0 && (
          <div className="media-grid">
            {artifacts.map((artifact) => (
              <MediaArtifact
                key={artifact.id}
                artifact={artifact}
                onPreview={onPreview}
                onDownloadError={onDownloadError}
              />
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
export function ChatMessages({ messages, onRetry, onDownloadError }) {
  const bottomRef = useRef(null);
  const [previewMedia, setPreviewMedia] = useState(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);
  useEffect(() => {
    if (!previewMedia) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setPreviewMedia(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewMedia]);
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
            onPreview={setPreviewMedia}
            onDownloadError={onDownloadError}
          />
        ))}
        <div ref={bottomRef} />
      </div>
      {previewMedia && (
        <div
          className="image-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={previewMedia.title}
          onClick={() => setPreviewMedia(null)}
        >
          <div
            className="image-lightbox-card"
            onClick={(event) => event.stopPropagation()}
          >
            <img src={previewMedia.url} alt={previewMedia.title} />
            <div className="image-lightbox-bar">
              <span>{previewMedia.title}</span>
              <div className="image-lightbox-actions">
                <SaveMediaButton
                  url={previewMedia.url}
                  title={previewMedia.title}
                  mimeType={previewMedia.mimeType}
                  onError={onDownloadError}
                />
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setPreviewMedia(null)}
                  aria-label="Close preview"
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PromptComposer({
  value,
  onChange,
  onSubmit,
  loading,
  selectedModel,
  onModelChange,
  attachment,
  uploadingAttachment,
  onSelectFile,
  onRemoveAttachment,
  fileInputRef,
}) {
  const textarea = useRef(null);
  const localFileRef = useRef(null);
  const resolvedFileRef = fileInputRef || localFileRef;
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
  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onSelectFile?.(file);
  };
  return (
    <div className="composer-wrap">
      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        {(attachment || uploadingAttachment) && (
          <div className="attachment-chip">
            {attachment?.previewUrl || attachment?.url ? (
              <img
                src={attachment.previewUrl || attachment.url}
                alt={attachment.fileName || "Reference"}
              />
            ) : (
              <span className="spinner" />
            )}
            <div className="attachment-chip-meta">
              <strong>
                {uploadingAttachment
                  ? "Uploading reference image..."
                  : attachment?.fileName || "Reference image"}
              </strong>
              <small>
                {uploadingAttachment
                  ? "Sending to fal storage"
                  : "Ready for image editing"}
              </small>
            </div>
            {!uploadingAttachment && (
              <button
                type="button"
                className="icon-button attachment-remove"
                onClick={onRemoveAttachment}
                aria-label="Remove reference image"
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>
        )}
        <textarea
          ref={textarea}
          rows="1"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            attachment
              ? "Describe how you want to edit this image..."
              : "Describe what you want to create..."
          }
          disabled={loading}
          aria-label="Your prompt"
        />
        <div className="composer-tools">
          <div className="composer-hint">
            <input
              ref={resolvedFileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFileChange}
              hidden
            />
            <button
              type="button"
              className={`icon-button attach-button ${attachment ? "is-attached" : ""}`}
              onClick={() => resolvedFileRef.current?.click()}
              disabled={loading || uploadingAttachment}
              aria-label="Attach reference image for editing"
              title="Attach reference image (PNG, JPEG, WebP, GIF up to 8 MB)"
            >
              <Icon name="attach" size={17} />
            </button>
            <select
              className="model-select"
              value={selectedModel}
              onChange={(event) => onModelChange?.(event.target.value)}
              disabled={loading}
              aria-label="Select AI model"
              title="Model preference passed to the fal Agent SDK"
            >
              <optgroup label="Image generation">
                {GENERATION_MODELS.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Image editing">
                {EDITING_MODELS.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.label}
                  </option>
                ))}
              </optgroup>
            </select>
            <span className="composer-kbd-hint">
              <kbd>↵</kbd> to send <b>·</b> <kbd>shift ↵</kbd> new line
            </span>
          </div>
          <button
            className="send-button"
            type="submit"
            disabled={loading || uploadingAttachment || !value.trim()}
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
        CreativeFlow V1 supports image generation &amp; editing. Video workflows
        coming in V2.
      </p>
    </div>
  );
}
