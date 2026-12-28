import type { RequestHandler } from "express";
import { isDatabaseConnected } from "../config/database.js";

export const requireDatabase: RequestHandler = (_req, res, next) => {
  if (!isDatabaseConnected()) {
    res.status(503).json({ error: "Database is unavailable. Configure MONGODB_URI and try again." });
    return;
  }
  next();
};
