import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
  completeGoogleProfile,
  currentUser,
  exchangeGoogleSession,
  login,
  logout,
  register,
  startGoogleLogin,
  updateProfile,
} from "../controllers/authController.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireDatabase } from "../middleware/requireDatabase.js";

export const authRoutes = Router();
const authAttemptLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many authentication attempts. Please try again later." },
});
authRoutes.post("/logout", logout);
authRoutes.post("/google/start", authAttemptLimiter, startGoogleLogin);
authRoutes.post("/register", authAttemptLimiter, requireDatabase, register);
authRoutes.post("/login", authAttemptLimiter, requireDatabase, login);
authRoutes.use(requireDatabase);
authRoutes.post("/google/exchange", exchangeGoogleSession);
authRoutes.post("/google/complete", completeGoogleProfile);
authRoutes.get("/me", authenticate, currentUser);
authRoutes.patch("/me", authenticate, updateProfile);
