import { Router } from "express";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { billing, deliveries, fileTypes, reviews, siteFiles, siteHistory, sites, visitFailureTariffs, visitTypeRequirements, visits } from "../drizzle/schema";
import { ESTADO_KEYS, ESTADO_LABELS, STATE_INDEX, VISIT_TYPES, VISIT_TYPE_KEYS, normalizeVisitType, projectedDeadline, stateKey, type VisitType, type VisitTypeKey, type WorkflowAction, type WorkflowRole } from "../shared/workflow";
import { actionsFor, evaluateTransition, normalizeFiles } from "./workflow-service";

export const ESTADOS = ESTADO_LABELS;
const stateIndex = new Map<string, number>(ESTADOS.map((estado, index) => [ESTADO_KEYS[index], index]));
stateIndex.set("informe_cargado", 3);
stateIndex.set("aprobado", 8);
stateIndex.set("con_observaciones_del_cliente", 10);
stateIndex.set("aprobado_por_el_cliente", 11);
const ACTORES: Record<string, string> = { jefe: "Jefe de área", terreno: "Equipo A", dibujante: "Dibujante 2", revisor: "Revisor" };
const fileKinds = ["fotografias", "croquis", "informe", "plano", "fotomontaje"] as const;
type Role = WorkflowRole;

const seedSites = [
  { codigoSubtel: "0412", nombre: "Cerro Alegre", cliente: "WOM", nemonico: "0412", alternativa: "A", intento: 1, tipo: "TSS Nuevo", comuna: "Valparaíso · Valparaíso", latitud: -33.0458, longitud: -71.6197, elevacion: 118, visitaProgramada: "2026-11-28", plazo: "28-11-2026", estado: "visita_programada", equipo: "Equipo A", responsable: "Equipo A", atraso: 0 },
  { codigoSubtel: "0388", nombre: "Lomas Norte", cliente: "WOM", nemonico: "0388", alternativa: "A", intento: 1, tipo: "TSS Nuevo", comuna: "Quilicura · Metropolitana", latitud: -33.3662, longitud: -70.7351, elevacion: 612, visitaProgramada: "2026-11-27", plazo: "25-11-2026", estado: "en_revision", equipo: "Equipo A", responsable: "Revisor", dibujante: "Dibujante 2", atraso: 1 },
  { codigoSubtel: "0431", nombre: "Valle Sur", cliente: "Entel", nemonico: "0431", alternativa: "A", intento: 1, tipo: "Survey", comuna: "Maipú · Metropolitana", latitud: -33.5104, longitud: -70.7528, elevacion: 486, visitaProgramada: "2026-11-30", plazo: "30-11-2026", estado: "en_dibujo", equipo: "Equipo B", responsable: "Dibujante 2", dibujante: "Dibujante 2", atraso: 0 },
  { codigoSubtel: "0377", nombre: "Pampa Alta", cliente: "WOM", nemonico: "0377", alternativa: "A", intento: 1, tipo: "LVES", comuna: "Calama · Antofagasta", latitud: -22.4544, longitud: -68.9294, elevacion: 2260, visitaProgramada: "2026-11-26", plazo: "24-11-2026", estado: "visitado", equipo: "Equipo A", responsable: "Equipo A", atraso: 1 },
  { codigoSubtel: "0420", nombre: "Santa Rosa", cliente: "Entel", nemonico: "0420", alternativa: "A", intento: 1, tipo: "Drone", comuna: "La Granja · Metropolitana", latitud: -33.5319, longitud: -70.6287, elevacion: 570, visitaProgramada: "2026-12-02", plazo: "02-12-2026", estado: "recibido", equipo: "Equipo A", responsable: "Jefe de área", atraso: 0 },
];

