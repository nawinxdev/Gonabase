import { z } from "zod";
import { emailField } from "./auth.schemas.js";

const metadataValueSchema = z.union([
  z.string().max(500),
  z.number().finite(),
  z.boolean(),
  z.null(),
]);

const FORBIDDEN_METADATA_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const metadataRecordSchema = z
  .record(
    z
      .string()
      .trim()
      .min(1, "Metadata key cannot be empty")
      .max(64, "Metadata key must be at most 64 characters")
      .regex(/^[a-zA-Z0-9_.-]+$/, "Metadata key can only contain letters, numbers, _, ., -")
      .refine((key) => !FORBIDDEN_METADATA_KEYS.has(key), {
        message: "Reserved metadata key is not allowed",
      }),
    metadataValueSchema,
  )
  .refine((obj) => Object.keys(obj).length <= 30, {
    message: "At most 30 metadata keys are allowed",
  });

export const updateProfileSchema = z.object({
  body: z.object({
    name: z
      .string()
      .trim()
      .max(100, "Name must be at most 100 characters")
      .nullable()
      .optional(),
    bio: z
      .string()
      .trim()
      .max(500, "Bio must be at most 500 characters")
      .nullable()
      .optional(),
    phone: z
      .string()
      .trim()
      .max(32, "Phone number must be at most 32 characters")
      .nullable()
      .optional(),
    location: z
      .string()
      .trim()
      .max(120, "Location must be at most 120 characters")
      .nullable()
      .optional(),
    publicMetadata: metadataRecordSchema.optional(),
  }),
});

export const requestEmailChangeSchema = z.object({
  body: z.object({
    newEmail: emailField,
    currentPassword: z.string().min(1).max(128).optional(),
  }),
});

export const confirmEmailChangeSchema = z.object({
  body: z.object({
    token: z
      .string({ error: "Verification token is required" })
      .trim()
      .min(1, "Verification token is required"),
  }),
});

function hasValidImageMagicBytes(dataUrl: string): boolean {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return false;
  const header = dataUrl.slice(0, commaIdx);
  const bytes = Buffer.from(dataUrl.slice(commaIdx + 1), "base64");
  if (bytes.length < 12) return false;

  if (header.includes("image/png")) {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }
  if (header.includes("image/jpeg") || header.includes("image/jpg")) {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (header.includes("image/webp")) {
    return (
      bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
      bytes.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export const uploadAvatarSchema = z.object({
  body: z.object({
    dataUrl: z
      .string({ error: "Image data is required" })
      .trim()
      .regex(
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/,
        "Avatar must be a valid PNG, JPEG, or WebP base64 image",
      )
      .max(2_800_000, "Avatar image must be smaller than 2 MB")
      .refine(hasValidImageMagicBytes, {
        message: "Avatar file contents do not match a valid PNG, JPEG, or WebP image",
      }),
  }),
});

export const deleteAccountSchema = z.object({
  body: z.object({
    password: z.string().min(1).max(128).optional(),
    confirmation: z.literal("DELETE", {
      error: 'Type "DELETE" to confirm account deletion',
    }),
  }),
});

export const userIdParamSchema = z.object({
  params: z.object({
    userId: z.string().uuid("Invalid user ID format"),
  }),
});

export const adminListUsersQuerySchema = z.object({
  query: z.object({
    search: z.string().trim().max(120).optional(),
    role: z.enum(["user", "admin"]).optional(),
    status: z.enum(["active", "suspended"]).optional(),
    verified: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    mfa: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    sort: z.enum(["newest", "oldest", "email"]).default("newest"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(15),
  }),
});

export const adminUpdateUserSchema = z.object({
  params: z.object({
    userId: z.string().uuid("Invalid user ID format"),
  }),
  body: z.object({
    name: z.string().trim().max(100).nullable().optional(),
    role: z.enum(["user", "admin"]).optional(),
    publicMetadata: metadataRecordSchema.optional(),
    privateMetadata: metadataRecordSchema.optional(),
  }),
});

export const adminSuspendUserSchema = z.object({
  params: z.object({
    userId: z.string().uuid("Invalid user ID format"),
  }),
  body: z.object({
    reason: z
      .string({ error: "Suspension reason is required" })
      .trim()
      .min(3, "Provide a brief reason for suspension")
      .max(300, "Reason must be at most 300 characters"),
  }),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>["body"];
export type RequestEmailChangeInput = z.infer<typeof requestEmailChangeSchema>["body"];
export type ConfirmEmailChangeInput = z.infer<typeof confirmEmailChangeSchema>["body"];
export type UploadAvatarInput = z.infer<typeof uploadAvatarSchema>["body"];
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>["body"];
export type AdminListUsersQuery = z.infer<typeof adminListUsersQuerySchema>["query"];
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>["body"];
export type AdminSuspendUserInput = z.infer<typeof adminSuspendUserSchema>["body"];
