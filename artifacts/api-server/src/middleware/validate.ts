/**
 * Request validation middleware using Zod schemas
 */
import type { RequestHandler, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { createAppError } from "./error-handler";

type SchemaTarget = "body" | "query" | "params";

export function validate<T extends z.ZodTypeAny>(
  schema: T,
  target: SchemaTarget = "body",
): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      const messages = (result.error.issues as { path: (string | number)[]; message: string }[])
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join(", ");
      return next(
        createAppError(`Validation failed: ${messages}`, 400, "VALIDATION_ERROR"),
      );
    }
    // Store validated data on a well-known property
    (req as Request & Record<string, unknown>)[`validated_${target}`] = result.data;
    next();
  };
}

/** Helper to read validated data off the request */
export function getValidated<T>(req: Request, target: SchemaTarget): T {
  return (req as Request & Record<string, unknown>)[`validated_${target}`] as T;
}
