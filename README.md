# CreativeFlow AI

## Version 1 — Implemented (Image Generation & Image Editing)

- **Conversational Image Generation & Editing**: Natural-language image creation and reference-image editing powered by the official `@fal-ai/client` Agent SDK over Server-Sent Events (SSE).
- **8 GoStudio-Approved Models**:
  - **Text-to-image (5)**: `fal-ai/flux/schnell`, `fal-ai/flux/dev`, `fal-ai/nano-banana`, `fal-ai/nano-banana-2`, `openai/gpt-image-2`
  - **Image editing (3)**: `fal-ai/nano-banana/edit`, `fal-ai/nano-banana-2/edit`, `openai/gpt-image-2/edit`
- **Reference Image Upload**: Attach PNG, JPEG, WebP, or GIF images (up to 8 MB) in the composer; the Express backend uploads them via `falClient.storage.upload` and sends them as `input_image` items.
- **Direct Image Download & Preview**: Click generated images for a full-size lightbox preview, or click **Save** for direct Blob download (with a secure `/api/download` fallback restricted to `https://*.fal.media`).
- **GFM Markdown Rendering**: Assistant responses render headings, lists, blockquotes, tables, links, and code blocks via `react-markdown` and `remark-gfm` without `dangerouslySetInnerHTML`.
- **Evaluator Authentication**: A React sign-in screen and Node.js/Express authentication protect generation, editing, upload, model, and download endpoints with signed `HttpOnly` session cookies.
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
- A fal API key configured as `FAL_KEY` in the backend environment. For local development, use `server/.env` (ignored by Git).

## Setup & Startup (Windows PowerShell)

### 1. Configure and start the backend (`server`)

Open a PowerShell terminal:

```powershell
cd server
npm install
Copy-Item .env.example .env
```

For local development, configure the backend variables in `server/.env`. Use placeholders in documentation and keep real values out of frontend code and Git:

```env
PORT=5000
FAL_KEY=your_fal_api_key
EVALUATOR_USERNAME=your_evaluator_username
EVALUATOR_PASSWORD_HASH=your_bcrypt_password_hash
SESSION_SECRET=your_long_random_session_secret
CLIENT_ORIGIN=http://localhost:5173
UPSTASH_REDIS_REST_URL=https://your_upstash_redis_rest_url
UPSTASH_REDIS_REST_TOKEN=your_upstash_redis_rest_token
```

To generate a bcrypt hash for `EVALUATOR_PASSWORD_HASH` in PowerShell (from `server/`):

```powershell
node -e "import('bcryptjs').then(b => b.default.hash('your_password', 10).then(console.log))"
```

*(For local testing only, `EVALUATOR_PASSWORD` can be used instead of `EVALUATOR_PASSWORD_HASH`; bcrypt-formatted values are verified with `bcrypt.compare()`, otherwise comparison is timing-safe. Production should use `EVALUATOR_PASSWORD_HASH`.)*

Start the API server (`nodemon` in development, or `npm start` for plain Node):

```powershell
npm run dev
```

The API listens on `http://localhost:5000` (`GET /api/health` is public; authenticated API routes require a session). In local development, an in-memory session and rate-limit fallback is available when Redis variables are unset.

### 2. Install and start the frontend (`client`)

Open a second PowerShell terminal:

```powershell
cd client
npm install
npm run dev
```

Open `http://localhost:5173`. Available `client/package.json` scripts:

- `npm run dev` — Start Vite dev server
- `npm run build` — Build the production bundle into `client/dist`
- `npm run preview` — Preview the production build locally
- `npm run lint` — Run `oxlint`
- `npm test` — Run frontend tests with `node --test`

## Authentication & Evaluator Access

- **Login UI and backend**: `client/src/components/LoginScreen.jsx` provides the React evaluator login screen. The Node.js/Express backend handles login, logout, session checks, and API authorization.
- **Credential checks**: The username is compared with a timing-safe comparison. Password hashes are verified with `bcryptjs` (`bcrypt.compare()`). Login responses use generic messages and do not disclose internal authentication or hosting configuration.
- **Signed session cookie**: Successful login issues the `cf_session` cookie containing an HMAC-SHA256-signed session identifier. The cookie is `HttpOnly`, uses `SameSite=Lax`, has `Secure` enabled in production, and expires after 8 hours.
- **Login and logout**: `POST /api/auth/login` creates a session. `POST /api/auth/logout` deletes the stored session to revoke access and clears the cookie. `GET /api/auth/me` checks the current session.
- **Protected AI routes**: `requireAuth` protects `GET /api/models`, `GET /api/download`, `POST /api/upload`, `POST /api/chat/stream`, and `POST /api/chat/artifacts/:id`. Unauthenticated requests receive HTTP `401`. `GET /api/health` and the `/api/auth/*` routes are public.

## Upstash Redis Integration

