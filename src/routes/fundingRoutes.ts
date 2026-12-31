import { Router } from "express";
import { createCheckoutSession, listFunding } from "../controllers/fundingController.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireDatabase } from "../middleware/requireDatabase.js";

export const fundingRoutes = Router();
fundingRoutes.use(requireDatabase);
fundingRoutes.get("/", authenticate, listFunding);
fundingRoutes.post("/checkout", authenticate, createCheckoutSession);
