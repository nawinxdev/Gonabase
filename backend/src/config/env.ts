import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const booleanFromString = z
  .union([z.boolean(), z.string()])
  .transform((val) => {
    if (typeof val === "boolean") return val;
    return val.toLowerCase() === "true" || val === "1";
  });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  APP_URL: z.string().url().default("http://localhost:5000"),
  CLIENT_URL: z.string().url().default("http://localhost:3000"),
  ALLOWED_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://localhost:5000")
    .transform((s) =>
      s
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),

  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL is required")
    .default("postgresql://gonabase:gonabase_dev_password@localhost:5432/gonabase"),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(20),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, "JWT_ACCESS_SECRET must be at least 32 characters")
    .default("dev-only-jwt-access-secret-change-in-production-32chars"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  EMAIL_VERIFICATION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  PASSWORD_RESET_TTL_HOURS: z.coerce.number().int().min(1).max(24).default(1),

  COOKIE_SECURE: booleanFromString.default(false),
  COOKIE_DOMAIN: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),
  REFRESH_COOKIE_NAME: z.string().min(1).default("gonabase_refresh_token"),

  EMAIL_FROM: z.string().min(1).default("GoNaBase <no-reply@gonabase.local>"),
  SMTP_HOST: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: booleanFromString.default(false),
  SMTP_USER: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),
  SMTP_PASS: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  if (
    parsed.data.NODE_ENV === "production" &&
    parsed.data.JWT_ACCESS_SECRET.includes("dev-only")
  ) {
    throw new Error("JWT_ACCESS_SECRET must be explicitly set in production");
  }

  if (parsed.data.NODE_ENV === "production" && !parsed.data.SMTP_HOST) {
    throw new Error("SMTP_HOST must be configured in production to avoid logging tokens");
  }

  return parsed.data;
}

export const env: Env = loadEnv();
