import { Request, Response, NextFunction, RequestHandler } from "express";
import { ZodError, ZodObject, ZodRawShape } from "zod";
import { ValidationError } from "../utils/errors.js";

export function validate(schema: ZodObject<ZodRawShape>): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = (await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      })) as {
        body?: unknown;
        query?: Request["query"];
        params?: Request["params"];
      };

      if (parsed.body !== undefined) {
        req.body = parsed.body;
      }
      if (parsed.params !== undefined) {
        req.params = parsed.params;
      }
      if (parsed.query !== undefined) {
        req.query = parsed.query;
      }

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const errors = error.issues.map((issue) => ({
          field:
            issue.path
              .filter((p) => p !== "body" && p !== "query" && p !== "params")
              .join(".") || issue.path.join("."),
          message: issue.message,
        }));
        next(new ValidationError("Validation failed", errors));
        return;
      }
      next(error);
    }
  };
}
