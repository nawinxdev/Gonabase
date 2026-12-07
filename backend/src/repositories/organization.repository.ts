import { Queryable } from "../config/database.js";
import {
  ConfigurableOrgRole,
  DEFAULT_ORG_ROLE_PERMISSIONS,
  MetadataMap,
  OrgPermission,
  OrgRole,
  OrganizationActivityAction,
  OrganizationActivityLogEntity,
  OrganizationActivityLogWithActor,
  OrganizationEntity,
  OrganizationInvitationEntity,
  OrganizationInvitationStatus,
  OrganizationInvitationWithDetails,
  OrganizationMemberEntity,
  OrganizationMemberWithUser,
} from "../types/auth.types.js";

export interface CreateOrganizationParams {
  name: string;
  slug: string;
  logoUrl?: string | null;
  metadata?: MetadataMap;
  createdBy: string;
}

export interface UpdateOrganizationParams {
  name?: string;
  slug?: string;
  logoUrl?: string | null;
  metadata?: MetadataMap;
}

export interface AddMemberParams {
  organizationId: string;
  userId: string;
  role: OrgRole;
  invitedBy?: string | null;
}

export interface CreateInvitationParams {
  organizationId: string;
  email: string;
  role: ConfigurableOrgRole;
  tokenHash: string;
  invitedBy: string;
  expiresAt: Date;
}

