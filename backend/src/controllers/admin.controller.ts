import { Request, Response, NextFunction } from "express";
import { AdminService } from "../services/admin.service.js";
import { ApiResponse } from "../utils/response.js";
import { AdminListUsersQuery } from "../schemas/identity.schemas.js";

export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  listUsers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = req.query as unknown as AdminListUsersQuery;
      const result = await this.adminService.listUsers({
        search: query.search,
        role: query.role,
        status: query.status,
        verified: query.verified,
        mfa: query.mfa,
        sort: query.sort ?? "newest",
        page: Number(query.page ?? 1),
        limit: Number(query.limit ?? 15),
      });
      ApiResponse.success(res, result);
    } catch (error) {
      next(error);
    }
  };

  getStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const stats = await this.adminService.getStats();
      ApiResponse.success(res, { stats });
    } catch (error) {
      next(error);
    }
  };

  getUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.adminService.getUser(String(req.params.userId));
      ApiResponse.success(res, { user });
    } catch (error) {
      next(error);
    }
  };

  updateUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.adminService.updateUser(
        req.auth!.userId,
        String(req.params.userId),
        req.body,
      );
      ApiResponse.success(res, { user }, "User updated");
    } catch (error) {
      next(error);
    }
  };

  suspendUser = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const user = await this.adminService.suspendUser(
        req.auth!.userId,
        String(req.params.userId),
        req.body.reason,
      );
      ApiResponse.success(res, { user }, "User suspended");
    } catch (error) {
      next(error);
    }
  };

  unsuspendUser = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const user = await this.adminService.unsuspendUser(String(req.params.userId));
      ApiResponse.success(res, { user }, "User reactivated");
    } catch (error) {
      next(error);
    }
  };

  deleteUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.adminService.deleteUser(
        req.auth!.userId,
        String(req.params.userId),
      );
      ApiResponse.success(res, null, "User account deleted");
    } catch (error) {
      next(error);
    }
  };
}
