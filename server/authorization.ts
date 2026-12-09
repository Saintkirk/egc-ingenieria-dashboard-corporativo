import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { WorkflowRole } from "../shared/workflow";

export const workflowRoleSchema = z.enum(["jefe", "revisor", "terreno", "contratista", "dibujante"]);
export const observationDestinationSchema = z.enum(["dibujante", "terreno", "revisor"]);
export const siteIdSchema = z.coerce.number().int().positive();

export type AuthorizationUser = {
  id: number;
  role: WorkflowRole;
  active?: boolean;
  teamId?: number | null;
};

export type AuthorizableSite = {
  id: number;
  teamId?: number | null;
  assignedUserId?: number | null;
  assignedDrafterId?: number | null;
  montoFacturar?: number | null;
};

export class AuthorizationError extends Error {
  readonly code = "FORBIDDEN" as const;
  readonly status = 403 as const;
}

export function assertActiveUser(user: AuthorizationUser): void {
  if (user.active === false) throw new AuthorizationError("El usuario está desactivado.");
}

export function canAccessSite(user: AuthorizationUser, site: AuthorizableSite): boolean {
  if (user.active === false) return false;
  if (user.role === "jefe" || user.role === "revisor") return true;
  if (user.role === "terreno") return user.teamId != null && site.teamId === user.teamId;
  if (user.role === "contratista") return site.assignedUserId === user.id;
  if (user.role === "dibujante") return site.assignedDrafterId === user.id;
  return false;
}

export function assertSiteAccess(user: AuthorizationUser, site: AuthorizableSite): void {
  assertActiveUser(user);
  if (!canAccessSite(user, site)) throw new AuthorizationError("No tienes acceso a este sitio.");
}

export function canManageBilling(user: AuthorizationUser): boolean {
  return user.active !== false && user.role === "jefe";
}

export function canManageUsers(user: AuthorizationUser): boolean {
  return canManageBilling(user);
}

export function sanitizeSiteForRole<T extends AuthorizableSite>(user: AuthorizationUser, site: T): Omit<T, "montoFacturar"> & { montoFacturar?: number | null } {
  if (user.role === "jefe") return site;
  const { montoFacturar: _hidden, ...safeSite } = site;
  return safeSite;
}

export function toTRPCForbidden(error: unknown): never {
  if (error instanceof AuthorizationError) {
    throw new TRPCError({ code: "FORBIDDEN", message: error.message });
  }
  throw error;
}
