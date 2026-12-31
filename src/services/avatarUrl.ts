import { z } from "zod";

export const avatarUrlSchema = z.url().refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" && url.hostname === "i.ibb.co" && !url.username && !url.password && !url.port;
}, "Avatar URLs must use the HTTPS ImgBB image host.");

export function isSafeAvatarUrl(value: unknown): value is string {
  return avatarUrlSchema.safeParse(value).success;
}