const catalog = [
  ["fotografias", "Fotografías de terreno", ["image/jpeg", "image/png"]],
  ["croquis", "Croquis de terreno", ["image/jpeg", "image/png", "application/pdf"]],
  ["informe", "Informe de visita", ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/pdf"]],
  ["plano_dwg", "Plano de negociación DWG", ["application/acad", "application/octet-stream"]],
  ["plano_pdf", "Plano de negociación PDF", ["application/pdf"]],
  ["fotomontaje", "Fotomontaje PDF", ["application/pdf"]],
] as const;

async function ensureStructuredData(db: any) {
  const existingTypes = await db.select({ id: fileTypes.id }).from(fileTypes).limit(1);
  if (!existingTypes.length) {
    await db.insert(fileTypes).values(catalog.map(([key, label, mimeTypes]) => ({ key, label, mimeTypes })));
  }
  const existingRequirements = await db.select({ id: visitTypeRequirements.id }).from(visitTypeRequirements).limit(1);
  if (!existingRequirements.length) {
    const requirements = VISIT_TYPES.flatMap(type => {
      const base = [["fotografias", "evidencias"], ["croquis", "evidencias"], ["informe", "evidencias"]] as const;
      const drawing = type === "TSS Nuevo" || type === "Survey" ? [["plano_dwg", "dibujo"], ["plano_pdf", "dibujo"]] as const : [];
      const montage = type === "TSS Nuevo" ? [["fotomontaje", "revision"]] as const : [];
      return [...base, ...drawing, ...montage].map(([fileType, stage]) => ({ visitType: type, fileType, stage, mandatory: 1 }));
    });
    await db.insert(visitTypeRequirements).values(requirements);
  }
  const rows = await db.select({ id: sites.id, equipo: sites.equipo, visitaProgramada: sites.visitaProgramada, plazo: sites.plazo, estado: sites.estado, responsable: sites.responsable }).from(sites);
  for (const site of rows) {
    const currentVisits = await db.select({ id: visits.id }).from(visits).where(eq(visits.siteId, site.id)).limit(1);
    if (!currentVisits.length) {
      const scheduled = site.visitaProgramada || "2026-12-05";
      const completed = (stateIndex.get(site.estado) ?? 0) >= 2 ? scheduled : null;
      await db.insert(visits).values({
        siteId: site.id,
        team: site.equipo,
        scheduledDate: scheduled,
        completedDate: completed,
        result: (stateIndex.get(site.estado) ?? 0) >= 2 ? "completed" : "pending",
        calculatedDeadline: completed ? projectedDeadline(completed) : projectedDeadline(scheduled),
        createdBy: site.responsable || ACTORES.jefe,
      });
    }
  }
}

async function migrateLegacyDemoAssignees(db: any) {
  const rows = await db.select({ id: sites.id, equipo: sites.equipo, responsable: sites.responsable }).from(sites);
  for (const site of rows) {
    if (site.equipo !== "Contratista 1" && site.responsable !== "Contratista 1") continue;
    const team = site.equipo === "Contratista 1" ? ACTORES.terreno : site.equipo;
    const responsible = site.responsable === "Contratista 1" ? team : site.responsable;
    await db.update(sites).set({ equipo: team, responsable: responsible, updatedAt: new Date() }).where(eq(sites.id, site.id));

    const visitsForSite = await db.select().from(visits).where(eq(visits.siteId, site.id));
    for (const visit of visitsForSite) {
      const changes = {
        ...(visit.team === "Contratista 1" ? { team } : {}),
        ...(visit.createdBy === "Contratista 1" ? { createdBy: team } : {}),
      };
      if (Object.keys(changes).length) await db.update(visits).set({ ...changes, updatedAt: new Date() }).where(eq(visits.id, visit.id));
    }

    const history = await db.select().from(siteHistory).where(eq(siteHistory.siteId, site.id));
    for (const event of history) {
      const actor = event.actor === "Contratista 1" ? team : event.actor;
      const comentario = event.comentario?.replaceAll("Contratista 1", team) ?? event.comentario;
      const role = event.rol === "contratista" ? "terreno" : event.rol;
      if (actor !== event.actor || comentario !== event.comentario || role !== event.rol) {
        await db.update(siteHistory).set({ actor, comentario, rol: role }).where(eq(siteHistory.id, event.id));
      }
    }

  }
}

async function ensureSeed() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const existing = await db.select({ id: sites.id }).from(sites).limit(1);
  if (existing.length) {
    // Backfill seguro para bases creadas antes de incorporar geolocalización.
    for (const seed of seedSites) {
      const current = await db.select().from(sites).where(eq(sites.codigoSubtel, seed.codigoSubtel)).limit(1);
      if (current[0] && (!current[0].latitud || current[0].latitud === 0)) {
        await db.update(sites).set({ latitud: seed.latitud, longitud: seed.longitud, elevacion: seed.elevacion, visitaProgramada: seed.visitaProgramada }).where(eq(sites.id, current[0].id));
      }
    }
    await migrateLegacyDemoAssignees(db);
    await ensureStructuredData(db);
    return db;
  }
  for (const seed of seedSites) {
    const [created] = await db.insert(sites).values(seed).$returningId();
    const id = Number(created.id);
    const state = stateIndex.get(seed.estado) ?? 0;
    const files = state >= 3 ? ["fotografias", "croquis", "informe"] : [];
    if (state >= 4) files.push("plano");
    if (files.length) await db.insert(siteFiles).values(files.map(tipo => ({ siteId: id, tipo, nombre: `${tipo}-${seed.codigoSubtel}-v1.pdf`, url: `demo://egc/${seed.codigoSubtel}/${tipo}/v1`, version: 1, registradoPor: ACTORES[seed.equipo === "Equipo A" ? "terreno" : "jefe"] ?? "Jefe de área" })));
    await db.insert(siteHistory).values({ siteId: id, estadoNuevo: seed.estado, accion: "seed", rol: "jefe", actor: "Sistema demo", comentario: "Registro ficticio inicial" });
  }
  await ensureStructuredData(db);
  return db;
}

