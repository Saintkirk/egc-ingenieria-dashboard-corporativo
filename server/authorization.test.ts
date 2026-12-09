import { describe, expect, it } from "vitest";
import { AuthorizationError, assertActiveUser, assertSiteAccess, canAccessSite, canManageBilling, canManageUsers, sanitizeSiteForRole, toTRPCForbidden } from "./authorization";

const site = { id: 10, teamId: 4, assignedUserId: 20, assignedDrafterId: 30, montoFacturar: 150000 };

describe("RBAC y aislamiento por objeto", () => {
  it("rechaza IDOR de terreno fuera de su equipo", () => {
    expect(canAccessSite({ id: 11, role: "terreno", teamId: 9 }, site)).toBe(false);
    expect(() => assertSiteAccess({ id: 11, role: "terreno", teamId: 9 }, site)).toThrow(AuthorizationError);
  });

  it("rechaza IDOR de contratista y permite solo su asignación", () => {
    expect(canAccessSite({ id: 21, role: "contratista" }, site)).toBe(false);
    expect(canAccessSite({ id: 20, role: "contratista" }, site)).toBe(true);
  });

  it("restringe dibujante a la asignación de dibujo", () => {
    expect(canAccessSite({ id: 31, role: "dibujante" }, site)).toBe(false);
    expect(canAccessSite({ id: 30, role: "dibujante" }, site)).toBe(true);
  });

  it("oculta monto_facturar a todos salvo jefe", () => {
    expect(sanitizeSiteForRole({ id: 40, role: "revisor" }, site)).not.toHaveProperty("montoFacturar");
    expect(sanitizeSiteForRole({ id: 1, role: "jefe" }, site)).toHaveProperty("montoFacturar", 150000);
  });

  it("rechaza usuario desactivado aunque tenga asignación", () => {
    expect(canAccessSite({ id: 20, role: "contratista", active: false }, site)).toBe(false);
    expect(() => assertSiteAccess({ id: 20, role: "contratista", active: false }, site)).toThrow("desactivado");
  });

  it("mantiene la gestión sensible exclusiva del jefe", () => {
    expect(canManageBilling({ id: 1, role: "jefe" })).toBe(true);
    expect(canManageUsers({ id: 1, role: "jefe" })).toBe(true);
    expect(canManageBilling({ id: 2, role: "revisor" })).toBe(false);
    expect(canManageUsers({ id: 2, role: "revisor", active: false })).toBe(false);
    expect(() => assertActiveUser({ id: 1, role: "jefe", active: true })).not.toThrow();
  });

  it("traduce una denegación de objeto a FORBIDDEN de tRPC", () => {
    expect(() => toTRPCForbidden(new AuthorizationError("IDOR"))).toThrow("IDOR");
  });
});
