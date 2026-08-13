import type { CookieOptions } from "express";

export function authCookieOptions(): CookieOptions {
  const clientUrl = process.env.CLIENT_URL || "";
  const crossSite = clientUrl.startsWith("https://");

  return {
    httpOnly: true,
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    sameSite: crossSite ? "none" : "lax",
    secure: crossSite,
  };
}
