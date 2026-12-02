import { Response } from "express";
import { FieldError } from "./errors.js";

export class ApiResponse {
  static success<T>(
    res: Response,
    data: T,
    message?: string,
    statusCode = 200,
  ): Response {
    return res.status(statusCode).json({
      status: "success",
      ...(message ? { message } : {}),
      data,
    });
  }

  static error(
    res: Response,
    message: string,
    statusCode = 500,
    code = "INTERNAL_ERROR",
    errors?: FieldError[],
  ): Response {
    return res.status(statusCode).json({
      status: "error",
      code,
      message,
      ...(errors && errors.length > 0 ? { errors } : {}),
    });
  }
}
