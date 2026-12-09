import { describe, expect, it } from "vitest";
import { ESTADO_KEYS, requirementsForVisit } from "../shared/workflow";
import { evaluateTransition, normalizeFiles } from "./workflow-service";

describe("contrato backend del flujo v2", () => {
  it("mantiene exactamente los 15 estados definitivos", () => {
    expect(ESTADO_KEYS).toHaveLength(15);
    expect(ESTADO_KEYS).toEqual([
      "recibido", "visita_programada", "visitado", "evidencias_completas", "en_dibujo",
      "plano_listo", "en_revision", "en_correccion", "aprobado_interno", "entregado",
      "con_observaciones_cliente", "aprobado_cliente", "facturado", "anulado", "visita_fallida",
    ]);
  });

  it("aplica requisitos por tipo de visita y cliente", () => {
    expect(requirementsForVisit("Drone")).toEqual(["fotografias", "croquis", "informe"]);
    expect(requirementsForVisit("Survey")).toContain("plano_pdf");
    expect(requirementsForVisit("TSS Nuevo", "WOM")).toContain("fotomontaje");
    expect(requirementsForVisit("TSS Nuevo", "WOM")).toHaveLength(6);
  });

  it("bloquea evidencias incompletas y permite avanzar con el expediente completo", () => {
    const base = { state: "visitado" as const, role: "terreno" as const, visitType: "TSS Nuevo" as const, client: "WOM" };
    expect(evaluateTransition("completar_evidencias", { ...base, files: normalizeFiles(["fotografias", "informe"]) })).toMatchObject({ ok: false });
    expect(evaluateTransition("completar_evidencias", { ...base, files: normalizeFiles(["fotografias", "croquis", "informe"]) })).toMatchObject({ ok: true, to: "evidencias_completas" });
  });

  it("mantiene el destino explícito de las correcciones", () => {
    expect(evaluateTransition("observar", { state: "en_revision", role: "revisor", visitType: "Survey", files: ["fotografias"] })).toMatchObject({ ok: true, to: "en_correccion" });
    expect(evaluateTransition("corregir", { state: "en_correccion", role: "dibujante", visitType: "Survey", files: [] })).toMatchObject({ ok: true, to: "en_revision" });
  });

  it("bloquea facturación sin aprobación del cliente o monto", () => {
    const context = { state: "aprobado_cliente" as const, role: "jefe" as const, visitType: "Survey" as const, files: [], clientApproved: false, amount: 1000 };
    expect(evaluateTransition("facturar", context)).toMatchObject({ ok: false });
    expect(evaluateTransition("facturar", { ...context, clientApproved: true, amount: 0 })).toMatchObject({ ok: false });
    expect(evaluateTransition("facturar", { ...context, clientApproved: true })).toMatchObject({ ok: true, to: "facturado" });
  });

  it("exige zona y tarifa para facturar una visita fallida", () => {
    const context = { state: "visita_fallida" as const, role: "jefe" as const, visitType: "Drone" as const, files: [] };
    expect(evaluateTransition("facturar_visita_fallida", context)).toMatchObject({ ok: false });
    expect(evaluateTransition("facturar_visita_fallida", { ...context, zone: "Centro", failureTariff: 25000 })).toMatchObject({ ok: true, to: "facturado" });
  });
});
