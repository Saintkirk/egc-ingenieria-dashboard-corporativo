export const WORKFLOW_STATES = [
  // La clave interna sigue siendo "recibido" (datos guardados); el nombre visible es "Asignado".
  { key: "recibido", label: "Asignado" },
  { key: "visita_programada", label: "Visita programada" },
  { key: "visitado", label: "Visitado" },
  { key: "evidencias_completas", label: "Evidencias completas" },
  { key: "en_dibujo", label: "En dibujo" },
  { key: "plano_listo", label: "Plano listo" },
  { key: "en_revision", label: "En revisión" },
  { key: "en_correccion", label: "En corrección" },
  { key: "aprobado_interno", label: "Aprobado interno" },
  { key: "entregado", label: "Entregado" },
  { key: "con_observaciones_cliente", label: "Con observaciones del cliente" },
  { key: "aprobado_cliente", label: "Aprobado por el cliente" },
  { key: "facturado", label: "Facturado" },
  { key: "anulado", label: "Anulado" },
  { key: "visita_fallida", label: "Visita fallida" },
] as const;

export type WorkflowState = (typeof WORKFLOW_STATES)[number]["key"];
export const ESTADO_KEYS = WORKFLOW_STATES.map(state => state.key) as WorkflowState[];
export const ESTADO_LABELS = WORKFLOW_STATES.map(state => state.label);
export const STATE_INDEX = new Map<WorkflowState, number>(ESTADO_KEYS.map((state, index) => [state, index]));
export const STATE_BY_LABEL = new Map<string, WorkflowState>(WORKFLOW_STATES.map(state => [state.label, state.key]));

export const VISIT_TYPES = ["TSS Nuevo", "Survey", "LVES", "Drone"] as const;
export type VisitType = (typeof VISIT_TYPES)[number];
export const VISIT_TYPE_KEYS = ["tss_nuevo", "survey", "lves", "drone"] as const;
export type VisitTypeKey = (typeof VISIT_TYPE_KEYS)[number];
export const VISIT_TYPE_LABELS: Record<VisitTypeKey, VisitType> = {
  tss_nuevo: "TSS Nuevo",
  survey: "Survey",
  lves: "LVES",
  drone: "Drone",
};
export function normalizeVisitType(value: VisitType | VisitTypeKey): VisitType {
  return value in VISIT_TYPE_LABELS ? VISIT_TYPE_LABELS[value as VisitTypeKey] : value as VisitType;
}

export const ROLES = ["jefe", "terreno", "dibujante", "revisor"] as const;
export type WorkflowRole = (typeof ROLES)[number];

export const FILE_TYPES = ["fotografias", "croquis", "informe", "plano_dwg", "plano_pdf", "fotomontaje"] as const;
export type FileType = (typeof FILE_TYPES)[number];

export const OBSERVATION_DESTINATIONS = ["terreno", "dibujante"] as const;
export type ObservationDestination = (typeof OBSERVATION_DESTINATIONS)[number];

export type WorkflowAction =
  | "programar"
  | "visita"
  | "completar_evidencias"
  | "asignar_dibujante"
  | "enlazar_plano"
  | "enviar_revision"
  | "observar"
  | "corregir"
  | "aprobar_interno"
  | "entregar"
  | "observacion_cliente"
  | "aprobar_cliente"
  | "derivar_observacion_cliente"
  | "facturar"
  | "anular"
  | "visita_fallida"
  | "facturar_visita_fallida";

export type Transition = {
  action: WorkflowAction;
  from: WorkflowState[];
  to: WorkflowState;
  roles: WorkflowRole[];
  label: string;
};

export const TRANSITIONS: readonly Transition[] = [
  { action: "programar", from: ["recibido"], to: "visita_programada", roles: ["jefe"], label: "Programar visita" },
  { action: "visita", from: ["visita_programada"], to: "visitado", roles: ["jefe", "terreno"], label: "Registrar visita" },
  { action: "completar_evidencias", from: ["visitado"], to: "evidencias_completas", roles: ["terreno", "jefe"], label: "Completar evidencias" },
  { action: "asignar_dibujante", from: ["evidencias_completas"], to: "en_dibujo", roles: ["jefe"], label: "Asignar dibujante" },
  { action: "enlazar_plano", from: ["en_dibujo"], to: "plano_listo", roles: ["dibujante", "jefe"], label: "Enlazar plano" },
  { action: "enviar_revision", from: ["plano_listo", "evidencias_completas"], to: "en_revision", roles: ["jefe"], label: "Enviar a revisión" },
  { action: "observar", from: ["en_revision"], to: "en_correccion", roles: ["revisor"], label: "Registrar corrección" },
  { action: "corregir", from: ["en_correccion"], to: "en_revision", roles: ["terreno", "dibujante", "jefe"], label: "Cerrar corrección" },
  { action: "aprobar_interno", from: ["en_revision"], to: "aprobado_interno", roles: ["revisor"], label: "Aprobar internamente" },
  { action: "entregar", from: ["aprobado_interno"], to: "entregado", roles: ["revisor", "jefe"], label: "Registrar entrega" },
  { action: "observacion_cliente", from: ["entregado"], to: "con_observaciones_cliente", roles: ["revisor"], label: "Registrar observación del cliente" },
  { action: "aprobar_cliente", from: ["entregado"], to: "aprobado_cliente", roles: ["revisor"], label: "Registrar aprobación del cliente" },
  { action: "derivar_observacion_cliente", from: ["con_observaciones_cliente"], to: "en_correccion", roles: ["revisor"], label: "Derivar corrección del cliente" },
  { action: "facturar", from: ["aprobado_cliente"], to: "facturado", roles: ["jefe"], label: "Facturar" },
  { action: "anular", from: ["recibido", "visita_programada"], to: "anulado", roles: ["jefe"], label: "Anular sitio" },
  { action: "visita_fallida", from: ["visita_programada", "visitado"], to: "visita_fallida", roles: ["terreno", "jefe"], label: "Registrar visita fallida" },
  { action: "facturar_visita_fallida", from: ["visita_fallida"], to: "facturado", roles: ["jefe"], label: "Facturar visita fallida" },
] as const;

