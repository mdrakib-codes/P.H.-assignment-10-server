import "dotenv/config";
import { randomBytes } from "node:crypto";
import { z } from "zod";

const optionalValue = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().optional(),
);

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    CLIENT_URL: z.url().transform((value) => new URL(value).origin).default("http://localhost:3000"),
    CLIENT_ORIGINS: z.string().default("").transform((value) =>
      value.trim()
        ? value.split(",").map((origin) => new URL(z.url().parse(origin.trim())).origin)
        : [],
    ),
    MONGODB_URI: optionalValue,
    JWT_SECRET: z.string().min(32).default(randomBytes(32).toString("hex")),
    BETTER_AUTH_SECRET: z.string().min(32).default(randomBytes(32).toString("hex")),
    BETTER_AUTH_URL: z.string().url().default("http://localhost:4000/api/better-auth"),
    GOOGLE_CLIENT_ID: optionalValue,
    GOOGLE_CLIENT_SECRET: optionalValue,
    STRIPE_SECRET_KEY: optionalValue,
    STRIPE_WEBHOOK_SECRET: optionalValue,
    STRIPE_CURRENCY: z.string().length(3)
      .refine((currency) => currency.toLowerCase() === "usd", "Only USD funding is supported by the client.")
      .default("usd"),
    IMGBB_API_KEY: optionalValue,
    AI_API_KEY: optionalValue,
    AI_API_URL: z.string().url().default("https://api.openai.com/v1/chat/completions"),
    AI_MODEL: z.string().trim().min(1).default("gpt-4o-mini"),
  })
  .superRefine((values, context) => {
    if (Boolean(values.GOOGLE_CLIENT_ID) !== Boolean(values.GOOGLE_CLIENT_SECRET)) {
      context.addIssue({
        code: "custom",
        path: ["GOOGLE_CLIENT_SECRET"],
        message: "Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Google sign-in.",
      });
    }
    if (values.NODE_ENV === "production") {
      if (!process.env.JWT_SECRET) {
        context.addIssue({ code: "custom", path: ["JWT_SECRET"], message: "JWT_SECRET is required in production." });
      }
      if (!process.env.BETTER_AUTH_SECRET) {
        context.addIssue({
          code: "custom",
          path: ["BETTER_AUTH_SECRET"],
          message: "BETTER_AUTH_SECRET is required in production.",
        });
      }
      if (!process.env.MONGODB_URI?.trim()) {
        context.addIssue({ code: "custom", path: ["MONGODB_URI"], message: "MONGODB_URI is required in production." });
      }
      if (!process.env.CLIENT_URL?.trim()) {
        context.addIssue({ code: "custom", path: ["CLIENT_URL"], message: "CLIENT_URL is required in production." });
      } else if (new URL(values.CLIENT_URL).protocol !== "https:") {
        context.addIssue({ code: "custom", path: ["CLIENT_URL"], message: "CLIENT_URL must use HTTPS in production." });
      }
      if (!process.env.BETTER_AUTH_URL?.trim()) {
        context.addIssue({ code: "custom", path: ["BETTER_AUTH_URL"], message: "BETTER_AUTH_URL is required in production." });
      } else if (new URL(values.BETTER_AUTH_URL).protocol !== "https:") {
        context.addIssue({
          code: "custom",
          path: ["BETTER_AUTH_URL"],
          message: "BETTER_AUTH_URL must use HTTPS in production.",
        });
      }
      if (values.CLIENT_ORIGINS.some((origin) => new URL(origin).protocol !== "https:")) {
        context.addIssue({
          code: "custom",
          path: ["CLIENT_ORIGINS"],
          message: "CLIENT_ORIGINS must use HTTPS in production.",
        });
      }
    }
  });

export const env = environmentSchema.parse(process.env);
export const clientOrigins = [...new Set([env.CLIENT_URL, ...env.CLIENT_ORIGINS])];

if (!process.env.JWT_SECRET || !process.env.BETTER_AUTH_SECRET) {
  console.warn("JWT_SECRET and BETTER_AUTH_SECRET should be set in .env for persistent sessions.");
}