- **Shared serverless sessions**: Upstash Redis stores session data centrally with an 8-hour TTL (`28,800` seconds). Vercel serverless instances can read the same session rather than relying on an individual instance's memory.
- **Distributed login rate limiting**: Redis stores failed login attempt counters by client IP. The limit is 5 failed attempts within a 15-minute window. A successful login clears that IP's counter.
- **Session revocation**: Logout deletes the session record from Redis, so subsequent requests cannot use that session.
- **Production requirement**: Redis credentials are read from `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (Vercel Marketplace `KV_REST_API_URL` and `KV_REST_API_TOKEN` are also supported in code). Authentication fails safely when Redis is unavailable or not configured in production. Local development can use in-memory storage.
- **Data scope**: Redis is used for authentication sessions and rate limiting. It does not store generated images or permanent conversation history. Recent conversation data is stored in the browser's `localStorage`; a persistent server-side conversation database is a planned future improvement.

## Environment Variables

Configure these values in the **backend hosting environment**. The examples below are placeholders only:

```env
FAL_KEY=your_fal_api_key
EVALUATOR_USERNAME=your_evaluator_username
EVALUATOR_PASSWORD_HASH=your_bcrypt_password_hash
SESSION_SECRET=your_long_random_session_secret
CLIENT_ORIGIN=https://your-frontend-domain.example
UPSTASH_REDIS_REST_URL=https://your_upstash_redis_rest_url
UPSTASH_REDIS_REST_TOKEN=your_upstash_redis_rest_token
```

Vercel automatically sets `NODE_ENV=production`. Keep all secrets in the backend hosting environment; never commit them to GitHub or expose them through frontend environment variables.

## Vercel Deployment Architecture

The frontend and backend are deployed as separate Vercel projects:

- **Frontend**: React + Vite, project directory `client`, deployed at [https://creativeflow-ai-iota.vercel.app](https://creativeflow-ai-iota.vercel.app).
- **Backend**: Node.js + Express using Vercel's Express serverless support, project directory `server`, deployed at [https://creativeflow-ai-api.vercel.app](https://creativeflow-ai-api.vercel.app). It handles evaluator authentication, fal Agent SDK requests, and protected API endpoints.
- **API connection**: In production, the frontend calls the same-origin `/api` path. `client/vercel.json` rewrites `/api/:path*` to `https://creativeflow-ai-api.vercel.app/api/:path*`. Session cookies remain same-origin from the browser's perspective and use secure `HttpOnly` settings.
- **Backend configuration**: Set the environment variables listed above in the backend Vercel project. Set `CLIENT_ORIGIN` to the exact frontend origin, `https://creativeflow-ai-iota.vercel.app`. `NODE_ENV` is provided by Vercel.

## Project Structure

```text
client/
  src/components/LoginScreen.jsx   # Evaluator sign-in screen
  src/services/authService.js      # Same-origin login, session check, and logout requests
  vercel.json                      # Frontend /api rewrite to the backend project
  tests/                           # Chat flow and Markdown tests
server/
  routes/authRoutes.js             # Login, logout, and session endpoints
  services/authService.js          # Credential checks, signed sessions, Redis, and rate limiting
  routes/chatRoutes.js             # Protected models, upload, chat, and download endpoints
  server.js                        # Express app and Vercel serverless entry point
  tests/auth.test.js               # Authentication, Redis, cookie, origin, and access tests
```

## Architecture & Trade-offs

- **Server-owned credentials**: The browser communicates only with Express (`/api/chat/stream`, `/api/upload`, `/api/download`, `/api/models`, `/api/health`). `FAL_KEY` never leaves the backend.
- **Snapshot replacement**: The UI replaces the active assistant message with each incoming Agent SDK snapshot so streamed Markdown and artifacts never duplicate.
- **Model selection**: Text-to-image models pass `fal.generation_settings_overrides` (`preferredModels["text-to-image"]` and `groups["text-to-image"]`). Because `@fal-ai/client`'s `AgentGenerationTask` does not expose an image-editing task key, editing models pass `[Preferred image editing model: ...]` alongside `input_image`; the fal Agent orchestrator makes final tool-routing decisions.
- **Local persistence**: Version 1 stores recent threads in browser `localStorage` instead of a server-side database; media URLs follow fal artifact retention rules.

## Security & API Protections

- **Origin validation**: State-changing `/api` requests validate `Origin` or `Referer` against the configured `CLIENT_ORIGIN`. CORS allows configured origins with credentials and does not use wildcard origins.
- **Cookie protection**: Session cookies are signed, `HttpOnly`, `SameSite=Lax`, `Secure` in production, and have an 8-hour lifetime.
- **Distributed rate limiting**: Failed login attempts are counted by IP in Redis and limited to five per 15-minute window.
- **Download protection**: The authenticated `/api/download` endpoint only fetches HTTPS URLs under `fal.media`, sanitizes the filename, and applies a 15-second upstream timeout.
- **Session lifecycle**: Redis holds session data until expiry or logout. Logout deletes the Redis record and clears the browser cookie.

## Verification Status

Verified locally during this README update:

- **Backend**: `cd server; npm test` — 8/8 tests passed, including credential verification, Redis session sharing and expiry, logout revocation, distributed rate limiting, production cookie settings, protected routes, origin validation, and the Vercel Express entry point.
- **Frontend**: `cd client; npm test` — 16/16 tests passed, covering suggestion and chat flow, Agent stream and error handling, and safe GFM Markdown rendering.
- **Lint**: `cd client; npm run lint` — completed with 0 errors and 6 warnings.
- **Production build**: `cd client; npm run build -- --outDir <temporary-folder>` — Vite production build succeeded (277 modules transformed). Build output was directed outside the project so the README remains the only project file changed.

A live fal smoke test requires an authorized account with available fal access and may use paid credits; it was not part of these local checks:

1. Select `fal-ai/flux/schnell` and submit an image prompt; verify progress, Markdown output, lightbox preview, and **Save** download.
2. Send a follow-up prompt in the same thread to verify `conversationId` continuation.
3. Attach a reference image, select `fal-ai/nano-banana/edit`, and submit an edit instruction.
