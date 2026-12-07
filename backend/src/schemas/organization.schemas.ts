import { z } from "zod";
import { emailField } from "./auth.schemas.js";
import { metadataRecordSchema } from "./identity.schemas.js";
import { ALL_ORG_PERMISSIONS } from "../types/auth.types.js";

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug must be at least 2 characters")
  .max(64, "Slug must be at most 64 characters")
  .regex(
    /^[a-z0-9-]+$/,
    "Slug can only contain lowercase letters, numbers, and hyphens",
  )
  .refine(
    (val) => !val.startsWith("-") && !val.endsWith("-") && !val.includes("--"),
    "Slug cannot start/end with a hyphen or contain consecutive hyphens",
  );

const logoUrlSchema = z
  .string()
  .trim()
  .url("Logo URL must be a valid URL")
  .max(500, "Logo URL must be at most 500 characters")
  .refine(
    (val) => val.startsWith("https://") || val.startsWith("http://"),
    "Logo URL must use http or https",
  )
  .nullable()
  .optional();

const configurableRoleSchema = z.enum(["admin", "member", "viewer"]);
const permissionEnumSchema = z.enum(ALL_ORG_PERMISSIONS);

export const orgIdParamSchema = z.object({
  params: z.object({
    orgId: z.string().uuid("Invalid organization ID"),
  }),
});

export const memberIdParamSchema = z.object({
  params: z.object({
    orgId: z.string().uuid("Invalid organization ID"),
    memberId: z.string().uuid("Invalid member ID"),
  }),
});

export const invitationIdParamSchema = z.object({
  params: z.object({
    orgId: z.string().uuid("Invalid organization ID"),
    invitationId: z.string().uuid("Invalid invitation ID"),
  }),
});

export const createOrganizationSchema = z.object({
  body: z.object({
    name: z
      .string()
      .trim()
      .min(2, "Organization name must be at least 2 characters")
      .max(100, "Organization name must be at most 100 characters"),
    slug: slugSchema.optional(),
    logoUrl: logoUrlSchema,
    metadata: metadataRecordSchema.optional(),
  }),
});

export const updateOrganizationSchema = z.object({
  params: z.object({
    orgId: z.string().uuid("Invalid organization ID"),
  }),
  body: z
    .object({
      name: z
        .string()
        .trim()
        .min(2, "Organization name must be at least 2 characters")
        .max(100, "Organization name must be at most 100 characters")
        .optional(),
      slug: slugSchema.optional(),
      logoUrl: logoUrlSchema,
      metadata: metadataRecordSchema.optional(),
    })
    .refine(
      (data) =>
        data.name !== undefined ||
        data.slug !== undefined ||
        data.logoUrl !== undefined ||
        data.metadata !== undefined,
      { message: "At least one field must be provided" },
    ),
});

export const inviteMemberSchema = z.object({
  params: z.object({
    orgId: z.string().uuid("Invalid organization ID"),
  }),
  body: z.object({
    email: emailField,
    role: configurableRoleSchema.default("member"),
  }),
});

export const invitationTokenBodySchema = z.object({
  body: z.object({
    token: z.string().trim().min(16, "Invalid invitation token").max(512),
  }),
});

export const invitationActionBodySchema = z.object({
  body: z
    .object({
      token: z.string().trim().min(16, "Invalid invitation token").max(512).optional(),
      invitationId: z.string().uuid("Invalid invitation ID").optional(),
    })
    .refine((data) => Boolean(data.token) !== Boolean(data.invitationId), {
      message: "Provide either token or invitationId, not both",
    }),
});

export const updateMemberRoleSchema = z.object({
  params: z.object({
    orgId: z.string().uuid("Invalid organization ID"),
    memberId: z.string().uuid("Invalid member ID"),
  }),
  body: z.object({
    role: configurableRoleSchema,
  }),
});

export const transferOwnershipSchema = z.object({
  params: z.object({
    orgId: z.string().uuid("Invalid organization ID"),
  }),
  body: z.object({
    targetMemberId: z.string().uuid("Invalid target member ID"),
    fallbackRole: z.enum(["admin", "member"]).default("admin"),
  }),
});

export const updateRolePermissionsSchema = z.object({
  params: z.object({
    orgId: z.string().uuid("Invalid organization ID"),
  }),
  body: z.object({
    role: configurableRoleSchema,
    permissions: z.array(permissionEnumSchema).max(ALL_ORG_PERMISSIONS.length),
  }),
});

export const activityQuerySchema = z.object({
  params: z.object({
    orgId: z.string().uuid("Invalid organization ID"),
  }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    action: z.string().trim().max(64).optional(),
    actorId: z.string().uuid("Invalid actor ID").optional(),
  }),
});