const fileMap = (files: Array<typeof siteFiles.$inferSelect>) => files.reduce<Record<string, boolean>>((out, file) => { out[file.tipo] = true; return out; }, {});
async function siteDto(db: any, site: typeof sites.$inferSelect) {
  const files = await db.select().from(siteFiles).where(eq(siteFiles.siteId, site.id));
  const history = await db.select().from(siteHistory).where(eq(siteHistory.siteId, site.id)).orderBy(desc(siteHistory.createdAt));
  const siteVisits = await db.select().from(visits).where(eq(visits.siteId, site.id)).orderBy(desc(visits.createdAt));
  const siteReviews = await db.select().from(reviews).where(eq(reviews.siteId, site.id)).orderBy(desc(reviews.createdAt));
  const siteDeliveries = await db.select().from(deliveries).where(eq(deliveries.siteId, site.id)).orderBy(desc(deliveries.createdAt));
  const siteBilling = await db.select().from(billing).where(eq(billing.siteId, site.id)).orderBy(desc(billing.createdAt));
  const index = stateIndex.get(site.estado) ?? 0;
  return {
    id: site.codigoSubtel, dbId: site.id, nombre: site.nombre, cliente: site.cliente, nemonico: site.nemonico, alternativa: site.alternativa, intento: site.intento, tipo: site.tipo, comuna: site.comuna, plazo: site.plazo,
    latitud: site.latitud, longitud: site.longitud, elevacion: site.elevacion, visitaProgramada: site.visitaProgramada ?? site.plazo,
    estado: index, equipo: site.equipo, responsable: site.responsable, dibujante: site.dibujante ?? null, atraso: Boolean(site.atraso), observacion: site.observacion ?? null,
    revision: site.revisionResultado ? { resultado: site.revisionResultado, fecha: site.updatedAt } : null,
    evidencias: fileMap(files), archivos: files, historial: history.reverse().map((item: any) => ({ fecha: item.createdAt, texto: item.comentario || item.accion, estado: stateIndex.get(item.estadoNuevo) ?? null })),
    visita: siteVisits[0] ?? null,
    visitas: siteVisits,
    revisiones: siteReviews,
    entregas: siteDeliveries,
    facturacion: siteBilling[0] ?? null,
    montoFacturar: site.montoAdjudicado ?? siteBilling[0]?.amount ?? null,
    observacionDestino: index === 7 ? (site.responsable === site.dibujante ? "dibujante" : "terreno") : null,
  };
}

