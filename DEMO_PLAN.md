# Demo Plan (Optional Resource · 3–5 Minutes)

1. **0:00–0:25 — Workspace & Version 1 Scope**
   Show the dark charcoal CreativeFlow AI interface, fixed collapsible sidebar, the three Version 1 image cards, and the **Version 2 · Coming Soon** video roadmap indicator.
2. **0:25–1:25 — Text-to-Image Generation**
   Select `fal-ai/flux/schnell` (or `fal-ai/flux/dev`) in the model selector, show a product photography prompt (or open a previously saved thread in `localStorage` to conserve credits), highlight live agent progress, formatted GFM Markdown output, lightbox preview, and one-click **Save** download (`creativeflow-*.png`).
3. **1:25–2:05 — Multi-Turn Follow-Up**
   Show a follow-up refinement in the same thread (e.g., warmer lighting) demonstrating `conversationId` continuation without repeating the original brief.
4. **2:05–3:05 — Reference Image Upload & Image Editing**
   Click **Transform Your Image** (or the paperclip button), attach a reference image to show the preview chip and automatic switch to `fal-ai/nano-banana/edit`, and demonstrate an edited image result with preview and download.
5. **3:05–3:45 — History, Error Recovery & Responsive Layout**
   Switch between saved conversations in the sidebar, show retryable error handling when the API is unreachable, and resize to mobile width to demonstrate the slide-out sidebar and readable Markdown tables/code blocks.
6. **3:45–4:15 — Version 2 Roadmap**
   Summarize planned Version 2 features: video generation, video editing, video model selection, audio generation, and 3D generation.

Keep `server/.env` and `FAL_KEY` out of the recording; reuse saved conversations where possible to avoid unnecessary fal credit consumption.
