import { Request, Response, NextFunction, RequestHandler } from "express";
import { IOrganizationRepository } from "../repositories/organization.repository.js";
import { OrganizationService } from "../services/organization.service.js";
import { OrgPermission } from "../types/auth.types.js";
import { ForbiddenError, NotFoundError, UnauthorizedError } from "../utils/errors.js";

export function createRequireOrgMemberMiddleware(
  organizationRepository: IOrganizationRepository,
  organizationService: OrganizationService,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new UnauthorizedError("Authentication required");
      }

      const orgIdParam = req.params.orgId;
      const orgIdHeader = req.headers["x-organization-id"];
      const organizationId =
        typeof orgIdParam === "string"
          ? orgIdParam
          : typeof orgIdHeader === "string"
            ? orgIdHeader
            : req.auth.orgId;

      if (!organizationId) {
        throw new ForbiddenError(
          "Organization context is required",
          "ORG_CONTEXT_REQUIRED",
        );
      }

      const organization = await organizationRepository.findById(organizationId);
      if (!organization) {
        throw new NotFoundError("Organization not found", "ORG_NOT_FOUND");
      }

      const membership = await organizationRepository.findMember(
        organizationId,
        req.auth.userId,
      );
      if (!membership) {
        throw new ForbiddenError(
          "You are not a member of this organization",
          "ORG_ACCESS_DENIED",
        );
      }

      const permissions = await organizationService.resolveRolePermissions(
        organizationId,
        membership.role,
      );

      req.orgContext = {
        organization,
        membership,
        role: membership.role,
        permissions,
      };

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireOrgPermission(permission: OrgPermission): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.orgContext) {
      next(new ForbiddenError("Organization context is required", "ORG_CONTEXT_REQUIRED"));
      return;
    }

    if (!req.orgContext.permissions.includes(permission)) {
      next(
        new ForbiddenError(
          `Missing required organization permission: ${permission}`,
          "ORG_PERMISSION_DENIED",
        ),
      );
      return;
    }

    next();
  };
}
