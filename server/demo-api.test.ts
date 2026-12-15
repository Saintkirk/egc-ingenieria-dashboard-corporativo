import { describe, expect, it } from "vitest";
import { validateCreateDemoSitePayload } from "./demo-api";

describe("validación de creación de sitios en demo-api", () => {
  it("acepta códigos de 4 dígitos, fechas ISO válidas y normaliza cliente, nemónico y tipo", () => {
    const result = validateCreateDemoSitePayload({
      id: "0445",
      nombre: "Mirador Sur",
      cliente: "entel",
      nemonico: "mirador-sur",
      alternativa: "a",
      intento: 1,
      tipo: "survey",
      comuna: "Puente Alto · Metropolitana",
      equipo: "equipo b",
      plazo: "2026-12-18",
    });

    expect(result).toEqual({
      ok: true,
      data: {
        id: "0445",
        nombre: "Mirador Sur",
        cliente: "Entel",
        nemonico: "MIRADOR-SUR",
        alternativa: "A",
        intento: 1,
        tipo: "Survey",
        comuna: "Puente Alto · Metropolitana",
        equipo: "Equipo B",
        plazoIso: "2026-12-18",
        plazoDisplay: "18-12-2026",
        latitud: -33.6117,
        longitud: -70.5758,
        elevacion: 570,
        montoFacturar: null,
      },
    });
  });

  it("rechaza códigos, fechas, clientes, equipos, coordenadas o tipos de visita inválidos", () => {
    expect(validateCreateDemoSitePayload({ id: "445", nombre: "Sitio" })).toMatchObject({ ok: false });
    expect(validateCreateDemoSitePayload({ id: "0445", nombre: "Sitio", plazo: "2026-02-31" })).toMatchObject({ ok: false });
    expect(validateCreateDemoSitePayload({ id: "0445", nombre: "Sitio", plazo: "18-12-2026" })).toMatchObject({ ok: false });
    expect(validateCreateDemoSitePayload({ id: "0445", nombre: "Sitio", cliente: "Claro" })).toMatchObject({ ok: false });
    expect(validateCreateDemoSitePayload({ id: "0445", nombre: "Sitio", equipo: "Contratista 1" })).toMatchObject({ ok: false });
    expect(validateCreateDemoSitePayload({ id: "0445", nombre: "Sitio", tipo: "Levantamiento estructural" })).toMatchObject({ ok: false });
    expect(validateCreateDemoSitePayload({ id: "0445", nombre: "Sitio", intento: 0 })).toMatchObject({ ok: false });
    expect(validateCreateDemoSitePayload({ id: "0445", nombre: "Sitio", latitud: 120 })).toMatchObject({ ok: false });
  });
});
