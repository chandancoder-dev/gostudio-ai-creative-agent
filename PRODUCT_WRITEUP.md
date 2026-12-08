# CreativeFlow AI — Product Writeup

## Version 1 Scope (Implemented)

- Conversational image generation and reference-image editing via `@fal-ai/client` Agent SDK SSE streaming.
- Curated 8-model selector enforced on both frontend and backend (5 text-to-image, 3 image-editing models).
- Reference image upload (`POST /api/upload` via `falClient.storage.upload`) with inline preview and auto-switch to an editing model.
- GFM Markdown rendering (`react-markdown` + `remark-gfm`, no `dangerouslySetInnerHTML`).
- Click-to-preview lightbox and direct **Save** Blob download (with `/api/download` fallback restricted to `https://*.fal.media`).
- Fixed collapsible sidebar, independently scrolling chat area, `conversationId` continuation, and `localStorage` session persistence.

## Version 2 Scope (Planned)

1. Video generation
2. Video editing
3. Video model selection
4. Audio generation
5. 3D generation
6. Persistent database history, user authentication, and saved creative skills

## User Problems

Creators using generative AI tools often hit three friction points:

1. **Fragmented workflows**: Generating an image, uploading it to a separate editor, and iterating on lighting or composition forces users to switch tools and repeat context.
2. **Poor response & media UX**: Raw Markdown syntax (`**`, `#`, tables) clutters output, and cross-origin media links open new tabs instead of downloading directly.
3. **Credential & model sprawl**: Exposing API keys in the browser is unsafe, while exposing dozens of unvetted models overwhelms first-time users.

## Features Selected & Why

- **Agent SDK SSE Streaming & Continuation**: Streams live operation progress and reuses `conversationId` so creators refine outputs naturally in one thread.
- **Curated 8-Model Selector:** Presents only the eight GoStudio-approved models and validates model selections on the frontend and backend. Text-to-image preferences use the SDK's generation settings overrides; image-editing preferences are passed as turn context alongside the reference image, with final tool routing handled by the fal Agent orchestrator.
- **GFM Markdown & Direct Downloads**: Turns structured AI briefs into readable formatting and ensures **Save** downloads the image file directly without exposing `FAL_KEY`.

## Product Prioritisation & Trade-offs

- **Image-only Version 1**: Prioritised the complete image generation/editing loop and server-side key isolation while deferring video, audio, 3D, auth, and database storage to Version 2.
- **Local persistence over a database**: `localStorage` preserves threads and `conversationId` across reloads with zero backend DB overhead; media URLs remain subject to fal retention.
- **Model selection within Agent orchestration**: `AgentGenerationTask` in `@fal-ai/client` supports `text-to-image` overrides via `generation_settings_overrides`, whereas image-editing models have no dedicated task key and are passed as turn context alongside `input_image`; the Agent orchestrator controls final tool routing.

## Engineering Lessons Learned

- **Snapshot replacement**: The Agent SDK emits full `AgentResponseView` snapshots rather than token deltas; replacing the active assistant state per snapshot prevents duplicate Markdown and artifacts.
- **Cross-origin download behaviour**: Browsers ignore `<a download>` on cross-origin `fal.media` URLs; combining a CORS Blob fetch with a host-restricted `/api/download` proxy enabled reliable one-click downloads.
- **Layout & Markdown edge cases**: Constraining `.app-shell` to `100dvh` with `overflow: hidden` and a fixed sidebar kept long conversations from scrolling the sidebar away, and stripping `react-markdown`'s `node` prop prevented `[object Object]` attributes in rendered links and tables.
