import {
  allowedTransitions,
  requirementsForVisit,
  stateKey,
  transitionFor,
  type FileType,
  type VisitType,
  type VisitTypeKey,
  type WorkflowAction,
  type WorkflowRole,
  type WorkflowState,
  normalizeVisitType,
  OBSERVATION_DESTINATIONS,
} from "../shared/workflow";

export type WorkflowContext = {
  state: WorkflowState;
  role: WorkflowRole;
  visitType: VisitType | VisitTypeKey;
  client?: string;
  files: FileType[];
  amount?: number | null;
  clientApproved?: boolean;
  zone?: string | null;
  failureTariff?: number | null;
  comment?: string | null;
  observationDestination?: string | null;
};

export type TransitionDecision =
  | { ok: true; action: WorkflowAction; from: WorkflowState; to: WorkflowState }
  | { ok: false; error: string };

const fileAliases: Record<string, FileType> = {
  plano: "plano_pdf",
  plano_dwg: "plano_dwg",
  plano_pdf: "plano_pdf",
  fotografias: "fotografias",
  croquis: "croquis",
  informe: "informe",
  fotomontaje: "fotomontaje",
};

export function normalizeFiles(files: string[]): FileType[] {
  const normalized: FileType[] = [];
  for (const file of files) {
    if (file === "plano") normalized.push("plano_dwg", "plano_pdf");
    else if (fileAliases[file]) normalized.push(fileAliases[file]);
  }
  return [...new Set(normalized)];
}

export function requiredFilesForAction(action: WorkflowAction, type: VisitType | VisitTypeKey, client?: string): FileType[] {
  const requirements = requirementsForVisit(type, client);
  if (action === "completar_evidencias") return requirements.filter(file => ["fotografias", "croquis", "informe"].includes(file));
  if (action === "enviar_revision" || action === "aprobar_interno") return requirements.filter(file => file !== "fotomontaje");
  if (action === "entregar") return requirements;
  return [];
}

export function evaluateTransition(action: WorkflowAction, context: WorkflowContext): TransitionDecision {
  const normalizedContext = { ...context, visitType: normalizeVisitType(context.visitType) };
  context = normalizedContext;
  const transition = transitionFor(action);
  if (!transition) return { ok: false, error: "Acción no reconocida." };
  if (!transition.roles.includes(context.role)) return { ok: false, error: "Tu rol no puede ejecutar esta acción." };
  if (!transition.from.includes(context.state)) {
    return { ok: false, error: `La acción requiere un estado válido; el sitio está en «${stateKey(context.state) ?? context.state}».` };
  }
  if (!allowedTransitions(context.state, context.role, context.visitType).some(item => item.action === action)) {
    return { ok: false, error: `La acción no aplica al tipo de visita «${context.visitType}».` };
  }

  const required = requiredFilesForAction(action, context.visitType, context.client);
  const missing = required.filter(file => !context.files.includes(file));
  if (missing.length) return { ok: false, error: `Acción bloqueada: faltan ${missing.join(", ")}.` };
  if (action === "observar" && !context.files.length) return { ok: false, error: "La observación requiere un expediente cargado." };
  if (action === "facturar" && (!context.clientApproved || context.amount == null || !Number.isFinite(context.amount) || context.amount <= 0)) {
    return { ok: false, error: "No se puede facturar sin aprobación del cliente y monto_facturar positivo." };
  }
  if (action === "facturar_visita_fallida" && (!context.zone || !context.failureTariff || !Number.isFinite(context.failureTariff) || context.failureTariff <= 0)) {
    return { ok: false, error: "La visita fallida requiere zona y tarifa aplicable." };
  }
  if (action === "observar" || action === "derivar_observacion_cliente") {
    if (!context.comment?.trim()) return { ok: false, error: "La observación requiere un comentario." };
    if (context.comment.length > 200) return { ok: false, error: "El comentario no puede superar los 200 caracteres." };
    if (!context.observationDestination || !OBSERVATION_DESTINATIONS.includes(context.observationDestination as never)) {
      return { ok: false, error: "La observación requiere un destino operativo válido." };
    }
  }
  return { ok: true, action, from: context.state, to: transition.to };
}

export function actionsFor(context: Omit<WorkflowContext, "files" | "amount" | "clientApproved" | "zone" | "failureTariff">) {
  return allowedTransitions(context.state, context.role, context.visitType).map(transition => ({
    id: transition.action,
    label: transition.label,
    from: transition.from,
    to: transition.to,
  }));
}

export function mustHaveComment(action: WorkflowAction): boolean {
  return action === "observar" || action === "derivar_observacion_cliente" || action === "anular" || action === "visita_fallida";
}