export interface RecordActivityParams {
  organizationId: string;
  actorUserId: string | null;
  action: OrganizationActivityAction;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: MetadataMap;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface FindActivityParams {
  organizationId: string;
  page: number;
  limit: number;
  action?: string;
  actorId?: string;
}

export interface PaginatedActivityLogs {
  items: OrganizationActivityLogWithActor[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface UserMembershipRow {
  organization: OrganizationEntity;
  membership: OrganizationMemberEntity;
  memberCount: number;
}

export interface IOrganizationRepository {
  create(params: CreateOrganizationParams, tx?: Queryable): Promise<OrganizationEntity>;
  findById(id: string, tx?: Queryable): Promise<OrganizationEntity | null>;
  findBySlug(slug: string, tx?: Queryable): Promise<OrganizationEntity | null>;
  update(id: string, params: UpdateOrganizationParams, tx?: Queryable): Promise<OrganizationEntity | null>;
  deleteById(id: string, tx?: Queryable): Promise<boolean>;

  addMember(params: AddMemberParams, tx?: Queryable): Promise<OrganizationMemberEntity>;
  findMember(organizationId: string, userId: string, tx?: Queryable): Promise<OrganizationMemberEntity | null>;
  findMemberById(organizationId: string, memberId: string, tx?: Queryable): Promise<OrganizationMemberWithUser | null>;
  listMembers(organizationId: string, tx?: Queryable): Promise<OrganizationMemberWithUser[]>;
  listUserMemberships(userId: string, tx?: Queryable): Promise<UserMembershipRow[]>;
  countOwners(organizationId: string, tx?: Queryable): Promise<number>;
  updateMemberRole(
    organizationId: string,
    memberId: string,
    role: OrgRole,
    tx?: Queryable,
  ): Promise<OrganizationMemberEntity | null>;
  removeMember(organizationId: string, memberId: string, tx?: Queryable): Promise<boolean>;

  seedDefaultRolePermissions(organizationId: string, tx?: Queryable): Promise<void>;
  getRolePermissionsMap(
    organizationId: string,
    tx?: Queryable,
  ): Promise<Record<ConfigurableOrgRole, OrgPermission[]>>;
  upsertRolePermissions(
    organizationId: string,
    role: ConfigurableOrgRole,
    permissions: OrgPermission[],
    tx?: Queryable,
  ): Promise<void>;

  createInvitation(params: CreateInvitationParams, tx?: Queryable): Promise<OrganizationInvitationEntity>;
  findInvitationByTokenHash(
    tokenHash: string,
    tx?: Queryable,
  ): Promise<OrganizationInvitationWithDetails | null>;
  findInvitationById(
    id: string,
    tx?: Queryable,
  ): Promise<OrganizationInvitationWithDetails | null>;
  findPendingInvitationByOrgAndEmail(
    organizationId: string,
    email: string,
    tx?: Queryable,
  ): Promise<OrganizationInvitationEntity | null>;
  listOrganizationInvitations(
    organizationId: string,
    tx?: Queryable,
  ): Promise<OrganizationInvitationWithDetails[]>;
  listPendingInvitationsForEmail(
    email: string,
    tx?: Queryable,
  ): Promise<OrganizationInvitationWithDetails[]>;
  updateInvitationStatus(
    id: string,
    status: OrganizationInvitationStatus,
    tx?: Queryable,
  ): Promise<OrganizationInvitationEntity | null>;
  refreshInvitationToken(
    id: string,
    tokenHash: string,
    expiresAt: Date,
    tx?: Queryable,
  ): Promise<OrganizationInvitationEntity | null>;

  recordActivity(params: RecordActivityParams, tx?: Queryable): Promise<OrganizationActivityLogEntity>;
  listActivity(params: FindActivityParams, tx?: Queryable): Promise<PaginatedActivityLogs>;
}

const ORG_COLUMNS = `id, name, slug, logo_url, metadata, created_by, created_at, updated_at`;

export class OrganizationRepository implements IOrganizationRepository {
  constructor(private readonly db: Queryable) {}

  async create(params: CreateOrganizationParams, tx?: Queryable): Promise<OrganizationEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationEntity>(
      `
      INSERT INTO organizations (name, slug, logo_url, metadata, created_by)
      VALUES ($1, $2, $3, $4::jsonb, $5)
      RETURNING id, name, slug, logo_url, metadata, created_by, created_at, updated_at
      `,
      [
        params.name,
        params.slug.toLowerCase(),
        params.logoUrl ?? null,
        JSON.stringify(params.metadata ?? {}),
        params.createdBy,
      ],
    );
    return rows[0]!;
  }

  async findById(id: string, tx?: Queryable): Promise<OrganizationEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationEntity>(
      `SELECT id, name, slug, logo_url, metadata, created_by, created_at, updated_at FROM organizations WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async findBySlug(slug: string, tx?: Queryable): Promise<OrganizationEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationEntity>(
      `SELECT id, name, slug, logo_url, metadata, created_by, created_at, updated_at FROM organizations WHERE LOWER(slug) = LOWER($1)`,
      [slug],
    );
    return rows[0] ?? null;
  }

  async update(
    id: string,
    params: UpdateOrganizationParams,
    tx?: Queryable,
  ): Promise<OrganizationEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationEntity>(
      `
      UPDATE organizations
      SET
        name = CASE WHEN $2::boolean THEN $3 ELSE name END,
        slug = CASE WHEN $4::boolean THEN $5 ELSE slug END,
        logo_url = CASE WHEN $6::boolean THEN $7 ELSE logo_url END,
        metadata = CASE WHEN $8::boolean THEN $9::jsonb ELSE metadata END
      WHERE id = $1
      RETURNING id, name, slug, logo_url, metadata, created_by, created_at, updated_at
      `,
      [
        id,
        params.name !== undefined,
        params.name ?? null,
        params.slug !== undefined,
        params.slug ? params.slug.toLowerCase() : null,
        params.logoUrl !== undefined,
        params.logoUrl ?? null,
        params.metadata !== undefined,
        params.metadata !== undefined ? JSON.stringify(params.metadata) : null,
      ],
    );
    return rows[0] ?? null;
  }

  async deleteById(id: string, tx?: Queryable): Promise<boolean> {
    const runner = tx ?? this.db;
    const { rowCount } = await runner.query(`DELETE FROM organizations WHERE id = $1`, [id]);
    return (rowCount ?? 0) > 0;
  }

  async addMember(params: AddMemberParams, tx?: Queryable): Promise<OrganizationMemberEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationMemberEntity>(
      `
      INSERT INTO organization_members (organization_id, user_id, role, invited_by)
      VALUES ($1, $2, $3, $4)
      RETURNING id, organization_id, user_id, role, invited_by, joined_at, updated_at
      `,
      [params.organizationId, params.userId, params.role, params.invitedBy ?? null],
    );
    return rows[0]!;
  }

  async findMember(
    organizationId: string,
    userId: string,
    tx?: Queryable,
  ): Promise<OrganizationMemberEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationMemberEntity>(
      `
      SELECT id, organization_id, user_id, role, invited_by, joined_at, updated_at
      FROM organization_members
      WHERE organization_id = $1 AND user_id = $2
      `,
      [organizationId, userId],
    );
    return rows[0] ?? null;
  }

  async findMemberById(
    organizationId: string,
    memberId: string,
    tx?: Queryable,
  ): Promise<OrganizationMemberWithUser | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationMemberWithUser>(
      `
      SELECT
        m.id, m.organization_id, m.user_id, m.role, m.invited_by, m.joined_at, m.updated_at,
        u.email AS user_email, u.name AS user_name, u.avatar_url AS user_avatar_url, u.status AS user_status
      FROM organization_members m
      JOIN users u ON u.id = m.user_id
      WHERE m.organization_id = $1 AND m.id = $2
      `,
      [organizationId, memberId],
    );
    return rows[0] ?? null;
  }

  async listMembers(
    organizationId: string,
    tx?: Queryable,
  ): Promise<OrganizationMemberWithUser[]> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationMemberWithUser>(
      `
      SELECT
        m.id, m.organization_id, m.user_id, m.role, m.invited_by, m.joined_at, m.updated_at,
        u.email AS user_email, u.name AS user_name, u.avatar_url AS user_avatar_url, u.status AS user_status
      FROM organization_members m
      JOIN users u ON u.id = m.user_id
      WHERE m.organization_id = $1
      ORDER BY
        CASE m.role
          WHEN 'owner' THEN 0
          WHEN 'admin' THEN 1
          WHEN 'member' THEN 2
          ELSE 3
        END,
        m.joined_at ASC
      `,
      [organizationId],
    );
    return rows;
  }

  async listUserMemberships(userId: string, tx?: Queryable): Promise<UserMembershipRow[]> {
    const runner = tx ?? this.db;
    interface RawRow extends OrganizationEntity {
      member_id: string;
      member_role: OrgRole;
      member_invited_by: string | null;
      member_joined_at: Date;
      member_updated_at: Date;
      member_count: string;
    }

    const { rows } = await runner.query<RawRow>(
      `
      SELECT
        o.id, o.name, o.slug, o.logo_url, o.metadata, o.created_by, o.created_at, o.updated_at,
        m.id AS member_id, m.role AS member_role, m.invited_by AS member_invited_by,
        m.joined_at AS member_joined_at, m.updated_at AS member_updated_at,
        (SELECT COUNT(*)::text FROM organization_members om WHERE om.organization_id = o.id) AS member_count
      FROM organization_members m
      JOIN organizations o ON o.id = m.organization_id
      WHERE m.user_id = $1
      ORDER BY m.joined_at ASC
      `,
      [userId],
    );

    return rows.map((row) => ({
      organization: {
        id: row.id,
        name: row.name,
        slug: row.slug,
        logo_url: row.logo_url,
        metadata: row.metadata,
        created_by: row.created_by,
        created_at: row.created_at,
        updated_at: row.updated_at,
      },
      membership: {
        id: row.member_id,
        organization_id: row.id,
        user_id: userId,
        role: row.member_role,
        invited_by: row.member_invited_by,
        joined_at: row.member_joined_at,
        updated_at: row.member_updated_at,
      },
      memberCount: Number.parseInt(row.member_count, 10) || 1,
    }));
  }

  async countOwners(organizationId: string, tx?: Queryable): Promise<number> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM organization_members WHERE organization_id = $1 AND role = 'owner'`,
      [organizationId],
    );
    return Number.parseInt(rows[0]?.count ?? "0", 10);
  }

