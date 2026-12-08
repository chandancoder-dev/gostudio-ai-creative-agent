import { createFalClient } from "@fal-ai/client";

if (!process.env.FAL_KEY) {
  throw new Error(
    "FAL_KEY is required. Add it to server/.env before starting the API.",
  );
}

export const falClient = createFalClient({
  credentials: process.env.FAL_KEY,
});

export const agent = falClient.agent;
