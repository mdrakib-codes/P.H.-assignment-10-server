import { Router } from "express";
import { currentUser, login, logout, register, updateProfile } from "../controllers/authController.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireDatabase } from "../middleware/requireDatabase.js";

export const authRoutes = Router();
authRoutes.post("/logout", logout);
authRoutes.use(requireDatabase);
authRoutes.post("/register", register);
authRoutes.post("/login", login);
authRoutes.get("/me", authenticate, currentUser);
authRoutes.patch("/me", authenticate, updateProfile);