export type RequirementKey = "fotografias" | "croquis" | "informe" | "plano_dwg" | "plano_pdf" | "fotomontaje";

export function requirementsForVisit(type: VisitType | VisitTypeKey, client?: string): RequirementKey[] {
  type = normalizeVisitType(type);
  const base: RequirementKey[] = ["fotografias", "croquis", "informe"];
  if (type === "TSS Nuevo" || type === "Survey") base.push("plano_dwg", "plano_pdf");
  if (type === "TSS Nuevo" && client === "WOM") base.push("fotomontaje");
  return base;
}

export function transitionFor(action: WorkflowAction): Transition | undefined {
  return TRANSITIONS.find(transition => transition.action === action);
}

export function stateKey(value: string | number): WorkflowState | undefined {
  if (typeof value === "number") return ESTADO_KEYS[value];
  const legacy: Record<string, WorkflowState> = {
    Recibido: "recibido", // nombre anterior del primer estado
    informe_cargado: "evidencias_completas",
    aprobado: "aprobado_interno",
    con_observaciones_del_cliente: "con_observaciones_cliente",
    aprobado_por_el_cliente: "aprobado_cliente",
  };
  return legacy[value] ?? STATE_BY_LABEL.get(value) ?? (ESTADO_KEYS.includes(value as WorkflowState) ? value as WorkflowState : undefined);
}

export function allowedTransitions(state: WorkflowState, role: WorkflowRole, visitType?: VisitType | VisitTypeKey): Transition[] {
  const normalizedType = visitType ? normalizeVisitType(visitType) : undefined;
  return TRANSITIONS.filter(transition => transition.from.includes(state) && transition.roles.includes(role))
    .filter(transition => transition.action !== "asignar_dibujante" || normalizedType === "TSS Nuevo" || normalizedType === "Survey")
    .filter(transition => transition.action !== "enlazar_plano" || normalizedType === "TSS Nuevo" || normalizedType === "Survey");
}

export function projectedDeadline(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) throw new Error("Fecha inválida");
  parsed.setUTCDate(parsed.getUTCDate() + 7);
  return parsed.toISOString().slice(0, 10);
}

// --- Plazo y atraso --------------------------------------------------------
// Regla del informe: el plazo es la visita realizada + 7 días. Antes de la visita
// se proyecta desde la fecha programada. El atraso cuenta hasta la entrega al
// cliente: desde «Entregado» (índice 9) en adelante, y en Anulado o Visita
// fallida, el sitio ya no se marca atrasado.
export const DEADLINE_DAYS = 7;
export const DELIVERED_STATE_INDEX = 9;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && ISO_DATE.test(value) && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime());
}

/** Fecha local de hoy en formato AAAA-MM-DD (la operación es en Chile, no en UTC). */
export function todayIso(date: Date = new Date()): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part, index) => String(part).padStart(index ? 2 : 4, "0")).join("-");
}

/** Plazo del sitio: visita realizada + 7; si aún no hay visita, programada + 7; sin fechas, null. */
export function siteDeadline(visit: { completed?: string | null; scheduled?: string | null }): string | null {
  const base = isIsoDate(visit.completed) ? visit.completed : isIsoDate(visit.scheduled) ? visit.scheduled : null;
  return base ? projectedDeadline(base) : null;
}

/** Atrasado: hoy pasó el plazo y el sitio todavía no se entrega al cliente. */
export function isOverdue(stateIndex: number | null | undefined, deadline: string | null, today: string = todayIso()): boolean {
  if (deadline == null || stateIndex == null || !Number.isInteger(stateIndex)) return false;
  if (stateIndex < 0 || stateIndex >= DELIVERED_STATE_INDEX) return false;
  return today > deadline;
}