  async updateMemberRole(
    organizationId: string,
    memberId: string,
    role: OrgRole,
    tx?: Queryable,
  ): Promise<OrganizationMemberEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationMemberEntity>(
      `
      UPDATE organization_members
      SET role = $3
      WHERE organization_id = $1 AND id = $2
      RETURNING id, organization_id, user_id, role, invited_by, joined_at, updated_at
      `,
      [organizationId, memberId, role],
    );
    return rows[0] ?? null;
  }

  async removeMember(
    organizationId: string,
    memberId: string,
    tx?: Queryable,
  ): Promise<boolean> {
    const runner = tx ?? this.db;
    const { rowCount } = await runner.query(
      `DELETE FROM organization_members WHERE organization_id = $1 AND id = $2`,
      [organizationId, memberId],
    );
    return (rowCount ?? 0) > 0;
  }

  async seedDefaultRolePermissions(organizationId: string, tx?: Queryable): Promise<void> {
    const roles: ConfigurableOrgRole[] = ["admin", "member", "viewer"];
    for (const role of roles) {
      await this.upsertRolePermissions(
        organizationId,
        role,
        DEFAULT_ORG_ROLE_PERMISSIONS[role],
        tx,
      );
    }
  }

  async getRolePermissionsMap(
    organizationId: string,
    tx?: Queryable,
  ): Promise<Record<ConfigurableOrgRole, OrgPermission[]>> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<{
      role: ConfigurableOrgRole;
      permissions: OrgPermission[];
    }>(
      `
      SELECT role, permissions
      FROM organization_role_permissions
      WHERE organization_id = $1
      `,
      [organizationId],
    );

