import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { replyToMessage } from "../controllers/chatbotController.js";

const chatbotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many messages. Please try again in a few minutes." },
});

export const chatbotRoutes = Router();
chatbotRoutes.post("/", chatbotLimiter, replyToMessage);
