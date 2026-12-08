import "dotenv/config";
import express from "express";
import cors from "cors";
import { agent } from "./client.js";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "GoStudio Creative Agent API is running",
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    const { prompt } = req.body;

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid prompt.",
      });
    }

    const response = await agent.run({
      input: prompt.trim(),
    });

    res.json({
      success: true,
      response,
    });
  } catch (error) {
    console.error("Agent error:", error);

    res.status(500).json({
      success: false,
      message: "The AI agent could not complete your request.",
    });
  }
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`GoStudio API running on http://localhost:${PORT}`);
});