    const result: Record<ConfigurableOrgRole, OrgPermission[]> = {
      admin: [...DEFAULT_ORG_ROLE_PERMISSIONS.admin],
      member: [...DEFAULT_ORG_ROLE_PERMISSIONS.member],
      viewer: [...DEFAULT_ORG_ROLE_PERMISSIONS.viewer],
    };

    for (const row of rows) {
      if (row.role in result && Array.isArray(row.permissions)) {
        result[row.role] = row.permissions;
      }
    }
    return result;
  }

  async upsertRolePermissions(
    organizationId: string,
    role: ConfigurableOrgRole,
    permissions: OrgPermission[],
    tx?: Queryable,
  ): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `
      INSERT INTO organization_role_permissions (organization_id, role, permissions)
      VALUES ($1, $2, $3::jsonb)
      ON CONFLICT (organization_id, role)
      DO UPDATE SET permissions = EXCLUDED.permissions, updated_at = NOW()
      `,
      [organizationId, role, JSON.stringify(permissions)],
    );
  }

  async createInvitation(
    params: CreateInvitationParams,
    tx?: Queryable,
  ): Promise<OrganizationInvitationEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationInvitationEntity>(
      `
      INSERT INTO organization_invitations (
        organization_id, email, role, token_hash, invited_by, expires_at
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, organization_id, email, role, token_hash, status, invited_by, expires_at, responded_at, created_at
      `,
      [
        params.organizationId,
        params.email.toLowerCase(),
        params.role,
        params.tokenHash,
        params.invitedBy,
        params.expiresAt,
      ],
    );
    return rows[0]!;
  }

  async findInvitationByTokenHash(
    tokenHash: string,
    tx?: Queryable,
  ): Promise<OrganizationInvitationWithDetails | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationInvitationWithDetails>(
      `
      SELECT
        i.id, i.organization_id, i.email, i.role, i.token_hash, i.status,
        i.invited_by, i.expires_at, i.responded_at, i.created_at,
        o.name AS organization_name, o.slug AS organization_slug, o.logo_url AS organization_logo_url,
        u.name AS inviter_name, u.email AS inviter_email
      FROM organization_invitations i
      JOIN organizations o ON o.id = i.organization_id
      LEFT JOIN users u ON u.id = i.invited_by
      WHERE i.token_hash = $1
      `,
      [tokenHash],
    );
    return rows[0] ?? null;
  }

  async findInvitationById(
    id: string,
    tx?: Queryable,
  ): Promise<OrganizationInvitationWithDetails | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationInvitationWithDetails>(
      `
      SELECT
        i.id, i.organization_id, i.email, i.role, i.token_hash, i.status,
        i.invited_by, i.expires_at, i.responded_at, i.created_at,
        o.name AS organization_name, o.slug AS organization_slug, o.logo_url AS organization_logo_url,
        u.name AS inviter_name, u.email AS inviter_email
      FROM organization_invitations i
      JOIN organizations o ON o.id = i.organization_id
      LEFT JOIN users u ON u.id = i.invited_by
      WHERE i.id = $1
      `,
      [id],
    );
    return rows[0] ?? null;
  }

  async findPendingInvitationByOrgAndEmail(
    organizationId: string,
    email: string,
    tx?: Queryable,
  ): Promise<OrganizationInvitationEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationInvitationEntity>(
      `
      SELECT id, organization_id, email, role, token_hash, status, invited_by, expires_at, responded_at, created_at
      FROM organization_invitations
      WHERE organization_id = $1
        AND LOWER(email) = LOWER($2)
        AND status = 'pending'
      `,
      [organizationId, email],
    );
    return rows[0] ?? null;
  }

  async listOrganizationInvitations(
    organizationId: string,
    tx?: Queryable,
  ): Promise<OrganizationInvitationWithDetails[]> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationInvitationWithDetails>(
      `
      SELECT
        i.id, i.organization_id, i.email, i.role, i.token_hash, i.status,
        i.invited_by, i.expires_at, i.responded_at, i.created_at,
        o.name AS organization_name, o.slug AS organization_slug, o.logo_url AS organization_logo_url,
        u.name AS inviter_name, u.email AS inviter_email
      FROM organization_invitations i
      JOIN organizations o ON o.id = i.organization_id
      LEFT JOIN users u ON u.id = i.invited_by
      WHERE i.organization_id = $1
      ORDER BY i.created_at DESC
      `,
      [organizationId],
    );
    return rows;
  }

  async listPendingInvitationsForEmail(
    email: string,
    tx?: Queryable,
  ): Promise<OrganizationInvitationWithDetails[]> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationInvitationWithDetails>(
      `
      SELECT
        i.id, i.organization_id, i.email, i.role, i.token_hash, i.status,
        i.invited_by, i.expires_at, i.responded_at, i.created_at,
        o.name AS organization_name, o.slug AS organization_slug, o.logo_url AS organization_logo_url,
        u.name AS inviter_name, u.email AS inviter_email
      FROM organization_invitations i
      JOIN organizations o ON o.id = i.organization_id
      LEFT JOIN users u ON u.id = i.invited_by
      WHERE LOWER(i.email) = LOWER($1)
        AND i.status = 'pending'
        AND i.expires_at > NOW()
      ORDER BY i.created_at DESC
      `,
      [email],
    );
    return rows;
  }

  async updateInvitationStatus(
    id: string,
    status: OrganizationInvitationStatus,
    tx?: Queryable,
  ): Promise<OrganizationInvitationEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationInvitationEntity>(
      `
      UPDATE organization_invitations
      SET status = $2, responded_at = NOW()
      WHERE id = $1
      RETURNING id, organization_id, email, role, token_hash, status, invited_by, expires_at, responded_at, created_at
      `,
      [id, status],
    );
    return rows[0] ?? null;
  }

  async refreshInvitationToken(
    id: string,
    tokenHash: string,
    expiresAt: Date,
    tx?: Queryable,
  ): Promise<OrganizationInvitationEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationInvitationEntity>(
      `
      UPDATE organization_invitations
      SET token_hash = $2, expires_at = $3
      WHERE id = $1 AND status = 'pending'
      RETURNING id, organization_id, email, role, token_hash, status, invited_by, expires_at, responded_at, created_at
      `,
      [id, tokenHash, expiresAt],
    );
    return rows[0] ?? null;
  }

  async recordActivity(
    params: RecordActivityParams,
    tx?: Queryable,
  ): Promise<OrganizationActivityLogEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<OrganizationActivityLogEntity>(
      `
      INSERT INTO organization_activity_logs (
        organization_id, actor_user_id, action, target_type, target_id,
        metadata, ip_address, user_agent
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::inet, $8)
      RETURNING id, organization_id, actor_user_id, action, target_type, target_id,
        metadata, host(ip_address) AS ip_address, user_agent, created_at
      `,
      [
        params.organizationId,
        params.actorUserId,
        params.action,
        params.targetType ?? null,
        params.targetId ?? null,
        JSON.stringify(params.metadata ?? {}),
        params.ipAddress ?? null,
        params.userAgent ?? null,
      ],
    );
    return rows[0]!;
  }

  async listActivity(
    params: FindActivityParams,
    tx?: Queryable,
  ): Promise<PaginatedActivityLogs> {
    const runner = tx ?? this.db;
    const offset = (params.page - 1) * params.limit;
    const actionFilter = params.action ?? null;
    const actorFilter = params.actorId ?? null;

    const countRes = await runner.query<{ count: string }>(
      `
      SELECT COUNT(*)::text AS count
      FROM organization_activity_logs l
      WHERE l.organization_id = $1
        AND ($2::text IS NULL OR l.action = $2)
        AND ($3::uuid IS NULL OR l.actor_user_id = $3)
      `,
      [params.organizationId, actionFilter, actorFilter],
    );
    const total = Number.parseInt(countRes.rows[0]?.count ?? "0", 10);

    const dataRes = await runner.query<OrganizationActivityLogWithActor>(
      `
      SELECT
        l.id, l.organization_id, l.actor_user_id, l.action, l.target_type, l.target_id,
        l.metadata, host(l.ip_address) AS ip_address, l.user_agent, l.created_at,
        u.email AS actor_email, u.name AS actor_name
      FROM organization_activity_logs l
      LEFT JOIN users u ON u.id = l.actor_user_id
      WHERE l.organization_id = $1
        AND ($2::text IS NULL OR l.action = $2)
        AND ($3::uuid IS NULL OR l.actor_user_id = $3)
      ORDER BY l.created_at DESC
      LIMIT $4 OFFSET $5
      `,
      [params.organizationId, actionFilter, actorFilter, params.limit, offset],
    );

    return {
      items: dataRes.rows,
      total,
      page: params.page,
      limit: params.limit,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    };
  }
}
