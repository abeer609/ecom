import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { AppError } from "./errors.js";

export function validateBody<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const issue = result.error.issues[0];
      const path = issue?.path.length
        ? `${issue.path.map(String).join(".")}: `
        : "";
      next(
        new AppError(
          400,
          "VALIDATION_ERROR",
          `${path}${issue?.message ?? "Invalid input"}`,
        ),
      );
      return;
    }

    req.body = result.data;
    next();
  };
}

export function validateQuery<T>(schema: ZodType<T>) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      const issue = result.error.issues[0];
      const path = issue?.path.length
        ? `${issue.path.map(String).join(".")}: `
        : "";
      next(
        new AppError(
          400,
          "VALIDATION_ERROR",
          `${path}${issue?.message ?? "Invalid input"}`,
        ),
      );
      return;
    }

    res.locals.query = result.data;
    next();
  };
}
