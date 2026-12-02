import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";

const isTest = env.NODE_ENV === "test";

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 200,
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
  limit: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => isTest,
  message: {
    status: "error",
    code: "TOO_MANY_REQUESTS",
    message: "Too many authentication attempts, please try again later",
  },
});
