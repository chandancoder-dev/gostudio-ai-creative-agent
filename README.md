# CreativeFlow AI

CreativeFlow AI is a chat based creative workspace for turning natural language briefs into images and video. The React interface streams progress from the official fal Agent SDK, keeps fal conversation IDs for follow ups, and shows generated artifacts in the conversation.

## Requirements

- Node.js 22.22 or later
- npm
- A fal API key with the Agent permission preset

## Setup

1. Configure the API:

   ```sh
   cd server
   npm install
   cp .env.example .env
   ```

2. Add your key to `server/.env` as `FAL_KEY=...`. Never place this key in frontend code or commit it.
3. In another terminal:

   ```sh
   cd client
   npm install
   npm run dev
   ```

4. Start the API from `server`:

   ```sh
   npm run dev
   ```

Open `http://localhost:5173`. The health endpoint is `http://localhost:5000/api/health`. For production client assets, run `npm run build` from `client`. Configure `CLIENT_ORIGIN` and `PORT` on the server as needed.

## Version 1 — built

- Responsive dark creative workspace, collapsible sidebar, recent conversations for the current session.
- Natural language image and video generation using `@fal-ai/client` on the server.
- Server sent event snapshots with live text, generation phase, input requests, errors, and media artifacts.
- Follow up prompts use fal conversation IDs; pending input can continue the existing response.
- In chat image previews, video playback controls, and save links.
- Enter to send, Shift+Enter for new lines, loading states and retry actions.
- Request validation, friendly API errors, health endpoint, and server only fal credentials.

## Version 2 — future improvements

- Image and video reference uploads and external URL attachments.
- Persistent conversation history and user authentication.
- Image and video model selection and generation controls.
- Saved creative skills and OpenUI forms.
- Audio and 3D generation.

## Architecture and trade-offs

The browser sends prompts to Express. Express owns fal credentials and streams complete Agent SDK snapshots to the client as server sent events. The UI replaces the current assistant snapshot instead of appending duplicate text. fal conversation IDs support follow ups without a database in Version 1. Chat history currently lasts only for the browser session. Generated URLs follow fal artifact retention rules.

## Smoke test

1. Start both processes and confirm `/api/health` returns `success: true`.
2. Ask: “Generate a studio product photo of a blue glass perfume bottle.” Confirm progress and the real image artifact appear.
3. Ask: “Make the lighting warmer.” Confirm the follow up uses the same conversation.
4. Ask for a short cinematic video; play and save the result.
5. Stop the API and confirm the chat shows a retryable error.

An Agent enabled fal key and network access are required. Real generations may incur fal charges.
