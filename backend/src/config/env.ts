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
  ADMIN_EMAILS: z
    .string()
    .default("")
    .transform((s) =>
      s
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),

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
  OTP_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(10),
  MAGIC_LINK_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
  MFA_CHALLENGE_TTL_MINUTES: z.coerce.number().int().min(1).max(30).default(5),
  TRUSTED_DEVICE_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  ORG_INVITATION_TTL_HOURS: z.coerce.number().int().min(1).max(336).default(72),

  MFA_ENCRYPTION_KEY: z
    .string()
    .min(32, "MFA_ENCRYPTION_KEY must be at least 32 characters")
    .default("dev-only-mfa-encryption-key-change-in-production-32"),

  GOOGLE_CLIENT_ID: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),
  GOOGLE_CLIENT_SECRET: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),
  GOOGLE_REDIRECT_URI: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),

  GITHUB_CLIENT_ID: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),
  GITHUB_CLIENT_SECRET: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),
  GITHUB_REDIRECT_URI: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),

  COOKIE_SECURE: booleanFromString.default(false),
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).optional(),
  COOKIE_DOMAIN: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),
  REFRESH_COOKIE_NAME: z.string().min(1).default("gonabase_refresh_token"),
  TRUSTED_DEVICE_COOKIE_NAME: z.string().min(1).default("gonabase_trusted_device"),

  EMAIL_FROM: z.string().min(1).default("GoNaBase <no-reply@gonabase.local>"),
  BREVO_API_KEY: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),
  RESEND_API_KEY: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),
  SMTP_HOST: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: booleanFromString.default(false),
  SMTP_USER: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),
  SMTP_PASS: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined)),

  CLOUDINARY_CLOUD_NAME: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
  CLOUDINARY_API_KEY: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
  CLOUDINARY_API_SECRET: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
  CLOUDINARY_FOLDER: z.string().min(1).default("gonabase/avatars"),
});

export type Env = Omit<z.infer<typeof envSchema>, "COOKIE_SAME_SITE"> & {
  COOKIE_SAME_SITE: "lax" | "strict" | "none";
};

function resolveCookieSameSite(
  configured: "lax" | "strict" | "none" | undefined,
  nodeEnv: string,
  appUrl: string,
  clientUrl: string,
): "lax" | "strict" | "none" {
  if (configured) return configured;
  if (nodeEnv === "production") {
    try {
      if (new URL(appUrl).origin !== new URL(clientUrl).origin) {
        return "none";
      }
    } catch {
      // Fallback to lax if URLs cannot be compared
    }
  }
  return "lax";
}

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

  if (
    parsed.data.NODE_ENV === "production" &&
    parsed.data.MFA_ENCRYPTION_KEY.includes("dev-only")
  ) {
    throw new Error("MFA_ENCRYPTION_KEY must be explicitly set in production");
  }

  if (
    parsed.data.NODE_ENV === "production" &&
    !parsed.data.BREVO_API_KEY &&
    !parsed.data.RESEND_API_KEY &&
    !parsed.data.SMTP_HOST
  ) {
    throw new Error(
      "An email provider (BREVO_API_KEY, RESEND_API_KEY, or SMTP_HOST) must be configured in production",
    );
  }

  return {
    ...parsed.data,
    COOKIE_SAME_SITE: resolveCookieSameSite(
      parsed.data.COOKIE_SAME_SITE,
      parsed.data.NODE_ENV,
      parsed.data.APP_URL,
      parsed.data.CLIENT_URL,
    ),
    GOOGLE_REDIRECT_URI:
      parsed.data.GOOGLE_REDIRECT_URI ??
      `${parsed.data.APP_URL}/api/v1/auth/oauth/google/callback`,
    GITHUB_REDIRECT_URI:
      parsed.data.GITHUB_REDIRECT_URI ??
      `${parsed.data.APP_URL}/api/v1/auth/oauth/github/callback`,
  };
}

export const env: Env = loadEnv();
