import { Router, type Request } from "express";
import { and, desc, eq } from "drizzle-orm";
import { billing, deliveries, reviews, siteFiles, siteHistory, sites, visits } from "../drizzle/schema";
import { ESTADO_KEYS, ESTADO_LABELS, STATE_INDEX, projectedDeadline, stateKey, type VisitType, type WorkflowRole } from "../shared/workflow";
import { actionsFor, evaluateTransition, normalizeFiles } from "./workflow-service";
import { sdk } from "./_core/sdk";

const ACTORS: Record<WorkflowRole, string> = {
  jefe: "Jefe de área",
  terreno: "Equipo A",
  contratista: "Contratista 1",
  dibujante: "Dibujante 2",
  revisor: "Revisor",
};

function role(value: unknown): WorkflowRole {
  return value === "terreno" || value === "contratista" || value === "dibujante" || value === "revisor" ? value : "jefe";
}

function requestRole(req: Request): WorkflowRole {
  return role((req as Request & { workflowRole?: unknown }).workflowRole);
}

function visitType(value: string): VisitType {
  return value === "Survey" || value === "LVES" || value === "Drone" ? value : "TSS Nuevo";
}

function validDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function createReportRouter(getDatabase: () => Promise<any>) {
  const router = Router();

  router.use(async (req, res, next) => {
    try {
      const user = await sdk.authenticateRequest(req);
      if (user.active === 0) return res.status(403).json({ ok: false, error: "Usuario desactivado." });
      const workflowRole = user.role === "admin" ? "jefe" : user.role;
      if (!["jefe", "revisor", "terreno", "contratista", "dibujante"].includes(workflowRole)) {
        return res.status(403).json({ ok: false, error: "La sesión no tiene un rol operativo." });
      }
      (req as Request & { workflowRole?: unknown }).workflowRole = workflowRole;
      return next();
    } catch {
      return res.status(401).json({ ok: false, error: "Sesión requerida." });
    }
  });

  async function siteByCode(code: string) {
    const db = await getDatabase();
    const rows = await db.select().from(sites).where(eq(sites.codigoSubtel, code)).limit(1);
    return { db, site: rows[0] };
  }

  async function fileKeys(db: any, siteId: number) {
    const files = await db.select({ tipo: siteFiles.tipo }).from(siteFiles).where(eq(siteFiles.siteId, siteId));
    return normalizeFiles(files.map((file: { tipo: string }) => file.tipo));
  }

  router.get("/sites/:code/allowed-actions", async (req, res) => {
    try {
      const { db, site } = await siteByCode(req.params.code);
      if (!site) return res.status(404).json({ ok: false, error: "Sitio inexistente." });
      const current = stateKey(site.estado) ?? ESTADO_KEYS[Number(site.estado) || 0];
      if (!current) return res.status(409).json({ ok: false, error: "Estado del sitio no reconocido." });
      const result = actionsFor({ state: current, role: requestRole(req), visitType: visitType(site.tipo) });
      return res.json({ ok: true, estado: { key: current, label: ESTADO_LABELS[STATE_INDEX.get(current) ?? 0] }, acciones: result });
    } catch (error) {
      return res.status(503).json({ ok: false, error: String(error) });
    }
  });

  router.get("/sites/:code/timeline", async (req, res) => {
    try {
      const { db, site } = await siteByCode(req.params.code);
      if (!site) return res.status(404).json({ ok: false, error: "Sitio inexistente." });
      const timeline = await db.select().from(siteHistory).where(eq(siteHistory.siteId, site.id)).orderBy(desc(siteHistory.createdAt));
      return res.json({ ok: true, sitio: req.params.code, timeline });
    } catch (error) {
      return res.status(503).json({ ok: false, error: String(error) });
    }
  });

  router.post("/sites/:code/visits", async (req, res) => {
    try {
      const { db, site } = await siteByCode(req.params.code);
      if (!site) return res.status(404).json({ ok: false, error: "Sitio inexistente." });
      const action = String(req.body.action || "schedule");
      const actorRole = requestRole(req);
      const scheduledDate = String(req.body.scheduledDate || "");
      if ((action === "schedule" || action === "reschedule") && !validDate(scheduledDate)) return res.status(400).json({ ok: false, error: "La fecha debe tener formato AAAA-MM-DD." });
      const current = stateKey(site.estado) ?? ESTADO_KEYS[Number(site.estado) || 0];
      if (!current) return res.status(409).json({ ok: false, error: "Estado del sitio no reconocido." });
      const files = await fileKeys(db, site.id);
      if (action === "schedule" || action === "reschedule") {
        if (actorRole !== "jefe") return res.status(403).json({ ok: false, error: "Solo el jefe puede programar o reagendar." });
        const currentVisit = (await db.select().from(visits).where(eq(visits.siteId, site.id)).orderBy(desc(visits.createdAt)).limit(1))[0];
        if (currentVisit) {
          await db.update(visits).set({ scheduledDate, calculatedDeadline: projectedDeadline(scheduledDate), rescheduled: action === "reschedule" ? 1 : currentVisit.rescheduled, updatedAt: new Date() }).where(eq(visits.id, currentVisit.id));
        } else {
          await db.insert(visits).values({ siteId: site.id, team: site.equipo, scheduledDate, calculatedDeadline: projectedDeadline(scheduledDate), createdBy: ACTORS.jefe });
        }
        await db.update(sites).set({ visitaProgramada: scheduledDate, updatedAt: new Date() }).where(eq(sites.id, site.id));
        await db.insert(siteHistory).values({ siteId: site.id, estadoAnterior: site.estado, estadoNuevo: site.estado, accion: action === "reschedule" ? "reagendar_visita" : "programar_visita", rol: actorRole, actor: ACTORS[actorRole], comentario: `Visita ${action === "reschedule" ? "reagendada" : "programada"} para ${scheduledDate}` });
        return res.json({ ok: true, scheduledDate });
      }
      if (action === "complete" || action === "failed") {
        const workflowAction = action === "complete" ? "visita" : "visita_fallida";
        const decision = evaluateTransition(workflowAction, { state: current, role: actorRole, visitType: visitType(site.tipo), client: site.cliente, files, amount: site.montoAdjudicado, clientApproved: current === "aprobado_cliente", zone: site.zonaChile });
        if (!decision.ok) return res.status(409).json(decision);
        if (action === "failed" && !String(req.body.failureReason || "").trim()) return res.status(400).json({ ok: false, error: "La visita fallida requiere un motivo." });
        const currentVisit = (await db.select().from(visits).where(eq(visits.siteId, site.id)).orderBy(desc(visits.createdAt)).limit(1))[0];
        if (!currentVisit) return res.status(409).json({ ok: false, error: "El sitio no tiene una visita programada." });
        if (req.body.completedDate != null && !validDate(req.body.completedDate)) return res.status(400).json({ ok: false, error: "La fecha de realización debe tener formato AAAA-MM-DD." });
        const completedDate = validDate(req.body.completedDate) ? req.body.completedDate : currentVisit.scheduledDate;
        await db.update(visits).set({ completedDate, result: action === "complete" ? "completed" : "failed", failureReason: action === "failed" ? String(req.body.failureReason) : null, calculatedDeadline: projectedDeadline(completedDate), updatedAt: new Date() }).where(eq(visits.id, currentVisit.id));
        await db.update(sites).set({ estado: decision.to, responsable: ACTORS[actorRole], motivoVisitaFallida: action === "failed" ? String(req.body.failureReason) : null, updatedAt: new Date() }).where(eq(sites.id, site.id));
        await db.insert(siteHistory).values({ siteId: site.id, estadoAnterior: site.estado, estadoNuevo: decision.to, accion: workflowAction, rol: actorRole, actor: ACTORS[actorRole], comentario: action === "failed" ? String(req.body.failureReason) : "Visita realizada" });
        return res.json({ ok: true, from: decision.from, to: decision.to });
      }
      return res.status(400).json({ ok: false, error: "Acción de visita no válida." });
    } catch (error) {
      return res.status(503).json({ ok: false, error: String(error) });
    }
  });

  router.post("/sites/:code/deliveries", async (req, res) => {
    try {
      const { db, site } = await siteByCode(req.params.code);
      if (!site) return res.status(404).json({ ok: false, error: "Sitio inexistente." });
      const actorRole = requestRole(req);
      if (actorRole !== "jefe" && actorRole !== "revisor") return res.status(403).json({ ok: false, error: "Solo jefe o revisor pueden registrar una entrega." });
      const current = stateKey(site.estado) ?? ESTADO_KEYS[Number(site.estado) || 0];
      if (!current) return res.status(409).json({ ok: false, error: "Estado del sitio no reconocido." });
      const files = await fileKeys(db, site.id);
      const decision = evaluateTransition("entregar", { state: current, role: actorRole, visitType: visitType(site.tipo), client: site.cliente, files });
      if (!decision.ok) return res.status(409).json(decision);
      const previous = await db.select({ number: deliveries.number }).from(deliveries).where(eq(deliveries.siteId, site.id)).orderBy(desc(deliveries.number)).limit(1);
      const number = (previous[0]?.number || 0) + 1;
      await db.insert(deliveries).values({ siteId: site.id, number, channel: req.body.channel === "correo" ? "correo" : "plataforma", sentBy: ACTORS[actorRole], clientResult: "pending", comment: req.body.comment || null, registeredBy: ACTORS[actorRole] });
      await db.update(sites).set({ estado: decision.to, responsable: ACTORS.revisor, updatedAt: new Date() }).where(eq(sites.id, site.id));
      await db.insert(siteHistory).values({ siteId: site.id, estadoAnterior: site.estado, estadoNuevo: decision.to, accion: "entregar", rol: actorRole, actor: ACTORS[actorRole], comentario: `Entrega ${number} registrada` });
      return res.status(201).json({ ok: true, number });
    } catch (error) {
      return res.status(503).json({ ok: false, error: String(error) });
    }
  });

  router.post("/sites/:code/client-response", async (req, res) => {
    try {
      const { db, site } = await siteByCode(req.params.code);
      if (!site) return res.status(404).json({ ok: false, error: "Sitio inexistente." });
      if (requestRole(req) !== "revisor") return res.status(403).json({ ok: false, error: "Solo el revisor registra la respuesta del cliente." });
      const result = req.body.result === "observed" ? "observed" : req.body.result === "approved" ? "approved" : req.body.result === "dispatch" ? "dispatch" : null;
      if (!result) return res.status(400).json({ ok: false, error: "Respuesta del cliente no válida." });
      if (result === "dispatch") {
        if (stateKey(site.estado) !== "con_observaciones_cliente") return res.status(409).json({ ok: false, error: "La derivación requiere una observación registrada del cliente." });
        const destination = String(req.body.destination || "");
        if (!["terreno", "dibujante"].includes(destination)) return res.status(400).json({ ok: false, error: "Selecciona un responsable con bandeja de corrección." });
        if (destination === "dibujante" && (!site.dibujante || !["TSS Nuevo", "Survey"].includes(site.tipo))) return res.status(409).json({ ok: false, error: "Este sitio no tiene un dibujante asignado para recibir la corrección." });
        const comment = String(req.body.comment || site.observacion || "").trim();
        const current = stateKey(site.estado);
        if (!current) return res.status(409).json({ ok: false, error: "Estado del sitio no reconocido." });
        const files = await fileKeys(db, site.id);
        const decision = evaluateTransition("derivar_observacion_cliente", { state: current, role: "revisor", visitType: visitType(site.tipo), client: site.cliente, files, comment, observationDestination: destination });
        if (!decision.ok) return res.status(409).json(decision);
        await db.update(sites).set({ estado: decision.to, responsable: destination === "dibujante" ? site.dibujante : site.equipo, updatedAt: new Date() }).where(eq(sites.id, site.id));
        await db.insert(siteHistory).values({ siteId: site.id, estadoAnterior: site.estado, estadoNuevo: decision.to, accion: "derivar_observacion_cliente", rol: "revisor", actor: ACTORS.revisor, comentario: comment });
        return res.json({ ok: true, estado: decision.to, destino: destination });
      }
      const next = result === "approved" ? "aprobado_cliente" : "con_observaciones_cliente";
      if (stateKey(site.estado) !== "entregado") return res.status(409).json({ ok: false, error: "La respuesta del cliente requiere una entrega." });
      const comment = String(req.body.comment || "").trim();
      if (comment.length > 200) return res.status(400).json({ ok: false, error: "El comentario no puede superar los 200 caracteres." });
      if (result === "observed" && !comment) return res.status(400).json({ ok: false, error: "La observación del cliente requiere un comentario." });
      const last = (await db.select().from(deliveries).where(eq(deliveries.siteId, site.id)).orderBy(desc(deliveries.createdAt)).limit(1))[0];
      if (last) await db.update(deliveries).set({ clientResult: result, comment: comment || null }).where(eq(deliveries.id, last.id));
      await db.update(sites).set({ estado: next, responsable: next === "aprobado_cliente" ? ACTORS.jefe : ACTORS.revisor, observacion: result === "observed" ? comment : null, updatedAt: new Date() }).where(eq(sites.id, site.id));
      await db.insert(siteHistory).values({ siteId: site.id, estadoAnterior: site.estado, estadoNuevo: next, accion: result === "approved" ? "aprobar_cliente" : "observacion_cliente", rol: "revisor", actor: ACTORS.revisor, comentario: comment || result });
      return res.json({ ok: true, estado: next });
    } catch (error) {
      return res.status(503).json({ ok: false, error: String(error) });
    }
  });

  router.post("/sites/:code/bill", async (req, res) => {
    try {
      const { db, site } = await siteByCode(req.params.code);
      if (!site) return res.status(404).json({ ok: false, error: "Sitio inexistente." });
      const actorRole = requestRole(req);
      const files = await fileKeys(db, site.id);
      const current = stateKey(site.estado) ?? ESTADO_KEYS[Number(site.estado) || 0];
      if (!current) return res.status(409).json({ ok: false, error: "Estado del sitio no reconocido." });
      const action = site.estado === "visita_fallida" ? "facturar_visita_fallida" : "facturar";
      const amount = Number(req.body.amount ?? site.montoAdjudicado ?? 0);
      const decision = evaluateTransition(action, { state: current, role: actorRole, visitType: visitType(site.tipo), client: site.cliente, files, amount, clientApproved: current === "aprobado_cliente", zone: site.zonaChile || site.comuna, failureTariff: amount });
      if (!decision.ok) return res.status(409).json(decision);
      await db.insert(billing).values({ siteId: site.id, amount, currency: site.moneda || "CLP", type: action === "facturar_visita_fallida" ? "visita_fallida" : "normal", status: "billed", billedBy: ACTORS[actorRole], billedAt: new Date(), comment: req.body.comment || null });
      await db.update(sites).set({ estado: "facturado", responsable: ACTORS[actorRole], montoAdjudicado: amount, updatedAt: new Date() }).where(eq(sites.id, site.id));
      await db.insert(siteHistory).values({ siteId: site.id, estadoAnterior: site.estado, estadoNuevo: "facturado", accion: action, rol: actorRole, actor: ACTORS[actorRole], comentario: `Facturación registrada por ${amount} ${site.moneda || "CLP"}` });
      return res.json({ ok: true, estado: "facturado", amount });
    } catch (error) {
      return res.status(503).json({ ok: false, error: String(error) });
    }
  });

  return router;
}