const siteByCode = async (db: any, code: string) => { const rows = await db.select().from(sites).where(eq(sites.codigoSubtel, code)).limit(1); return rows[0]; };
function own(role: Role, site: typeof sites.$inferSelect) {
  if (role === "terreno") return site.equipo === ACTORES.terreno;
  if (role === "dibujante") return site.dibujante === ACTORES.dibujante;
  return true;
}
function requirements(db: any, siteId: number) { return db.select().from(siteFiles).where(eq(siteFiles.siteId, siteId)); }

const actionKeys: Record<string, WorkflowAction> = {
  programar: "programar", visita: "visita", informe: "completar_evidencias", dibujante: "asignar_dibujante",
  plano: "enlazar_plano", enviar_revision: "enviar_revision", enviar_revision_directa: "enviar_revision",
  corregir: "corregir", observar: "observar", aprobar: "aprobar_interno", entregar: "entregar",
  observacion_cliente: "observacion_cliente", aprobar_cliente: "aprobar_cliente",
  derivar_observacion_cliente: "derivar_observacion_cliente", facturar: "facturar", anular: "anular",
  anular_programado: "anular", visita_fallida: "visita_fallida", visita_fallida_visitado: "visita_fallida",
  facturar_fallida: "facturar_visita_fallida",
};

