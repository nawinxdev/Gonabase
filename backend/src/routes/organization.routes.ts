import { Router, RequestHandler } from "express";
import { OrganizationController } from "../controllers/organization.controller.js";
import { requireVerifiedEmail } from "../middleware/auth.middleware.js";
import { requireOrgPermission } from "../middleware/organization.middleware.js";
import { authLimiter } from "../middleware/rate-limit.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  activityQuerySchema,
  createOrganizationSchema,
  invitationActionBodySchema,
  invitationIdParamSchema,
  invitationTokenBodySchema,
  inviteMemberSchema,
  memberIdParamSchema,
  orgIdParamSchema,
  transferOwnershipSchema,
  updateMemberRoleSchema,
  updateOrganizationSchema,
  updateRolePermissionsSchema,
} from "../schemas/organization.schemas.js";

export function createOrganizationRouter(
  organizationController: OrganizationController,
  authenticate: RequestHandler,
  requireOrgMember: RequestHandler,
): Router {
  const router = Router();

  router.use(authenticate, requireVerifiedEmail);

  router.post(
    "/",
    validate(createOrganizationSchema),
    organizationController.createOrganization,
  );
  router.get("/", organizationController.listMyOrganizations);

  router.post(
    "/:orgId/switch",
    validate(orgIdParamSchema),
    requireOrgMember,
    organizationController.switchOrganization,
  );

  router.get(
    "/:orgId",
    validate(orgIdParamSchema),
    requireOrgMember,
    requireOrgPermission("org:read"),
    organizationController.getOrganization,
  );
  router.patch(
    "/:orgId",
    validate(updateOrganizationSchema),
    requireOrgMember,
    requireOrgPermission("org:update"),
    organizationController.updateOrganization,
  );
  router.delete(
    "/:orgId",
    validate(orgIdParamSchema),
    requireOrgMember,
    requireOrgPermission("org:delete"),
    organizationController.deleteOrganization,
  );

  router.get(
    "/:orgId/members",
    validate(orgIdParamSchema),
    requireOrgMember,
    requireOrgPermission("org:members:read"),
    organizationController.listMembers,
  );
  router.patch(
    "/:orgId/members/:memberId/role",
    validate(updateMemberRoleSchema),
    requireOrgMember,
    requireOrgPermission("org:roles:assign"),
    organizationController.updateMemberRole,
  );
  router.delete(
    "/:orgId/members/:memberId",
    validate(memberIdParamSchema),
    requireOrgMember,
    requireOrgPermission("org:members:remove"),
    organizationController.removeMember,
  );
  router.post(
    "/:orgId/leave",
    validate(orgIdParamSchema),
    requireOrgMember,
    organizationController.leaveOrganization,
  );

  router.post(
    "/:orgId/owner/transfer",
    validate(transferOwnershipSchema),
    requireOrgMember,
    requireOrgPermission("org:owner:transfer"),
    organizationController.transferOwnership,
  );

  router.get(
    "/:orgId/invitations",
    validate(orgIdParamSchema),
    requireOrgMember,
    requireOrgPermission("org:members:invite"),
    organizationController.listOrganizationInvitations,
  );
  router.post(
    "/:orgId/invitations",
    validate(inviteMemberSchema),
    requireOrgMember,
    requireOrgPermission("org:members:invite"),
    organizationController.inviteMember,
  );
  router.post(
    "/:orgId/invitations/:invitationId/resend",
    validate(invitationIdParamSchema),
    requireOrgMember,
    requireOrgPermission("org:members:invite"),
    organizationController.resendInvitation,
  );
  router.delete(
    "/:orgId/invitations/:invitationId",
    validate(invitationIdParamSchema),
    requireOrgMember,
    requireOrgPermission("org:members:invite"),
    organizationController.revokeInvitation,
  );

  router.get(
    "/:orgId/permissions",
    validate(orgIdParamSchema),
    requireOrgMember,
    requireOrgPermission("org:read"),
    organizationController.getPermissionMatrix,
  );
  router.put(
    "/:orgId/permissions",
    validate(updateRolePermissionsSchema),
    requireOrgMember,
    requireOrgPermission("org:permissions:manage"),
    organizationController.updateRolePermissions,
  );

  router.get(
    "/:orgId/activity",
    validate(activityQuerySchema),
    requireOrgMember,
    requireOrgPermission("org:activity:read"),
    organizationController.listActivityHistory,
  );

  return router;
}

export function createInvitationRouter(
  organizationController: OrganizationController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.post(
    "/preview",
    authLimiter,
    validate(invitationTokenBodySchema),
    organizationController.previewInvitation,
  );

  router.use(authenticate, requireVerifiedEmail);

  router.get("/me", organizationController.listMyInvitations);
  router.post(
    "/accept",
    validate(invitationActionBodySchema),
    organizationController.acceptInvitation,
  );
  router.post(
    "/reject",
    validate(invitationActionBodySchema),
    organizationController.rejectInvitation,
  );

  return router;
}
