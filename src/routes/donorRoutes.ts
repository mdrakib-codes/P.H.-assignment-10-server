import { Router } from "express";
import { searchDonors } from "../controllers/donorController.js";
import { requireDatabase } from "../middleware/requireDatabase.js";

export const donorRoutes = Router();
donorRoutes.use(requireDatabase);
donorRoutes.get("/search", searchDonors);
