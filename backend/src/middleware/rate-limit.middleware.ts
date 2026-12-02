import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";

const isTest = env.NODE_ENV === "test";
const isDev = env.NODE_ENV === "development";

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: isDev ? 1000 : 200,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => isTest,
  message: {
    status: "error",
    code: "TOO_MANY_REQUESTS",
    message: "Too many requests from this IP, please try again later",
  },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: isDev ? 100 : 20,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${req.ip ?? "unknown"}:${req.baseUrl}${req.path}`,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => isTest,
  message: {
    status: "error",
    code: "TOO_MANY_REQUESTS",
    message: "Too many failed attempts. Please wait a few minutes and try again.",
  },
});

export const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: isDev ? 300 : 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => isTest,
  message: {
    status: "error",
    code: "TOO_MANY_REQUESTS",
    message: "Too many token refresh requests, please try again later",
  },
});
