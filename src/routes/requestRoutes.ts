import { Router } from "express";
import {
  createRequest,
  deleteRequest,
  getRequest,
  listMyRequests,
  listRequests,
  updateRequest,
  updateRequestStatus,
} from "../controllers/requestController.js";
import { authenticate, optionalAuthenticate } from "../middleware/authenticate.js";
import { requireDatabase } from "../middleware/requireDatabase.js";
import { requireRole } from "../middleware/requireRole.js";

export const requestRoutes = Router();
requestRoutes.use(requireDatabase);
requestRoutes.get("/", optionalAuthenticate, listRequests);
requestRoutes.get("/mine", authenticate, listMyRequests);
requestRoutes.post("/", authenticate, requireRole("donor"), createRequest);
requestRoutes.get("/:id", authenticate, getRequest);
requestRoutes.patch("/:id", authenticate, requireRole("donor", "admin"), updateRequest);
requestRoutes.delete("/:id", authenticate, requireRole("donor", "admin"), deleteRequest);
requestRoutes.patch("/:id/status", authenticate, updateRequestStatus);
