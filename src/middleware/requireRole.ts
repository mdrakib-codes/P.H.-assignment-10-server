import type { RequestHandler } from "express";
import type {} from "../types/express.js";
import type { UserRole } from "../models/User.js";

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: "You do not have permission to perform this action." });
      return;
    }
    next();
  };
}
