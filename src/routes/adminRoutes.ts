import { Router } from "express";
import { getAdminStats, getUsers, updateUser } from "../controllers/adminController.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireDatabase } from "../middleware/requireDatabase.js";
import { requireRole } from "../middleware/requireRole.js";

export const adminRoutes = Router();
adminRoutes.use(requireDatabase, authenticate, requireRole("admin"));
adminRoutes.get("/stats", getAdminStats);
adminRoutes.get("/users", getUsers);
adminRoutes.patch("/users/:id", updateUser);
