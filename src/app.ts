import cors from "cors";
import express, { type RequestHandler } from "express";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./config/betterAuth.js";
import { clientOrigins } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { requireDatabase } from "./middleware/requireDatabase.js";
import { adminRoutes } from "./routes/adminRoutes.js";
import { authRoutes } from "./routes/authRoutes.js";
import { chatbotRoutes } from "./routes/chatbotRoutes.js";
import { donorRoutes } from "./routes/donorRoutes.js";
import { fundingRoutes } from "./routes/fundingRoutes.js";
import { requestRoutes } from "./routes/requestRoutes.js";
import { uploadRoutes } from "./routes/uploadRoutes.js";
import { handleStripeWebhook } from "./controllers/fundingController.js";

export const app = express();

const csrfGuard: RequestHandler = (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    next();
    return;
  }
  const origin = req.get("origin");
  if (origin && !clientOrigins.includes(origin)) {
    res.status(403).json({ error: "This request origin is not allowed." });
    return;
  }
  next();
};

app.use(helmet());
app.use(cors({
  origin: (origin, callback) => callback(null, !origin || clientOrigins.includes(origin)),
  credentials: true,
}));
app.use("/api", csrfGuard);

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.post("/api/funding/webhook", requireDatabase, express.raw({ type: "application/json" }), handleStripeWebhook);
app.all("/api/better-auth/*splat", requireDatabase, toNodeHandler(auth));
app.use(express.json({ limit: "1mb" }));
app.use("/api/auth", authRoutes);
app.use("/api/requests", requestRoutes);
app.use("/api/donors", donorRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/funding", fundingRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/chatbot", chatbotRoutes);
app.use((_req, res) => res.status(404).json({ error: "Route not found." }));
app.use(errorHandler);