async function transition(code: string, action: string, role: Role, comment = "", destination?: string, amount?: number) {
  const db = await ensureSeed(); const site = await siteByCode(db, code); if (!site) return { ok: false, error: "Sitio inexistente." };
  if (!own(role, site)) return { ok: false, error: role === "terreno" ? `El sitio pertenece a ${site.equipo}, no a tu equipo.` : "El sitio no está asignado a ti." };
  const files = await requirements(db, site.id); const normalizedFiles = normalizeFiles(files.map((file: any) => file.tipo));
  const current = stateIndex.get(site.estado) ?? 0;
  const workflowAction = actionKeys[action];
  const currentState = stateKey(site.estado) ?? ESTADO_KEYS[current];
  if (!workflowAction || !currentState) return { ok: false, error: "Acción o estado no reconocido." };
  const actionComment = comment.trim() || (action === "derivar_observacion_cliente" ? String(site.observacion || "").trim() : "");
  const tariff = Number(amount ?? site.montoAdjudicado ?? 0);
  const decision = evaluateTransition(workflowAction, {
    state: currentState, role, visitType: site.tipo as VisitType, client: site.cliente, files: normalizedFiles,
    amount: tariff, clientApproved: currentState === "aprobado_cliente", zone: site.zonaChile || site.comuna,
    failureTariff: tariff, comment: actionComment,
    observationDestination: destination,
  });
  if (!decision.ok) return decision;
  if (["observar", "observacion_cliente", "derivar_observacion_cliente", "anular", "anular_programado", "visita_fallida", "visita_fallida_visitado"].includes(action) && !actionComment) return { ok: false, error: "Esta acción requiere un comentario o motivo." };
  if (action === "observar") return { ok: false, error: "Las revisiones deben registrarse mediante /review." };
  const next = decision.to;
  let responsable = ACTORES[role];
  if (action === "dibujante") site.dibujante = ACTORES.dibujante;
  if (action === "corregir") responsable = "Revisor";
  if (action === "aprobar" || action === "aprobar_cliente" || action === "facturar" || action === "facturar_fallida") responsable = ACTORES.jefe;
  if (action === "entregar" || action === "observacion_cliente" || action === "derivar_observacion_cliente") responsable = action === "derivar_observacion_cliente" ? (destination === "dibujante" ? (site.dibujante || ACTORES.dibujante) : site.equipo) : "Revisor";
  if (action === "observar") responsable = destination === "dibujante" ? (site.dibujante || ACTORES.dibujante) : site.equipo;
  if (action === "visita_fallida" || action === "visita_fallida_visitado") site.motivoVisitaFallida = actionComment;
  if (action === "anular" || action === "anular_programado") site.motivoAnulacion = actionComment;
  if (action === "derivar_observacion_cliente") site.observacion = actionComment || site.observacion;
  if (action === "aprobar_cliente") site.observacion = null;
  if (["facturar", "facturar_fallida"].includes(action)) site.montoAdjudicado = tariff;

  if (action === "programar") {
    const scheduled = site.visitaProgramada || new Date().toISOString().slice(0, 10);
    const visit = (await db.select().from(visits).where(eq(visits.siteId, site.id)).orderBy(desc(visits.createdAt)).limit(1))[0];
    if (visit) await db.update(visits).set({ team: site.equipo, scheduledDate: scheduled, result: "pending", completedDate: null, calculatedDeadline: projectedDeadline(scheduled), updatedAt: new Date() }).where(eq(visits.id, visit.id));
    else await db.insert(visits).values({ siteId: site.id, team: site.equipo, scheduledDate: scheduled, calculatedDeadline: projectedDeadline(scheduled), createdBy: ACTORES.jefe });
  }
  if (action === "visita" || action === "visita_fallida" || action === "visita_fallida_visitado") {
    const visit = (await db.select().from(visits).where(eq(visits.siteId, site.id)).orderBy(desc(visits.createdAt)).limit(1))[0];
    if (!visit) return { ok: false, error: "El sitio no tiene visita programada; solicita al Jefe que programe o reagende." };
    const date = new Date().toISOString().slice(0, 10);
    await db.update(visits).set({ completedDate: date, result: action === "visita" ? "completed" : "failed", failureReason: action === "visita" ? null : comment, calculatedDeadline: projectedDeadline(date), updatedAt: new Date() }).where(eq(visits.id, visit.id));
  }
  if (action === "entregar") {
    const previous = await db.select({ number: deliveries.number }).from(deliveries).where(eq(deliveries.siteId, site.id)).orderBy(desc(deliveries.number)).limit(1);
    const number = (previous[0]?.number || 0) + 1;
    await db.insert(deliveries).values({ siteId: site.id, number, channel: "plataforma", sentBy: ACTORES[role], clientResult: "pending", registeredBy: ACTORES[role] });
  }
  if (["observacion_cliente", "aprobar_cliente"].includes(action)) {
    const last = (await db.select().from(deliveries).where(eq(deliveries.siteId, site.id)).orderBy(desc(deliveries.createdAt)).limit(1))[0];
    if (last) await db.update(deliveries).set({ clientResult: action === "aprobar_cliente" ? "approved" : "observed", comment: actionComment || null }).where(eq(deliveries.id, last.id));
    site.observacion = action === "observacion_cliente" ? actionComment : null;
  }
  if (["facturar", "facturar_fallida"].includes(action)) {
    await db.insert(billing).values({ siteId: site.id, amount: tariff, currency: site.moneda || "CLP", type: action === "facturar_fallida" ? "visita_fallida" : "normal", status: "billed", billedBy: ACTORES[role], billedAt: new Date(), comment: actionComment || null });
  }
  await db.update(sites).set({ estado: next, responsable, dibujante: site.dibujante, observacion: site.observacion, montoAdjudicado: site.montoAdjudicado, motivoVisitaFallida: site.motivoVisitaFallida, motivoAnulacion: site.motivoAnulacion, updatedAt: new Date() }).where(eq(sites.id, site.id));
  await db.insert(siteHistory).values({ siteId: site.id, estadoAnterior: site.estado, estadoNuevo: next, accion: action, rol: role, actor: ACTORES[role], comentario: actionComment || `Acción ${action} ejecutada` });
  return { ok: true, sitio: await siteDto(db, (await siteByCode(db, code))!) };
}

