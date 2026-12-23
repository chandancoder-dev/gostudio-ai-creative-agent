# CreativeFlow AI

## Version 1 — Implemented (Image Generation & Image Editing)

- **Conversational Image Generation & Editing**: Natural-language image creation and reference-image editing powered by the official `@fal-ai/client` Agent SDK over Server-Sent Events (SSE).
- **8 GoStudio-Approved Models**:
  - **Text-to-image (5)**: `fal-ai/flux/schnell`, `fal-ai/flux/dev`, `fal-ai/nano-banana`, `fal-ai/nano-banana-2`, `openai/gpt-image-2`
  - **Image editing (3)**: `fal-ai/nano-banana/edit`, `fal-ai/nano-banana-2/edit`, `openai/gpt-image-2/edit`
- **Reference Image Upload**: Attach PNG, JPEG, WebP, or GIF images (up to 8 MB) in the composer; the Express backend uploads them via `falClient.storage.upload` and sends them as `input_image` items.
- **Direct Image Download & Preview**: Click generated images for a full-size lightbox preview, or click **Save** for direct Blob download (with a secure `/api/download` fallback restricted to `https://*.fal.media`).
- **GFM Markdown Rendering**: Assistant responses render headings, lists, blockquotes, tables, links, and code blocks via `react-markdown` and `remark-gfm` without `dangerouslySetInnerHTML`.
- **Evaluator Authentication**: Server-side session authentication (`HttpOnly` signed cookies) protecting all generation, editing, upload, model, and download endpoints.
- **Workspace Layout & Local History**: Fixed collapsible sidebar, independently scrolling conversation area, anchored prompt composer, mobile slide-out drawer, `conversationId` continuation, and `localStorage` session persistence.

## Version 2 — Planned Future Improvements

1. Video generation
2. Video editing
3. Video model selection
4. Audio generation
5. 3D generation
6. Persistent database storage, multi-user accounts, and saved creative skills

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

Open `server/.env` in your editor and configure the required environment variables (never place real values in frontend code, documentation, or Git commits):

```env
PORT=5000
FAL_KEY=your_gostudio_fal_api_key
CLIENT_ORIGIN=http://localhost:5173
EVALUATOR_USERNAME=your_evaluator_username
EVALUATOR_PASSWORD_HASH=your_bcrypt_password_hash
SESSION_SECRET=replace_with_a_long_random_secret
```

To generate a bcrypt hash for `EVALUATOR_PASSWORD_HASH` in PowerShell (from `server/`):

```powershell
node -e "import('bcryptjs').then(b => b.default.hash('your_password', 10).then(console.log))"
```

*(For quick local testing only, `EVALUATOR_PASSWORD` can be set instead of `EVALUATOR_PASSWORD_HASH`; if it starts with `$2a$`/`$2b$`/`$2y$` it is verified with `bcrypt.compare()`, otherwise with a timing-safe comparison.)*

Start the API server (`nodemon` in development, or `npm start` for plain Node):

```powershell
npm run dev
```

The API listens on `http://localhost:5000` (`GET /api/health` is public; `GET /api/models`, `/api/chat/*`, `/api/upload`, and `/api/download` require an authenticated session).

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

## Authentication & Evaluator Access

