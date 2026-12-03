import { z } from "zod";
import { emailField, strongPasswordField } from "./auth.schemas.js";

const totpCodeField = z
  .string({ error: "Verification code is required" })
  .trim()
  .transform((val) => val.replace(/\s+/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "Code must be a 6-digit number"));

const recoveryCodeField = z
  .string({ error: "Recovery code is required" })
  .trim()
  .transform((val) => val.toUpperCase().replace(/[^A-Z0-9]/g, ""))
  .pipe(z.string().min(6, "Recovery code is too short").max(16, "Recovery code is too long"));

export const oauthProviderParamSchema = z.object({
  params: z.object({
    provider: z.enum(["google", "github"], {
      error: "Unsupported OAuth provider",
    }),
  }),
});

export const oauthExchangeSchema = z.object({
  body: z.object({
    code: z
      .string({ error: "Exchange code is required" })
      .trim()
      .min(1, "Exchange code is required"),
  }),
});

export const requestOtpSchema = z.object({
  body: z.object({
    email: emailField,
  }),
});

export const verifyOtpSchema = z.object({
  body: z.object({
    email: emailField,
    code: totpCodeField,
  }),
});

export const requestMagicLinkSchema = z.object({
  body: z.object({
    email: emailField,
  }),
});

export const verifyMagicLinkSchema = z.object({
  body: z.object({
    token: z
      .string({ error: "Magic link token is required" })
      .trim()
      .min(1, "Magic link token is required"),
  }),
});

export const totpVerifySetupSchema = z.object({
  body: z.object({
    code: totpCodeField,
  }),
});

export const mfaVerifyLoginSchema = z.object({
  body: z
    .object({
      challengeToken: z
        .string({ error: "Challenge token is required" })
        .trim()
        .min(1, "Challenge token is required"),
      method: z.enum(["totp", "recovery_code"]).default("totp"),
      code: z.string({ error: "Verification code is required" }).trim().min(1),
      rememberDevice: z.boolean().optional().default(false),
    })
    .superRefine((data, ctx) => {
      if (data.method === "totp") {
        const parsed = totpCodeField.safeParse(data.code);
        if (!parsed.success) {
          ctx.addIssue({
            code: "custom",
            path: ["code"],
            message: parsed.error.issues[0]?.message ?? "Invalid 6-digit TOTP code",
          });
        }
      } else {
        const parsed = recoveryCodeField.safeParse(data.code);
        if (!parsed.success) {
          ctx.addIssue({
            code: "custom",
            path: ["code"],
            message: parsed.error.issues[0]?.message ?? "Invalid recovery code",
          });
        }
      }
    }),
});

export const mfaReauthSchema = z.object({
  body: z
    .object({
      password: z.string().min(1).max(128).optional(),
      code: z.string().trim().min(1).max(20).optional(),
    })
    .refine((d) => Boolean(d.password || d.code), {
      message: "Provide your current password or a valid authenticator code",
      path: ["code"],
    }),
});

export const updatePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1).max(128).optional(),
    newPassword: strongPasswordField,
  }),
});

export const deviceIdParamSchema = z.object({
  params: z.object({
    deviceId: z.string().uuid("Invalid device ID format"),
  }),
});

export const renameDeviceSchema = z.object({
  params: z.object({
    deviceId: z.string().uuid("Invalid device ID format"),
  }),
  body: z.object({
    deviceName: z
      .string({ error: "Device name is required" })
      .trim()
      .min(1, "Device name cannot be empty")
      .max(80, "Device name must be at most 80 characters"),
  }),
});

export const loginHistoryQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(15),
    status: z.enum(["success", "failed", "blocked", "mfa_required"]).optional(),
    authMethod: z
      .enum(["password", "google", "github", "otp", "magic_link", "totp", "recovery_code"])
      .optional(),
  }),
});

export type OAuthExchangeInput = z.infer<typeof oauthExchangeSchema>["body"];
export type RequestOtpInput = z.infer<typeof requestOtpSchema>["body"];
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>["body"];
export type RequestMagicLinkInput = z.infer<typeof requestMagicLinkSchema>["body"];
export type VerifyMagicLinkInput = z.infer<typeof verifyMagicLinkSchema>["body"];
export type TotpVerifySetupInput = z.infer<typeof totpVerifySetupSchema>["body"];
export type MfaVerifyLoginInput = z.infer<typeof mfaVerifyLoginSchema>["body"];
export type MfaReauthInput = z.infer<typeof mfaReauthSchema>["body"];
export type UpdatePasswordInput = z.infer<typeof updatePasswordSchema>["body"];
export type RenameDeviceInput = z.infer<typeof renameDeviceSchema>["body"];
export type LoginHistoryQuery = z.infer<typeof loginHistoryQuerySchema>["query"];
