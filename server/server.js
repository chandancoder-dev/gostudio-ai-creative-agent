import "dotenv/config";
import express from "express";
import cors from "cors";
import chatRoutes from "./routes/chatRoutes.js";

const app = express();
app.disable("x-powered-by");
app.use(cors({ origin: process.env.CLIENT_ORIGIN?.split(",") ?? true }));
app.use("/api/upload", express.json({ limit: "12mb" }));
app.use(express.json({ limit: "1mb" }));
app.get("/api/health", (_req, res) =>
  res.json({ success: true, service: "CreativeFlow AI" }),
);
app.use("/api", chatRoutes);
app.use((error, _req, res, _next) => {
  console.error("API error:", error);
  if (res.headersSent) return;
  res.status(500).json({ error: "Something went wrong. Please try again." });
});
const port = Number(process.env.PORT) || 5000;
app.listen(port, () =>
  console.log(`CreativeFlow API listening on http://localhost:${port}`),
);
