import { Request, Response, NextFunction } from "express";
import { OrganizationService, toPublicOrganization } from "../services/organization.service.js";
import { RequestMeta } from "../types/auth.types.js";
import { ApiResponse } from "../utils/response.js";

function extractRequestMeta(req: Request): RequestMeta {
  return {
    ipAddress: req.ip ?? null,
    userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : null,
  };
}

export class OrganizationController {
  constructor(private readonly organizationService: OrganizationService) {}

  createOrganization = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.organizationService.createOrganization(
        req.auth!.userId,
        req.auth!.sessionId,
        req.body,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, result, "Organization created", 201);
    } catch (error) {
      next(error);
    }
  };

  listMyOrganizations = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const organizations = await this.organizationService.listUserOrganizations(
        req.auth!.userId,
      );
      ApiResponse.success(res, {
        organizations,
        activeOrganizationId: req.auth!.orgId ?? null,
      });
    } catch (error) {
      next(error);
    }
  };

  getOrganization = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const ctx = req.orgContext!;
      ApiResponse.success(res, {
        organization: toPublicOrganization(ctx.organization),
        role: ctx.role,
        permissions: ctx.permissions,
      });
    } catch (error) {
      next(error);
    }
  };

  updateOrganization = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const organization = await this.organizationService.updateOrganization(
        String(req.params.orgId),
        req.auth!.userId,
        req.body,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, { organization }, "Organization updated");
    } catch (error) {
      next(error);
    }
  };

  deleteOrganization = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.organizationService.deleteOrganization(
        String(req.params.orgId),
        req.auth!.userId,
        req.auth!.sessionId,
      );
      ApiResponse.success(res, result, "Organization deleted");
    } catch (error) {
      next(error);
    }
  };

  switchOrganization = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.organizationService.switchOrganization(
        req.auth!.userId,
        req.auth!.sessionId,
        String(req.params.orgId),
      );
      ApiResponse.success(res, result, "Switched active organization");
    } catch (error) {
      next(error);
    }
  };

  listMembers = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const members = await this.organizationService.listMembers(String(req.params.orgId));
      ApiResponse.success(res, { members });
    } catch (error) {
      next(error);
    }
  };

  inviteMember = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const invitation = await this.organizationService.inviteMember(
        String(req.params.orgId),
        req.auth!.userId,
        req.body,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, { invitation }, "Invitation sent", 201);
    } catch (error) {
      next(error);
    }
  };

  listOrganizationInvitations = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const invitations = await this.organizationService.listOrganizationInvitations(
        String(req.params.orgId),
      );
      ApiResponse.success(res, { invitations });
    } catch (error) {
      next(error);
    }
  };

  resendInvitation = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const invitation = await this.organizationService.resendInvitation(
        String(req.params.orgId),
        String(req.params.invitationId),
        req.auth!.userId,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, { invitation }, "Invitation resent");
    } catch (error) {
      next(error);
    }
  };

  revokeInvitation = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.organizationService.revokeInvitation(
        String(req.params.orgId),
        String(req.params.invitationId),
        req.auth!.userId,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, null, "Invitation revoked");
    } catch (error) {
      next(error);
    }
  };

  updateMemberRole = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const member = await this.organizationService.updateMemberRole(
        String(req.params.orgId),
        req.auth!.userId,
        req.orgContext!.role,
        String(req.params.memberId),
        req.body.role,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, { member }, "Member role updated");
    } catch (error) {
      next(error);
    }
  };

  removeMember = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.organizationService.removeMember(
        String(req.params.orgId),
        req.auth!.userId,
        req.orgContext!.role,
        String(req.params.memberId),
        extractRequestMeta(req),
      );
      ApiResponse.success(res, null, "Member removed from organization");
    } catch (error) {
      next(error);
    }
  };

  leaveOrganization = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.organizationService.leaveOrganization(
        String(req.params.orgId),
        req.auth!.userId,
        req.auth!.sessionId,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, result, "Left organization");
    } catch (error) {
      next(error);
    }
  };

  transferOwnership = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.organizationService.transferOwnership(
        String(req.params.orgId),
        req.auth!.userId,
        req.auth!.sessionId,
        req.body,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, result, "Organization ownership transferred");
    } catch (error) {
      next(error);
    }
  };

  getPermissionMatrix = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const matrix = await this.organizationService.getPermissionMatrix(
        String(req.params.orgId),
      );
      ApiResponse.success(res, matrix);
    } catch (error) {
      next(error);
    }
  };

  updateRolePermissions = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const roles = await this.organizationService.updateRolePermissions(
        String(req.params.orgId),
        req.auth!.userId,
        req.body.role,
        req.body.permissions,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, { roles }, "Role permissions updated");
    } catch (error) {
      next(error);
    }
  };

  listActivityHistory = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const query = req.query as unknown as {
        page?: number;
        limit?: number;
        action?: string;
        actorId?: string;
      };
      const result = await this.organizationService.listActivityHistory(
        String(req.params.orgId),
        {
          page: Number(query.page ?? 1),
          limit: Number(query.limit ?? 20),
          action: query.action,
          actorId: query.actorId,
        },
      );
      ApiResponse.success(res, result);
    } catch (error) {
      next(error);
    }
  };

  listMyInvitations = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const invitations = await this.organizationService.listMyPendingInvitations(
        req.auth!.email,
      );
      ApiResponse.success(res, { invitations });
    } catch (error) {
      next(error);
    }
  };

  previewInvitation = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const invitation = await this.organizationService.previewInvitationByToken(
        req.body.token,
      );
      ApiResponse.success(res, { invitation });
    } catch (error) {
      next(error);
    }
  };

  acceptInvitation = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.organizationService.acceptInvitation(
        req.auth!.userId,
        req.auth!.sessionId,
        req.body,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, result, "Invitation accepted");
    } catch (error) {
      next(error);
    }
  };

  rejectInvitation = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.organizationService.rejectInvitation(
        req.auth!.userId,
        req.body,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, null, "Invitation declined");
    } catch (error) {
      next(error);
    }
  };
}
