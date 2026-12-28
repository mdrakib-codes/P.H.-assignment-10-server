import type { RequestHandler } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { z } from "zod";
import { auth } from "../config/betterAuth.js";
import { User, bloodGroups } from "../models/User.js";
import { clearSessionCookie, issueToken, publicUser, setSessionCookie } from "../services/authService.js";

const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.email().trim().toLowerCase(),
    password: z.string().min(8).max(72),
    bloodGroup: z.enum(bloodGroups),
    district: z.string().trim().min(2).max(100),
    upazila: z.string().trim().min(2).max(100),
    avatarUrl: z.url().startsWith("https://").optional(),
  })
  .strict();

const loginSchema = z
  .object({
    email: z.email().trim().toLowerCase(),
    password: z.string().min(1).max(72),
  })
  .strict();

const profileSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    bloodGroup: z.enum(bloodGroups).optional(),
    district: z.string().trim().min(2).max(100).optional(),
    upazila: z.string().trim().min(2).max(100).optional(),
    avatarUrl: z.url().startsWith("https://").optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one profile field to update.");

export const register: RequestHandler = async (req, res) => {
  const input = registerSchema.parse(req.body);
  if (await User.exists({ email: input.email })) {
    res.status(409).json({ error: "An account with this email already exists." });
    return;
  }

  const result = await auth.api.signUpEmail({
    body: {
      ...input,
      ...(input.avatarUrl ? { image: input.avatarUrl } : {}),
    },
    headers: fromNodeHeaders(req.headers),
  });
  const user = await User.findById(result.user.id);
  if (!user) throw new Error("Better Auth created an account that could not be loaded.");

  setSessionCookie(res, issueToken(user._id.toString()));
  res.status(201).json({ user: publicUser(user) });
};

export const login: RequestHandler = async (req, res) => {
  const input = loginSchema.parse(req.body);
  const result = await auth.api.signInEmail({
    body: input,
    headers: fromNodeHeaders(req.headers),
  });
  const user = await User.findById(result.user.id);
  if (!user) throw new Error("Better Auth authenticated an account that could not be loaded.");
  if (user.status !== "active") {
    res.status(403).json({ error: "This account is blocked." });
    return;
  }

  setSessionCookie(res, issueToken(user._id.toString()));
  res.json({ user: publicUser(user) });
};

export const logout: RequestHandler = (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
};

export const currentUser: RequestHandler = (req, res) => {
  if (!req.user) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  res.json({ user: publicUser(req.user) });
};

export const updateProfile: RequestHandler = async (req, res) => {
  const input = profileSchema.parse(req.body);
  const user = await User.findByIdAndUpdate(req.userId, { $set: input }, { new: true, runValidators: true });
  if (!user) {
    res.status(404).json({ error: "Account not found." });
    return;
  }
  res.json({ user: publicUser(user) });
};
