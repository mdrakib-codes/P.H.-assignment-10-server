import type { RequestHandler } from "express";
import axios from "axios";
import { z } from "zod";
import { env } from "../config/env.js";

interface ImgBBResponse {
  success: boolean;
  data?: { url?: string };
  error?: { message?: string };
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

  const body = new URLSearchParams({ image: req.file.buffer.toString("base64") });
  const response = await axios.post<ImgBBResponse>("https://api.imgbb.com/1/upload", body, {
    params: { key: env.IMGBB_API_KEY },
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    timeout: 30000,
  });
  const url = z.url().startsWith("https://").safeParse(response.data.data?.url);
  if (!response.data.success || !url.success) {
    res.status(502).json({ error: "The image hosting service did not return a valid image URL." });
    return;
  }
  res.status(201).json({ url: url.data });
};
