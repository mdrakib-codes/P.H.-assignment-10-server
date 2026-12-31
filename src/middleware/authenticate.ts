import type { RequestHandler } from "express";
import type {} from "../types/express.js";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { clearSessionCookie, sessionCookieName } from "../services/authService.js";

interface TokenPayload extends jwt.JwtPayload {
  sub: string;
}

function getToken(req: Parameters<RequestHandler>[0]): string | undefined {
  const authorization = req.header("authorization");
  if (authorization?.startsWith("Bearer ")) return authorization.slice(7);

  const cookies = req.headers.cookie?.split(";") ?? [];
  for (const cookie of cookies) {
    const separator = cookie.indexOf("=");
    if (separator < 0 || cookie.slice(0, separator).trim() !== sessionCookieName) continue;
    return cookie.slice(separator + 1).trim();
  }
  return undefined;
}

function clearStaleSessionCookie(req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1]): void {
  const cookies = req.headers.cookie?.split(";") ?? [];
  if (cookies.some((cookie) => cookie.slice(0, cookie.indexOf("=")).trim() === sessionCookieName)) {
    clearSessionCookie(res);
  }
}

async function attachUser(req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1], optional: boolean) {
  const token = getToken(req);
  if (!token) {
    if (optional) return true;
    res.status(401).json({ error: "Authentication required." });
    return false;
  }

  let payload: TokenPayload;
  try {
    const verified = jwt.verify(token, env.JWT_SECRET);
    if (typeof verified === "string" || typeof verified.sub !== "string" || !Types.ObjectId.isValid(verified.sub)) {
      if (optional) {
        clearStaleSessionCookie(req, res);
        return true;
      }
      res.status(401).json({ error: "Invalid authentication token." });
      return false;
    }
    payload = verified as TokenPayload;
  } catch {
    if (optional) {
      clearStaleSessionCookie(req, res);
      return true;
    }
    res.status(401).json({ error: "Invalid or expired authentication token." });
    return false;
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    if (optional) {
      clearStaleSessionCookie(req, res);
      return true;
    }
    res.status(401).json({ error: "The account for this session no longer exists." });
    return false;
  }
  if (user.status !== "active") {
    if (optional) {
      clearStaleSessionCookie(req, res);
      return true;
    }
    res.status(403).json({ error: "This account is blocked." });
    return false;
  }
  req.userId = user._id;
  req.user = user;
  return true;
}

export const authenticate: RequestHandler = async (req, res, next) => {
  if (await attachUser(req, res, false)) next();
};

export const optionalAuthenticate: RequestHandler = async (req, res, next) => {
  if (await attachUser(req, res, true)) next();
};
