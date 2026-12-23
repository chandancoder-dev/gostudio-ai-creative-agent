import "./env.js";
import express from "express";
import cors from "cors";
import authRoutes from "./routes/authRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import { requireAuth, validateOrigin } from "./services/authService.js";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

const isProd = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean)
  : isProd
    ? []
    : ["http://localhost:5173", "http://127.0.0.1:5173"];

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  }),
);
app.use("/api/upload", express.json({ limit: "12mb" }));
app.use(express.json({ limit: "1mb" }));
app.get("/api/health", (_req, res) =>
  res.json({ success: true, service: "CreativeFlow AI" }),
);
app.use("/api", validateOrigin(allowedOrigins));
app.use("/api/auth", authRoutes);
app.use("/api", requireAuth, chatRoutes);
app.use((error, _req, res, _next) => {
  console.error("API error:", error);
  if (res.headersSent) return;
  res.status(500).json({ error: "Something went wrong. Please try again." });
});

if (!process.env.VERCEL && !process.env.DISABLE_AUTO_LISTEN) {
  const port = Number(process.env.PORT) || 5000;
  app.listen(port, () =>
    console.log(`CreativeFlow API listening on http://localhost:${port}`),
  );
}

export default app;
