import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { User } from "../models/User";
import { AppError } from "./errors";

export interface AuthUser {
  id: string;
  role: string;
  email: string;
  name: string;
}

function normalizeBaseUrl(url: string) {
  return url.replace(/\/+$/, "");
}

export function isBanned(
  user: { banned?: boolean | null; banExpires?: Date | null },
  now: Date = new Date(),
) {
  if (!user.banned) return false;
  if (user.banExpires && user.banExpires.getTime() <= now.getTime()) {
    return false;
  }
  return true;
}

export function createRequireAuth(webUrl: string) {
  const baseUrl = normalizeBaseUrl(webUrl);
  const jwks = createRemoteJWKSet(new URL(`${baseUrl}/api/auth/jwks`));

  return async function requireAuth(
    req: Request,
    _res: Response,
    next: NextFunction,
  ) {
    try {
      const header = req.headers.authorization;
      if (!header?.startsWith("Bearer ")) {
        throw new AppError(401, "UNAUTHORIZED", "Missing bearer token");
      }

      const token = header.slice("Bearer ".length).trim();
      if (!token) {
        throw new AppError(401, "UNAUTHORIZED", "Missing bearer token");
      }

      let subject: string | undefined;
      try {
        const { payload } = await jwtVerify(token, jwks, {
          issuer: baseUrl,
          audience: baseUrl,
        });
        subject = payload.sub;
      } catch {
        throw new AppError(401, "UNAUTHORIZED", "Invalid or expired token");
      }

      if (!subject) {
        throw new AppError(401, "UNAUTHORIZED", "Invalid token subject");
      }

      const user = await User.findById(subject).lean();
      if (!user) {
        throw new AppError(401, "UNAUTHORIZED", "User not found");
      }

      if (isBanned(user)) {
        throw new AppError(403, "FORBIDDEN", "User is banned");
      }

      req.user = {
        id: user._id.toString(),
        role: user.role,
        email: user.email,
        name: user.name,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireRole(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          "FORBIDDEN",
          "You do not have permission to access this resource",
        ),
      );
      return;
    }

    next();
  };
}
