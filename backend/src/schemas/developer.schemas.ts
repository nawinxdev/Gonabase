import { z } from "zod";
import { emailField, strongPasswordField } from "./auth.schemas.js";
import { ALL_API_KEY_SCOPES } from "../types/auth.types.js";

const appSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug must be at least 2 characters")
  .max(64, "Slug must be at most 64 characters")
  .regex(/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and hyphens")
  .refine(
    (val) => !val.startsWith("-") && !val.endsWith("-") && !val.includes("--"),
    "Slug cannot start/end with a hyphen or contain consecutive hyphens",
  );

const environmentSchema = z.enum(["development", "staging", "production"]);
const apiKeyTypeSchema = z.enum(["publishable", "secret"]);
const scopeEnumSchema = z.enum(ALL_API_KEY_SCOPES);

function isValidOrigin(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    if (parsed.pathname !== "/" || parsed.search || parsed.hash) return false;
    return true;
  } catch {
    return false;
  }
}

function isValidRedirectUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol === "javascript:" || protocol === "data:" || protocol === "vbscript:") {
      return false;
    }
    return protocol === "http:" || protocol === "https:" || /^[a-z][a-z0-9+.-]*:$/.test(protocol);
  } catch {
    return false;
  }
}

export const appIdParamSchema = z.object({
  params: z.object({
    appId: z.string().uuid("Invalid application ID"),
  }),
});

export const appKeyIdParamSchema = z.object({
  params: z.object({
    appId: z.string().uuid("Invalid application ID"),
    keyId: z.string().uuid("Invalid API key ID"),
  }),
});

export const developerRegisterSchema = z.object({
  body: z.object({
    email: emailField,
    password: strongPasswordField,
    name: z.string().trim().min(1, "Name is required").max(100),
    companyName: z.string().trim().max(120).optional(),
  }),
});

export const developerEnrollSchema = z.object({
  body: z.object({
    companyName: z.string().trim().max(120).optional(),
  }),
});

export const createApplicationSchema = z.object({
  body: z.object({
    name: z
      .string()
      .trim()
      .min(2, "Application name must be at least 2 characters")
      .max(100, "Application name must be at most 100 characters"),
    slug: appSlugSchema.optional(),
    environment: environmentSchema.default("development"),
    organizationId: z.string().uuid("Invalid organization ID").nullable().optional(),
    description: z.string().trim().max(500).nullable().optional(),
  }),
});

export const updateApplicationSettingsSchema = z.object({
  params: z.object({
    appId: z.string().uuid("Invalid application ID"),
  }),
  body: z.object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    environment: environmentSchema.optional(),
    settings: z
      .object({
        allowPasswordLogin: z.boolean().optional(),
        allowOAuth: z.boolean().optional(),
        allowPasswordless: z.boolean().optional(),
        requireEmailVerification: z.boolean().optional(),
        requireMfa: z.boolean().optional(),
        accessTokenTtlSeconds: z.coerce.number().int().min(60).max(86400).optional(),
        refreshTokenTtlDays: z.coerce.number().int().min(1).max(90).optional(),
        webhookUrl: z
          .string()
          .trim()
          .url("Webhook URL must be valid")
          .refine(
            (u) => u.startsWith("https://") || u.startsWith("http://"),
            "Webhook URL must use http or https",
          )
          .nullable()
          .optional(),
      })
      .optional(),
  }),
});

export const updateAllowedDomainsSchema = z.object({
  params: z.object({
    appId: z.string().uuid("Invalid application ID"),
  }),
  body: z.object({
    allowedDomains: z
      .array(
        z
          .string()
          .trim()
          .max(255)
          .refine(isValidOrigin, "Each domain must be a valid origin (e.g. https://app.example.com)"),
      )
      .max(50),
  }),
});

export const updateRedirectUrlsSchema = z.object({
  params: z.object({
    appId: z.string().uuid("Invalid application ID"),
  }),
  body: z.object({
    redirectUrls: z
      .array(
        z
          .string()
          .trim()
          .max(500)
          .refine(isValidRedirectUrl, "Invalid redirect URL"),
      )
      .max(50),
  }),
});

export const createApiKeySchema = z.object({
  params: z.object({
    appId: z.string().uuid("Invalid application ID"),
  }),
  body: z.object({
    name: z.string().trim().min(2, "Key name is required").max(80),
    keyType: apiKeyTypeSchema,
    scopes: z.array(scopeEnumSchema).max(ALL_API_KEY_SCOPES.length).default(["auth:read"]),
    expiresInDays: z.coerce.number().int().min(1).max(365).nullable().optional(),
  }),
});

export const analyticsQuerySchema = z.object({
  params: z.object({
    appId: z.string().uuid("Invalid application ID"),
  }),
  query: z.object({
    range: z.enum(["24h", "7d", "30d"]).default("7d"),
  }),
});

export const authEventsQuerySchema = z.object({
  params: z.object({
    appId: z.string().uuid("Invalid application ID"),
  }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    eventType: z.string().trim().max(64).optional(),
    status: z.enum(["success", "failed", "blocked"]).optional(),
    search: z.string().trim().max(120).optional(),
  }),
});
