import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { betterAuthMongoClient } from "./database.js";
import { clientOrigins, env } from "./env.js";
import { hashPassword, verifyPassword } from "../services/authService.js";

export const auth = betterAuth({
  database: betterAuthMongoClient
    ? mongodbAdapter(betterAuthMongoClient.db(), { client: betterAuthMongoClient, transaction: false })
    : undefined,
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  emailAndPassword: {
    enabled: true,
    autoSignIn: false,
    password: {
      hash: hashPassword,
      verify: ({ hash, password }) => verifyPassword(password, hash),
    },
  },
  socialProviders: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
        },
      }
    : {},
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "donor", input: false },
      status: { type: "string", defaultValue: "active", input: false },
      bloodGroup: { type: "string", required: false, input: true },
      district: { type: "string", required: false, input: true },
      upazila: { type: "string", required: false, input: true },
      avatarUrl: { type: "string", required: false, input: true },
    },
  },
  advanced: {
    useSecureCookies: env.NODE_ENV === "production",
    defaultCookieAttributes: {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: env.NODE_ENV === "production" ? "none" : "lax",
      path: "/",
    },
  },
  trustedOrigins: clientOrigins,
});
