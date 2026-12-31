import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import jwt from "jsonwebtoken";
import type { Response } from "express";
import { env } from "../config/env.js";
import type { UserDocument } from "../models/User.js";
import type { HydratedDocument } from "mongoose";
import { isSafeAvatarUrl } from "./avatarUrl.js";

const passwordHashPrefix = "lifedrop-v1$";

export async function hashPassword(password: string): Promise<string> {
  const hash = await bcrypt.hash(passwordForBcrypt(password), 12);
  return `${passwordHashPrefix}${hash}`;
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  if (passwordHash.startsWith(passwordHashPrefix)) {
    return bcrypt.compare(passwordForBcrypt(password), passwordHash.slice(passwordHashPrefix.length));
  }
  return bcrypt.compare(password, passwordHash);
}

function passwordForBcrypt(password: string): string {
  const digest = createHash("sha256").update(password, "utf8").digest("base64url");
  return `LifeDrop-v1:${digest}`;
}

export function issueToken(userId: string): string {
  return jwt.sign({}, env.JWT_SECRET, { subject: userId, expiresIn: "7d" });
}

export const sessionCookieName = "lifedrop-session";
const sessionMaxAge = 7 * 24 * 60 * 60 * 1000;

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(sessionCookieName, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
    maxAge: sessionMaxAge,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(sessionCookieName, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
  });
}

export function publicUser(user: HydratedDocument<UserDocument>) {
  const result = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    bloodGroup: user.bloodGroup,
    district: user.district,
    upazila: user.upazila,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt.toISOString(),
  };
  return isSafeAvatarUrl(user.avatarUrl) ? { ...result, avatarUrl: user.avatarUrl } : result;
}