const normalizeUpper = (value: unknown) => String(value ?? "").trim().replace(/\s+/g, " ").toUpperCase();

function isValidIsoDate(value: string): boolean {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

export type ValidatedDemoSitePayload = {
  id: string;
  nombre: string;
  cliente: "Entel" | "WOM";
  nemonico: string;
  alternativa: string;
  intento: number;
  tipo: VisitType;
  comuna: string;
  equipo: "Equipo A" | "Equipo B";
  plazoIso: string;
  plazoDisplay: string;
  latitud: number;
  longitud: number;
  elevacion: number;
};

export function validateCreateDemoSitePayload(
  body: Record<string, unknown> | null | undefined,
): { ok: true; data: ValidatedDemoSitePayload } | { ok: false; error: string } {
  const raw = body ?? {};
  const id = String(raw.id ?? "").trim();
  const nombre = String(raw.nombre ?? "").trim();
  const clienteNorm = normalizeUpper(raw.cliente ?? "Entel");
  if (!["ENTEL", "WOM"].includes(clienteNorm)) {
    return { ok: false, error: "El cliente debe ser Entel o WOM." };
  }
  const cliente: "Entel" | "WOM" = clienteNorm === "ENTEL" ? "Entel" : "WOM";

  const equipoNorm = normalizeUpper(raw.equipo ?? "Equipo A");
  if (!["EQUIPO A", "EQUIPO B"].includes(equipoNorm)) {
    return { ok: false, error: "El equipo debe ser Equipo A o Equipo B." };
  }
  const equipo: "Equipo A" | "Equipo B" = equipoNorm === "EQUIPO A" ? "Equipo A" : "Equipo B";

  if (!/^\d{4}$/.test(id) || !nombre) {
    return { ok: false, error: "Código de cuatro dígitos y nombre son obligatorios." };
  }

  const plazoIso = String(raw.plazo || "2026-12-05").trim();
  if (!isValidIsoDate(plazoIso)) {
    return { ok: false, error: "El plazo debe tener formato AAAA-MM-DD válido." };
  }
  const [yyyy, mm, dd] = plazoIso.split("-");

  const nemonico = normalizeUpper(raw.nemonico ?? id);
  const alternativa = normalizeUpper(raw.alternativa ?? "A");
  const intento = Number(raw.intento ?? 1);
  if (!nemonico || !alternativa || !Number.isInteger(intento) || intento < 1) {
    return { ok: false, error: "Nemónico, alternativa e intento positivo son obligatorios." };
  }

  const rawTipo = String(raw.tipo ?? "TSS Nuevo").trim();
  const isValidTipo = (VISIT_TYPES as readonly string[]).includes(rawTipo)
    || (VISIT_TYPE_KEYS as readonly string[]).includes(rawTipo);
  if (!isValidTipo) {
    return { ok: false, error: "El tipo de visita debe ser TSS Nuevo, Survey, LVES o Drone." };
  }
  const tipo = normalizeVisitType(rawTipo as VisitType | VisitTypeKey);
  const comuna = String(raw.comuna ?? "Puente Alto · Metropolitana").trim() || "Puente Alto · Metropolitana";
  const rawLat = raw.latitud == null || raw.latitud === "" ? -33.6117 : Number(raw.latitud);
  const rawLng = raw.longitud == null || raw.longitud === "" ? -70.5758 : Number(raw.longitud);
  const rawElev = raw.elevacion == null || raw.elevacion === "" ? 570 : Number(raw.elevacion);
  if (!Number.isFinite(rawLat) || rawLat < -90 || rawLat > 90 || !Number.isFinite(rawLng) || rawLng < -180 || rawLng > 180) {
    return { ok: false, error: "Las coordenadas deben estar dentro de rangos geográficos válidos." };
  }

  return {
    ok: true,
    data: {
      id,
      nombre,
      cliente,
      nemonico,
      alternativa,
      intento,
      tipo,
      comuna,
      equipo,
      plazoIso,
      plazoDisplay: `${dd}-${mm}-${yyyy}`,
      latitud: Number(rawLat.toFixed(5)),
      longitud: Number(rawLng.toFixed(5)),
      elevacion: Number.isFinite(rawElev) && rawElev >= 0 ? Math.round(rawElev) : 570,
    },
  };
}

export const demoRouter = Router();
demoRouter.get("/snapshot", async (_req, res) => { try { const db = await ensureSeed(); const rows = await db.select().from(sites); res.json({ ok: true, sitios: await Promise.all(rows.map(site => siteDto(db, site))), source: "database" }); } catch (error) { res.status(503).json({ ok: false, error: String(error) }); } });
demoRouter.post("/sites", async (req, res) => {
  try {
    const validated = validateCreateDemoSitePayload(req.body);
    if (!validated.ok) return res.status(400).json(validated);
    const { id, nombre, cliente, nemonico, alternativa, intento, tipo, comuna, equipo, plazoIso, plazoDisplay, latitud, longitud, elevacion } = validated.data;
    const db = await ensureSeed();
    const duplicate = await db
      .select({ id: sites.id })
      .from(sites)
      .where(and(eq(sites.cliente, cliente), eq(sites.nemonico, nemonico), eq(sites.alternativa, alternativa), eq(sites.intento, intento)))
      .limit(1);
    if (duplicate.length) return res.status(409).json({ ok: false, error: "Ya existe esa identidad lógica (cliente, nemónico, alternativa e intento)." });
    const [created] = await db.insert(sites).values({
      codigoSubtel: id,
      nombre,
      cliente,
      nemonico,
      alternativa,
      intento,
      tipo,
      comuna,
      latitud,
      longitud,
      elevacion,
      plazo: plazoDisplay,
      visitaProgramada: plazoIso,
      estado: "recibido",
      equipo,
      responsable: "Jefe de área",
    }).$returningId();
    await db.insert(siteHistory).values({
      siteId: Number(created.id),
      estadoNuevo: "recibido",
      accion: "crear",
      rol: "jefe",
      actor: ACTORES.jefe,
      comentario: "Jefe registró la asignación",
    });
    res.status(201).json({ ok: true, sitio: await siteDto(db, (await siteByCode(db, id))!) });
  } catch (error) {
    res.status(500).json({ ok: false, error: String(error) });
  }
});
demoRouter.post("/sites/:code/files", async (req, res) => { try { const db = await ensureSeed(); const site = await siteByCode(db, req.params.code); const tipo = String(req.body.tipo || ""); if (!site || !fileKinds.includes(tipo as any)) return res.status(400).json({ ok: false, error: "Sitio o tipo de archivo inválido." }); const nombre = String(req.body.nombre || `${tipo}-${req.params.code}-v1`); await db.insert(siteFiles).values({ siteId: site.id, tipo, nombre, url: `demo://egc/${req.params.code}/${tipo}/v1`, version: 1, registradoPor: ACTORES[req.body.role as Role] || ACTORES.jefe }); res.status(201).json({ ok: true, sitio: await siteDto(db, (await siteByCode(db, req.params.code))!) }); } catch (error) { res.status(500).json({ ok: false, error: String(error) }); } });
demoRouter.post("/sites/:code/actions", async (req, res) => { try { const amount = req.body.amount == null ? undefined : Number(req.body.amount); const result = await transition(req.params.code, req.body.action, req.body.role, String(req.body.comment || ""), req.body.destination, amount); res.status(result.ok ? 200 : 409).json(result); } catch (error) { res.status(500).json({ ok: false, error: String(error) }); } });
demoRouter.post("/sites/:code/reschedule", async (req, res) => { try { const db = await ensureSeed(); const site = await siteByCode(db, req.params.code); const date = String(req.body.fecha || ""); if (!site) return res.status(404).json({ ok: false, error: "Sitio inexistente." }); if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ ok: false, error: "La fecha debe tener formato AAAA-MM-DD." }); await db.update(sites).set({ visitaProgramada: date, updatedAt: new Date() }).where(eq(sites.id, site.id)); await db.insert(siteHistory).values({ siteId: site.id, estadoAnterior: site.estado, estadoNuevo: site.estado, accion: "reagendar_visita", rol: "jefe", actor: ACTORES.jefe, comentario: `Visita reagendada para ${date}` }); res.json({ ok: true, sitio: await siteDto(db, (await siteByCode(db, req.params.code))!) }); } catch (error) { res.status(500).json({ ok: false, error: String(error) }); } });
demoRouter.post("/sites/:code/review", async (req, res) => {
  try {
    const db = await ensureSeed(); const site = await siteByCode(db, req.params.code);
    if (!site) return res.status(404).json({ ok: false, error: "Sitio inexistente." });
    if (req.body.role !== "revisor" || site.estado !== "en_revision") return res.status(409).json({ ok: false, error: "Solo el revisor puede dictaminar un sitio en revisión." });
    const approved = req.body.resultado === "aprobar";
    if (!approved && req.body.resultado !== "observar") return res.status(400).json({ ok: false, error: "Resultado de revisión no válido." });
    const comment = String(req.body.comment || "").trim();
    if (comment.length > 200) return res.status(400).json({ ok: false, error: "El comentario no puede superar los 200 caracteres." });
    if (!approved && !comment) return res.status(400).json({ ok: false, error: "La observación requiere un comentario." });
    const destination = String(req.body.destination || "");
    if (!approved && !["terreno", "dibujante"].includes(destination)) return res.status(400).json({ ok: false, error: "Selecciona un responsable con bandeja de corrección." });
    if (!approved && destination === "dibujante" && (!site.dibujante || !["TSS Nuevo", "Survey"].includes(site.tipo))) return res.status(409).json({ ok: false, error: "Este sitio no tiene un dibujante asignado para recibir la corrección." });
    const files = await requirements(db, site.id); const required = ["fotografias", "croquis", "informe", ...(site.tipo === "TSS Nuevo" || site.tipo === "Survey" ? ["plano"] : [])];
    if (!required.every(type => files.some((file: any) => file.tipo === type))) return res.status(409).json({ ok: false, error: "La revisión requiere los entregables del tipo de visita." });
    const next = approved ? "aprobado_interno" : "en_correccion";
    const returnTo = destination === "dibujante" ? "dibujante" : "terreno";
    const reviewerHistory = await db.select({ id: reviews.id }).from(reviews).where(eq(reviews.siteId, site.id));
    await db.insert(reviews).values({ siteId: site.id, round: reviewerHistory.length + 1, reviewer: ACTORES.revisor, result: approved ? "approved" : "observed", returnsTo: approved ? null : returnTo, comment: approved ? null : comment });
    await db.update(sites).set({ estado: next, revisionResultado: approved ? "aprobado" : "observado", observacion: approved ? null : comment, responsable: approved ? ACTORES.jefe : (destination === "dibujante" ? (site.dibujante || ACTORES.dibujante) : site.equipo), updatedAt: new Date() }).where(eq(sites.id, site.id));
    await db.insert(siteHistory).values({ siteId: site.id, estadoAnterior: site.estado, estadoNuevo: next, accion: approved ? "aprobar" : "observar", rol: "revisor", actor: ACTORES.revisor, comentario: approved ? "Revisor aprobó internamente" : comment });
    res.json({ ok: true, sitio: await siteDto(db, (await siteByCode(db, req.params.code))!) });
  } catch (error) { res.status(500).json({ ok: false, error: String(error) }); }
});
