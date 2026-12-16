import { describe, expect, it } from "vitest";
import { ESTADO_KEYS, projectedDeadline, requirementsForVisit, stateKey } from "../shared/workflow";
import { actionsFor, evaluateTransition, mustHaveComment, normalizeFiles, requiredFilesForAction } from "./workflow-service";

describe("contrato backend del flujo TIHV43", () => {
  it("mantiene exactamente los 15 estados definitivos y no permite saltos", () => {
    expect(ESTADO_KEYS).toHaveLength(15);
    expect(evaluateTransition("aprobar_interno", {
      state: "recibido", role: "revisor", visitType: "Survey", files: [],
    })).toMatchObject({ ok: false });
  });

  it("aplica requisitos a los cuatro tipos de visita", () => {
    expect(requirementsForVisit("TSS Nuevo", "WOM")).toEqual([
      "fotografias", "croquis", "informe", "plano_dwg", "plano_pdf", "fotomontaje",
    ]);
    expect(requirementsForVisit("survey", "Entel")).toEqual([
      "fotografias", "croquis", "informe", "plano_dwg", "plano_pdf",
    ]);
    expect(requirementsForVisit("lves", "WOM")).toEqual(["fotografias", "croquis", "informe"]);
    expect(requirementsForVisit("drone", "Entel")).toEqual(["fotografias", "croquis", "informe"]);
  });

  it("bloquea evidencias incompletas y valida duplicados de archivos", () => {
    const base = { state: "visitado" as const, role: "terreno" as const, visitType: "TSS Nuevo" as const, client: "WOM" };
    expect(normalizeFiles(["fotografias", "fotografias", "informe"])).toEqual(["fotografias", "informe"]);
    expect(evaluateTransition("completar_evidencias", { ...base, files: normalizeFiles(["fotografias", "informe"]) })).toMatchObject({ ok: false });
    expect(evaluateTransition("completar_evidencias", { ...base, files: normalizeFiles(["fotografias", "croquis", "informe"]) })).toMatchObject({ ok: true, to: "evidencias_completas" });
    expect(normalizeFiles(["plano"])).toEqual(["plano_dwg", "plano_pdf"]);
  });

  it("exige PN y FM al enviar un TSS WOM a revisión", () => {
    const context = { state: "evidencias_completas" as const, role: "jefe" as const, visitType: "TSS Nuevo" as const, client: "WOM" };
    expect(evaluateTransition("enviar_revision", { ...context, files: ["fotografias", "croquis", "informe"] })).toMatchObject({ ok: false });
    expect(evaluateTransition("enviar_revision", { ...context, files: ["fotografias", "croquis", "informe", "plano_dwg", "plano_pdf"] })).toMatchObject({ ok: true, to: "en_revision" });
  });

  it("mantiene el destino explícito de las correcciones y limita el comentario", () => {
    const base = { state: "en_revision" as const, role: "revisor" as const, visitType: "Survey" as const, files: normalizeFiles(["fotografias", "plano_pdf"]) };
    expect(evaluateTransition("observar", { ...base, comment: "Falta validar orientación", observationDestination: "terreno" })).toMatchObject({ ok: true, to: "en_correccion" });
    expect(evaluateTransition("observar", { ...base, comment: "x".repeat(201), observationDestination: "terreno" })).toMatchObject({ ok: false });
    expect(evaluateTransition("observar", { ...base, comment: "Falta validar orientación", observationDestination: "cliente" })).toMatchObject({ ok: false });
  });

  it("deriva observaciones del cliente a una bandeja operativa y reconoce estados antiguos", () => {
    const context = { state: "con_observaciones_cliente" as const, role: "revisor" as const, visitType: "Survey" as const, files: [], comment: "Actualizar coordenadas", observationDestination: "dibujante" };
    expect(evaluateTransition("derivar_observacion_cliente", context)).toMatchObject({ ok: true, to: "en_correccion" });
    expect(evaluateTransition("derivar_observacion_cliente", { ...context, observationDestination: "revisor" })).toMatchObject({ ok: false });
    expect(evaluateTransition("derivar_observacion_cliente", { ...context, comment: "" })).toMatchObject({ ok: false });
    expect(stateKey("con_observaciones_del_cliente")).toBe("con_observaciones_cliente");
    expect(stateKey("aprobado_por_el_cliente")).toBe("aprobado_cliente");
  });

  it("calcula el plazo como fecha realizada más siete días", () => {
    expect(projectedDeadline("2026-12-09")).toBe("2026-12-16");
    expect(projectedDeadline("2026-12-28")).toBe("2027-01-04");
  });

  it("bloquea facturación sin aprobación o monto_facturar positivo", () => {
    const context = { state: "aprobado_cliente" as const, role: "jefe" as const, visitType: "Survey" as const, files: [], amount: 1000, clientApproved: false };
    expect(evaluateTransition("facturar", context)).toMatchObject({ ok: false });
    expect(evaluateTransition("facturar", { ...context, clientApproved: true, amount: 0 })).toMatchObject({ ok: false });
    expect(evaluateTransition("facturar", { ...context, clientApproved: true, amount: Number.NaN })).toMatchObject({ ok: false });
    expect(evaluateTransition("facturar", { ...context, clientApproved: true, amount: undefined })).toMatchObject({ ok: false });
    expect(evaluateTransition("facturar", { ...context, clientApproved: true, amount: 1000 })).toMatchObject({ ok: true, to: "facturado" });
  });

  it("mantiene anulado como estado final sin acciones posteriores", () => {
    expect(evaluateTransition("programar", { state: "anulado", role: "jefe", visitType: "Drone", files: [] })).toMatchObject({ ok: false });
  });

  it("exige zona y tarifa para facturar una visita fallida", () => {
    const context = { state: "visita_fallida" as const, role: "jefe" as const, visitType: "Drone" as const, files: [] };
    expect(evaluateTransition("facturar_visita_fallida", context)).toMatchObject({ ok: false });
    expect(evaluateTransition("facturar_visita_fallida", { ...context, zone: "Centro", failureTariff: 25000 })).toMatchObject({ ok: true, to: "facturado" });
  });

  it("expone acciones y requisitos por etapa", () => {
    expect(actionsFor({ state: "visitado", role: "terreno", visitType: "tss_nuevo" })).toHaveLength(2);
    expect(requiredFilesForAction("completar_evidencias", "tss_nuevo", "WOM")).toEqual(["fotografias", "croquis", "informe"]);
    expect(requiredFilesForAction("enviar_revision", "survey", "Entel")).toContain("plano_pdf");
    expect(requiredFilesForAction("aprobar_interno", "lves", "WOM")).toEqual(["fotografias", "croquis", "informe"]);
    expect(requiredFilesForAction("entregar", "tss_nuevo", "WOM")).toContain("fotomontaje");
    expect(mustHaveComment("observar")).toBe(true);
    expect(mustHaveComment("derivar_observacion_cliente")).toBe(true);
    expect(mustHaveComment("aprobar_interno")).toBe(false);
  });

  it("bloquea la entrega si faltan evidencias obligatorias del tipo de visita", () => {
    const context = { state: "aprobado_interno" as const, role: "revisor" as const, visitType: "TSS Nuevo" as const, client: "WOM" };
    const files = normalizeFiles(["fotografias", "croquis", "informe", "plano_dwg", "plano_pdf"]);
    expect(evaluateTransition("entregar", { ...context, files })).toMatchObject({ ok: false });
    expect(evaluateTransition("entregar", { ...context, files: [...files, "fotomontaje"] })).toMatchObject({ ok: true, to: "entregado" });
  });
});

describe("nombre del primer estado", () => {
  it("se muestra como Asignado y conserva la clave interna recibido", async () => {
    const { ESTADO_LABELS, stateKey } = await import("../shared/workflow");
    expect(ESTADO_LABELS[0]).toBe("Asignado");
    expect(ESTADO_LABELS).not.toContain("Recibido");
    expect(stateKey("Asignado")).toBe("recibido");
    expect(stateKey("Recibido")).toBe("recibido"); // datos guardados con el nombre anterior
    expect(stateKey("recibido")).toBe("recibido");
  });
});
