import { Router } from "express";
import multer from "multer";
import { uploadAvatar } from "../controllers/uploadController.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireDatabase } from "../middleware/requireDatabase.js";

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
uploadRoutes.post("/avatar", requireDatabase, authenticate, upload.single("file"), uploadAvatar);
