import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import { uploadAvatar } from "../controllers/uploadController.js";

const avatarUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { error: "Too many avatar uploads. Please try again later." },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
      callback(new Error("Unsupported file type."));
      return;
    }
    callback(null, true);
  },
});

export const uploadRoutes = Router();
uploadRoutes.post("/avatar", avatarUploadLimiter, upload.single("file"), uploadAvatar);
