# CreativeFlow AI — product decisions

CreativeFlow AI treats image and video generation as a conversation. A creator can start with an unfinished idea, watch the agent work, see results in context, and ask for a revision without rebuilding the brief. The product uses a compact history rail, one focused prompt area, and media cards that sit naturally in the conversation.

For Version 1, I prioritized the complete image generation path and its foundations: server side fal credentials, the official Agent SDK, streamed response snapshots, conversation continuation, artifact previews, and failure recovery. The same agent path can handle video requests, so the client selects a preview based on the returned media type. Recent chats stay in browser memory so a database does not distract from validating the core flow.

That choice means chats are session only and artifact availability follows fal retention. Reference uploads, model controls, authentication, saved skills, OpenUI forms, audio, and 3D are follow up work. The product stays centered on the primary task: describe a creative result and get a real generated asset back.

The implementation reinforced that Agent output is a changing snapshot, not a stream of text fragments. Replacing displayed snapshots avoids duplicate content while retaining progress, waiting for input, response IDs, and final artifacts. Keeping SDK access in Express gives the browser a narrow API and protects the key.
