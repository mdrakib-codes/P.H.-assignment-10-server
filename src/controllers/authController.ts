import type { RequestHandler } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { getSessionCookie, splitSetCookieHeader } from "better-auth/cookies";
import { z } from "zod";
import { auth } from "../config/betterAuth.js";
import { isDatabaseConnected } from "../config/database.js";
import { clientOrigins, env } from "../config/env.js";
import { User, bloodGroups, type UserDocument } from "../models/User.js";
import { avatarUrlSchema } from "../services/avatarUrl.js";
import { clearSessionCookie, issueToken, publicUser, setSessionCookie } from "../services/authService.js";

function readSetCookies(headers: Headers): string[] {
  const value = headers.get("set-cookie");
  return value ? splitSetCookieHeader(value) : [];
}

function appendSetCookies(res: Parameters<RequestHandler>[1], cookies: string[]): void {
  if (cookies.length > 0) res.append("Set-Cookie", cookies);
}

async function revokeSignInSession(req: Parameters<RequestHandler>[0], cookies: string[]): Promise<void> {
  const cookieHeader = cookies.map((cookie) => cookie.split(";", 1)[0]).join("; ");
  if (!cookieHeader) return;
  const headers = fromNodeHeaders(req.headers);
  headers.set("cookie", cookieHeader);
  await auth.api.signOut({ headers });
}

async function revokeCurrentBetterAuthSession(
  req: Parameters<RequestHandler>[0],
  res: Parameters<RequestHandler>[1],
): Promise<void> {
  const headers = fromNodeHeaders(req.headers);
  if (!getSessionCookie(headers)) return;
  const result = await auth.api.signOut({ headers, returnHeaders: true });
  appendSetCookies(res, readSetCookies(result.headers));
}

async function getBetterAuthSession(
  req: Parameters<RequestHandler>[0],
  res: Parameters<RequestHandler>[1],
) {
  const result = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
    returnHeaders: true,
  });
  appendSetCookies(res, readSetCookies(result.headers));
  return result.response;
}

function hasCompleteDonorProfile(
  user: Pick<UserDocument, "bloodGroup" | "district" | "upazila" | "avatarUrl"> | null,
): boolean {
  return Boolean(user?.bloodGroup && user.district && user.upazila && user.avatarUrl);
}

const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.email().trim().toLowerCase(),
    password: z.string().min(8).max(72),
    bloodGroup: z.enum(bloodGroups),
    district: z.string().trim().min(2).max(100),
    upazila: z.string().trim().min(2).max(100),
    avatarUrl: avatarUrlSchema,
  })
  .strict();

const loginSchema = z
  .object({
    email: z.email().trim().toLowerCase(),
    password: z.string().min(1).max(72),
  })
  .strict();

const googleProfileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  bloodGroup: z.enum(bloodGroups),
  district: z.string().trim().min(2).max(100),
  upazila: z.string().trim().min(2).max(100),
  avatarUrl: avatarUrlSchema,
}).strict();

const profileSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    bloodGroup: z.enum(bloodGroups).optional(),
    district: z.string().trim().min(2).max(100).optional(),
    upazila: z.string().trim().min(2).max(100).optional(),
    avatarUrl: avatarUrlSchema.optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one profile field to update.");

export const startGoogleLogin: RequestHandler = async (req, res) => {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    res.status(503).json({ error: "Google sign-in is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET." });
    return;
  }
  if (!isDatabaseConnected()) {
    res.status(503).json({ error: "Database is unavailable. Configure MONGODB_URI and try again." });
    return;
  }

  const origin = req.get("origin");
  const callbackOrigin = origin && clientOrigins.includes(origin) ? origin : env.CLIENT_URL;
  const callbackURL = new URL("/auth/google/callback", callbackOrigin).toString();
  const result = await auth.api.signInSocial({
    body: {
      provider: "google",
      callbackURL,
      errorCallbackURL: callbackURL,
      requestSignUp: true,
    },
    headers: fromNodeHeaders(req.headers),
    returnHeaders: true,
  });
  appendSetCookies(res, readSetCookies(result.headers));
  res.json({ url: result.response.url });
};

export const exchangeGoogleSession: RequestHandler = async (req, res) => {
  const session = await getBetterAuthSession(req, res);
  if (!session) {
    res.status(401).json({ error: "Google sign-in session is missing or expired." });
    return;
  }

  const user = await User.findById(session.user.id);
  if (!user) {
    await revokeCurrentBetterAuthSession(req, res);
    res.status(401).json({ error: "The account for this Google session could not be found." });
    return;
  }
  if (user.status !== "active") {
    clearSessionCookie(res);
    await revokeCurrentBetterAuthSession(req, res);
    res.status(403).json({ error: "This account is blocked." });
    return;
  }
  if (!hasCompleteDonorProfile(user)) {
    res.json({
      needsProfile: true,
      profile: { name: user.name, email: user.email },
    });
    return;
  }

  setSessionCookie(res, issueToken(user._id.toString()));
  res.json({ needsProfile: false, user: publicUser(user) });
};

export const completeGoogleProfile: RequestHandler = async (req, res) => {
  const input = googleProfileSchema.parse(req.body);
  const session = await getBetterAuthSession(req, res);
  if (!session) {
    res.status(401).json({ error: "Google sign-in session is missing or expired." });
    return;
  }

  const user = await User.findById(session.user.id);
  if (!user) {
    await revokeCurrentBetterAuthSession(req, res);
    res.status(401).json({ error: "The account for this Google session could not be found." });
    return;
  }
  if (user.status !== "active") {
    clearSessionCookie(res);
    await revokeCurrentBetterAuthSession(req, res);
    res.status(403).json({ error: "This account is blocked." });
    return;
  }

  const updated = hasCompleteDonorProfile(user)
    ? user
    : await User.findByIdAndUpdate(user._id, { $set: input }, { new: true, runValidators: true });
  if (!updated) {
    res.status(404).json({ error: "Account profile could not be completed." });
    return;
  }
  if (updated.status !== "active") {
    clearSessionCookie(res);
    await revokeCurrentBetterAuthSession(req, res);
    res.status(403).json({ error: "This account is blocked." });
    return;
  }

  setSessionCookie(res, issueToken(updated._id.toString()));
  res.json({ user: publicUser(updated) });
};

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
    returnHeaders: true,
  });
  const authCookies = readSetCookies(result.headers);
  const user = await User.findById(result.response.user.id);
  if (!user) {
    await revokeSignInSession(req, authCookies);
    throw new Error("Better Auth authenticated an account that could not be loaded.");
  }
  if (user.status !== "active") {
    await revokeSignInSession(req, authCookies);
    clearSessionCookie(res);
    res.status(403).json({ error: "This account is blocked." });
    return;
  }

  appendSetCookies(res, authCookies);
  setSessionCookie(res, issueToken(user._id.toString()));
  res.json({ user: publicUser(user) });
};

export const logout: RequestHandler = async (req, res) => {
  clearSessionCookie(res);
  await revokeCurrentBetterAuthSession(req, res);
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
