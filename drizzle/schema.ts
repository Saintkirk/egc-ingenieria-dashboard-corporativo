import { double, int, json, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const sites = mysqlTable("sites", {
  id: int("id").autoincrement().primaryKey(),
  // El mismo nemónico puede repetirse entre clientes, alternativas o intentos.
  codigoSubtel: varchar("codigoSubtel", { length: 10 }).notNull(),
  nombre: varchar("nombre", { length: 100 }).notNull(),
  cliente: varchar("cliente", { length: 80 }).notNull(),
  nemonico: varchar("nemonico", { length: 100 }).notNull().default(""),
  alternativa: varchar("alternativa", { length: 20 }).notNull().default("A"),
  intento: int("intento").notNull().default(1),
  tipo: varchar("tipo", { length: 60 }).notNull(),
  tipoSolucion: varchar("tipoSolucion", { length: 80 }),
  semanaAsignacion: varchar("semanaAsignacion", { length: 12 }),
  comuna: varchar("comuna", { length: 80 }).notNull(),
  region: varchar("region", { length: 80 }),
  zonaChile: varchar("zonaChile", { length: 40 }),
  latitud: double("latitud").notNull().default(0),
  longitud: double("longitud").notNull().default(0),
  elevacion: int("elevacion").notNull().default(0),
  visitaProgramada: varchar("visitaProgramada", { length: 10 }),
  plazo: varchar("plazo", { length: 10 }).notNull(),
  estado: varchar("estado", { length: 24 }).notNull().default("recibido"),
  equipo: varchar("equipo", { length: 60 }).notNull(),
  responsable: varchar("responsable", { length: 100 }).notNull(),
  dibujante: varchar("dibujante", { length: 100 }),
  revisionResultado: varchar("revisionResultado", { length: 16 }),
  observacion: text("observacion"),
  version: int("version").notNull().default(1),
  atraso: int("atraso").notNull().default(0),
  accesoPendiente: int("accesoPendiente").notNull().default(0),
  acompananteCliente: varchar("acompananteCliente", { length: 120 }),
  montoAdjudicado: double("montoAdjudicado"),
  moneda: varchar("moneda", { length: 3 }).default("CLP"),
  origen: varchar("origen", { length: 20 }).notNull().default("manual"),
  mensajeOrigenId: varchar("mensajeOrigenId", { length: 160 }),
  creadoPor: varchar("creadoPor", { length: 100 }),
  motivoAnulacion: text("motivoAnulacion"),
  motivoVisitaFallida: text("motivoVisitaFallida"),
  sitioAnteriorId: int("sitioAnteriorId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const siteFiles = mysqlTable("siteFiles", {
  id: int("id").autoincrement().primaryKey(),
  siteId: int("siteId").notNull(),
  tipo: varchar("tipo", { length: 16 }).notNull(),
  nombre: varchar("nombre", { length: 180 }).notNull(),
  url: varchar("url", { length: 500 }).notNull(),
  mimeType: varchar("mimeType", { length: 120 }),
  metadata: json("metadata"),
  sha256: varchar("sha256", { length: 64 }),
  fileId: varchar("fileId", { length: 160 }),
  version: int("version").notNull().default(1),
  registradoPor: varchar("registradoPor", { length: 100 }).notNull(),
  uploadedBy: varchar("uploadedBy", { length: 100 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const siteHistory = mysqlTable("siteHistory", {
  id: int("id").autoincrement().primaryKey(),
  siteId: int("siteId").notNull(),
  estadoAnterior: varchar("estadoAnterior", { length: 24 }),
  estadoNuevo: varchar("estadoNuevo", { length: 24 }).notNull(),
  accion: varchar("accion", { length: 40 }).notNull(),
  rol: varchar("rol", { length: 20 }).notNull(),
  actor: varchar("actor", { length: 100 }).notNull(),
  comentario: text("comentario"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const visits = mysqlTable("visits", {
  id: int("id").autoincrement().primaryKey(),
  siteId: int("siteId").notNull(),
  team: varchar("team", { length: 60 }).notNull(),
  scheduledDate: varchar("scheduledDate", { length: 10 }).notNull(),
  completedDate: varchar("completedDate", { length: 10 }),
  result: varchar("result", { length: 16 }).notNull().default("pending"),
  rescheduled: int("rescheduled").notNull().default(0),
  failureReason: text("failureReason"),
  rfValidation: varchar("rfValidation", { length: 40 }),
  rfFeasibility: varchar("rfFeasibility", { length: 40 }),
  rfTechnology: varchar("rfTechnology", { length: 40 }),
  rfOrientation: varchar("rfOrientation", { length: 40 }),
  calculatedDeadline: varchar("calculatedDeadline", { length: 10 }),
  createdBy: varchar("createdBy", { length: 100 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const fileTypes = mysqlTable("fileTypes", {
  id: int("id").autoincrement().primaryKey(),
  key: varchar("key", { length: 32 }).notNull().unique(),
  label: varchar("label", { length: 120 }).notNull(),
  mimeTypes: json("mimeTypes"),
});

export const visitTypeRequirements = mysqlTable("visitTypeRequirements", {
  id: int("id").autoincrement().primaryKey(),
  visitType: varchar("visitType", { length: 40 }).notNull(),
  fileType: varchar("fileType", { length: 32 }).notNull(),
  stage: varchar("stage", { length: 24 }).notNull(),
  mandatory: int("mandatory").notNull().default(1),
});

export const reviews = mysqlTable("reviews", {
  id: int("id").autoincrement().primaryKey(),
  siteId: int("siteId").notNull(),
  round: int("round").notNull().default(1),
  reviewer: varchar("reviewer", { length: 100 }).notNull(),
  result: varchar("result", { length: 16 }).notNull(),
  observedObject: varchar("observedObject", { length: 24 }),
  returnsTo: varchar("returnsTo", { length: 24 }),
  comment: text("comment"),
  fotomontajeFileId: int("fotomontajeFileId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const deliveries = mysqlTable("deliveries", {
  id: int("id").autoincrement().primaryKey(),
  siteId: int("siteId").notNull(),
  number: int("number").notNull().default(1),
  channel: varchar("channel", { length: 16 }).notNull(),
  sentBy: varchar("sentBy", { length: 100 }).notNull(),
  sentAt: timestamp("sentAt").defaultNow().notNull(),
  clientResult: varchar("clientResult", { length: 16 }).notNull().default("pending"),
  comment: text("comment"),
  registeredBy: varchar("registeredBy", { length: 100 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const visitFailureTariffs = mysqlTable("visitFailureTariffs", {
  id: int("id").autoincrement().primaryKey(),
  zonaChile: varchar("zonaChile", { length: 40 }).notNull(),
  cliente: varchar("cliente", { length: 80 }),
  monto: double("monto").notNull(),
  vigenteDesde: varchar("vigenteDesde", { length: 10 }).notNull(),
  vigenteHasta: varchar("vigenteHasta", { length: 10 }),
  active: int("active").notNull().default(1),
});

export const billing = mysqlTable("billing", {
  id: int("id").autoincrement().primaryKey(),
  siteId: int("siteId").notNull(),
  amount: double("amount").notNull(),
  currency: varchar("currency", { length: 3 }).notNull().default("CLP"),
  type: varchar("type", { length: 20 }).notNull().default("normal"),
  status: varchar("status", { length: 16 }).notNull().default("pending"),
  billedBy: varchar("billedBy", { length: 100 }).notNull(),
  billedAt: timestamp("billedAt"),
  comment: text("comment"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Site = typeof sites.$inferSelect;
export type InsertSite = typeof sites.$inferInsert;
export type SiteFile = typeof siteFiles.$inferSelect;
export type SiteHistory = typeof siteHistory.$inferSelect;
export type Visit = typeof visits.$inferSelect;
export type FileType = typeof fileTypes.$inferSelect;
export type VisitTypeRequirement = typeof visitTypeRequirements.$inferSelect;
export type Review = typeof reviews.$inferSelect;
export type Delivery = typeof deliveries.$inferSelect;
export type VisitFailureTariff = typeof visitFailureTariffs.$inferSelect;
export type Billing = typeof billing.$inferSelect;
