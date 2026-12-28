import type { ErrorRequestHandler } from "express";
import multer from "multer";
import { isAPIError } from "better-auth/api";
import { ZodError } from "zod";

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: "Invalid request data.", details: error.issues });
    return;
  }
  if (error instanceof multer.MulterError) {
    res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: error.message });
    return;
  }
  if (isAPIError(error)) {
    const message =
      typeof error.body?.message === "string" ? error.body.message : "Authentication request failed.";
    res.status(error.statusCode).json({ error: message });
    return;
  }
  if (error instanceof Error && error.message === "Unsupported file type.") {
    res.status(400).json({ error: error.message });
    return;
  }
  if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
    res.status(409).json({ error: "A record with this value already exists." });
    return;
  }
  console.error(error instanceof Error ? error.message : "Unknown server error.");
  res.status(500).json({ error: "An unexpected server error occurred." });
};
