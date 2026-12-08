# CreativeFlow AI

## Version 1 — Implemented (Image Generation & Image Editing)

- **Conversational Image Generation & Editing**: Natural-language image creation and reference-image editing powered by the official `@fal-ai/client` Agent SDK over Server-Sent Events (SSE).
- **8 GoStudio-Approved Models**:
  - **Text-to-image (5)**: `fal-ai/flux/schnell`, `fal-ai/flux/dev`, `fal-ai/nano-banana`, `fal-ai/nano-banana-2`, `openai/gpt-image-2`
  - **Image editing (3)**: `fal-ai/nano-banana/edit`, `fal-ai/nano-banana-2/edit`, `openai/gpt-image-2/edit`
- **Reference Image Upload**: Attach PNG, JPEG, WebP, or GIF images (up to 8 MB) in the composer; the Express backend uploads them via `falClient.storage.upload` and sends them as `input_image` items.
- **Direct Image Download & Preview**: Click generated images for a full-size lightbox preview, or click **Save** for direct Blob download (with a secure `/api/download` fallback restricted to `https://*.fal.media`).
- **GFM Markdown Rendering**: Assistant responses render headings, lists, blockquotes, tables, links, and code blocks via `react-markdown` and `remark-gfm` without `dangerouslySetInnerHTML`.
- **Workspace Layout & Local History**: Fixed collapsible sidebar, independently scrolling conversation area, anchored prompt composer, mobile slide-out drawer, `conversationId` continuation, and `localStorage` session persistence.

## Version 2 — Planned Future Improvements

1. Video generation
2. Video editing
3. Video model selection
4. Audio generation
5. 3D generation
6. Persistent database storage, user authentication, and saved creative skills

---

CreativeFlow AI is a chat-based creative workspace for turning natural-language briefs into generated and edited images. The React frontend streams live progress snapshots from an Express backend that keeps fal credentials isolated on the server.

## Requirements

- **Node.js** 22.22 or later and **npm**
- **GoStudio personal fal API key** stored as `FAL_KEY` in `server/.env` (`.env` is ignored by Git)

## Setup & Startup (Windows PowerShell)

### 1. Configure and start the backend (`server`)

Open a PowerShell terminal:

```powershell
cd server
npm install
Copy-Item .env.example .env
```

Open `server/.env` in your editor and set `FAL_KEY` to your GoStudio-provided fal API key (never place this key in frontend code, documentation, or Git commits):

```env
PORT=5000
FAL_KEY=your_gostudio_fal_api_key_here
CLIENT_ORIGIN=http://localhost:5173
```

Start the API server (`nodemon` in development, or `npm start` for plain Node):

```powershell
npm run dev
```

The API listens on `http://localhost:5000` (`GET /api/health`, `GET /api/models`).

### 2. Install and start the frontend (`client`)

Open a second PowerShell terminal:

```powershell
cd client
npm install
npm run dev
```

Open `http://localhost:5173`. Available `client/package.json` scripts:
- `npm run dev` — Start Vite dev server
- `npm run build` — Build production bundle into `client/dist`
- `npm run preview` — Preview the production build locally
- `npm run lint` — Run `oxlint`
- `npm test` — Run local unit tests (`node --test`)

## Architecture & Trade-offs

- **Server-owned credentials**: The browser communicates only with Express (`/api/chat/stream`, `/api/upload`, `/api/download`, `/api/models`, `/api/health`). `FAL_KEY` never leaves `server/`.
- **Snapshot replacement**: The UI replaces the active assistant message with each incoming Agent SDK snapshot so streamed Markdown and artifacts never duplicate.
- **Model selection**: Text-to-image models pass `fal.generation_settings_overrides` (`preferredModels["text-to-image"]` and `groups["text-to-image"]`). Because `@fal-ai/client`'s `AgentGenerationTask` does not expose an image-editing task key, editing models pass `[Preferred image editing model: ...]` alongside `input_image`; the fal Agent orchestrator makes final tool-routing decisions.
- **Local persistence**: Version 1 stores recent threads in `localStorage` instead of a database; media URLs follow fal artifact retention rules.

## Verification Status

- **Locally tested (no fal credits consumed)**:
  - `client`: `npm run build` (Vite production bundle), `npm run lint` (`oxlint`, 0 errors), and `npm test` (16/16 unit tests covering chat flow, error handling, and GFM Markdown/streaming/HTML safety).
  - `server`: `node --check` syntax checks, `FAL_KEY` env loading check, `GET /api/health`, `GET /api/models` (8 models), and HTTP `400` validation on unapproved models, invalid uploads, and untrusted `/api/download` URLs.
- **Requires live fal credits (manual smoke test)**:
  1. Select `fal-ai/flux/schnell` and submit an image prompt; verify progress, Markdown output, lightbox preview, and **Save** download.
  2. Send a follow-up prompt in the same thread to verify `conversationId` continuation.
  3. Attach a reference image, select `fal-ai/nano-banana/edit`, and submit an edit instruction.
