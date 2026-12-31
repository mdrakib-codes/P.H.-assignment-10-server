import type { RequestHandler } from "express";
import axios from "axios";
import { env } from "../config/env.js";
import { avatarUrlSchema } from "../services/avatarUrl.js";

interface ImgBBResponse {
  success: boolean;
  data?: { url?: string };
  error?: { message?: string };
}

function hasValidImageSignature(file: Express.Multer.File): boolean {
  const { buffer, mimetype } = file;
  if (mimetype === "image/jpeg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimetype === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimetype === "image/webp") return buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  return false;
}

export const uploadAvatar: RequestHandler = async (req, res) => {
  if (!env.IMGBB_API_KEY) {
    res.status(503).json({ error: "Avatar uploads are not configured yet." });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: "Select an image to upload." });
    return;
  }
  if (!hasValidImageSignature(req.file)) {
    res.status(400).json({ error: "The uploaded file does not match a supported image format." });
    return;
  }

  const body = new URLSearchParams({ image: req.file.buffer.toString("base64") });
  let response;
  try {
    response = await axios.post<ImgBBResponse>("https://api.imgbb.com/1/upload", body, {
      params: { key: env.IMGBB_API_KEY },
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      timeout: 30000,
    });
  } catch (error) {
    if (!axios.isAxiosError(error)) throw error;
    res.status(502).json({ error: "The image hosting service could not complete the upload." });
    return;
  }
  const url = avatarUrlSchema.safeParse(response.data.data?.url);
  if (!response.data.success || !url.success) {
    res.status(502).json({ error: "The image hosting service did not return a valid image URL." });
    return;
  }
  res.status(201).json({ url: url.data });
};