- **Session architecture**: `POST /api/auth/login` verifies `EVALUATOR_USERNAME` using `crypto.timingSafeEqual` and verifies `EVALUATOR_PASSWORD_HASH` (or `EVALUATOR_PASSWORD`) using `bcryptjs` `bcrypt.compare()` (with `timingSafeEqual` fallback for non-hashed local `EVALUATOR_PASSWORD`), enforces per-IP rate limiting (5 failed attempts per 15 minutes -> HTTP `429`), and issues an HMAC-SHA256-signed `cf_session` `HttpOnly` cookie (`SameSite=Lax`, `Secure: true` in production/Vercel).
- **Shared serverless session & rate-limit store**: In production / Vercel (`NODE_ENV=production` or `VERCEL=1`), sessions (8-hour TTL) and distributed login rate limits are stored in Upstash Redis (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`, or Vercel Marketplace `KV_REST_API_URL` + `KV_REST_API_TOKEN`). If Redis is not configured or unavailable in production, authentication fails safely with HTTP `503`. Local development falls back to in-memory `Map` storage when Redis variables are unset.
- **Protected routes**: `requireAuth` protects `GET /api/models`, `GET /api/download`, `POST /api/upload`, `POST /api/chat/stream`, and `POST /api/chat/artifacts/:id` (unauthenticated requests receive HTTP `401`). Only `GET /api/health` and `/api/auth/*` (`GET /api/auth/me`, `POST /api/auth/login`, `POST /api/auth/logout`) are public. State-changing `/api` requests validate `Origin`/`Referer` against `CLIENT_ORIGIN` (no wildcard CORS).
- **Two-project Vercel deployment (same-origin `/api/*` rewrite)**:
  - **Backend project (`server`)**: Deploy `server/` with zero-config Express (`server/server.js` exports `app` and skips `app.listen` when `VERCEL=1`). Set `FAL_KEY`, `EVALUATOR_USERNAME`, `EVALUATOR_PASSWORD_HASH`, `SESSION_SECRET`, `CLIENT_ORIGIN` (exact frontend `https://...` origin), and `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL`/`KV_REST_API_TOKEN`).
  - **Frontend project (`client`)**: Update `client/vercel.json` so `/api/(.*)` rewrites to your deployed backend Vercel domain (`https://<backend-domain>/api/$1`). Production frontend builds automatically call `/api`, keeping cookies same-origin (`SameSite=Lax; HttpOnly; Secure`).
- **Evaluator access**: Open the deployed frontend URL, sign in on the **Sign in** screen with the configured `EVALUATOR_USERNAME` and evaluator password, use the workspace, and click **Log out** in the sidebar when finished to invalidate the server session.

## Architecture & Trade-offs

- **Server-owned credentials**: The browser communicates only with Express (`/api/chat/stream`, `/api/upload`, `/api/download`, `/api/models`, `/api/health`). `FAL_KEY` never leaves `server/`.
- **Snapshot replacement**: The UI replaces the active assistant message with each incoming Agent SDK snapshot so streamed Markdown and artifacts never duplicate.
- **Model selection**: Text-to-image models pass `fal.generation_settings_overrides` (`preferredModels["text-to-image"]` and `groups["text-to-image"]`). Because `@fal-ai/client`'s `AgentGenerationTask` does not expose an image-editing task key, editing models pass `[Preferred image editing model: ...]` alongside `input_image`; the fal Agent orchestrator makes final tool-routing decisions.
- **Local persistence**: Version 1 stores recent threads in `localStorage` instead of a database; media URLs follow fal artifact retention rules.

## Verification Status

- **Locally tested (no fal credits consumed)**:
  - `client`: `npm run build` (Vite production bundle), `npm run lint` (`oxlint`, 0 errors), and `npm test` (16/16 unit tests covering chat flow, error handling, and GFM Markdown/streaming/HTML safety).
  - `server`: `npm test` (6/6 auth unit tests covering `timingSafeEqual` credentials, session lifecycle, rate limiting, cookie flags, `requireAuth`, and origin validation), `node --check` syntax checks, and live HTTP checks confirming `GET /api/health` (`200`), unauthenticated `401` on all protected routes, login/logout cookie flow, rate limiting (`429`), `GET /api/models` (`200`), and `400` input validation.
- **Requires live fal credits (manual smoke test)**:
  1. Select `fal-ai/flux/schnell` and submit an image prompt; verify progress, Markdown output, lightbox preview, and **Save** download.
  2. Send a follow-up prompt in the same thread to verify `conversationId` continuation.
  3. Attach a reference image, select `fal-ai/nano-banana/edit`, and submit an edit instruction.
