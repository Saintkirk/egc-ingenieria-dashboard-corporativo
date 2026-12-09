import {
  allowedTransitions,
  requirementsForVisit,
  stateKey,
  transitionFor,
  type FileType,
  type VisitType,
  type WorkflowAction,
  type WorkflowRole,
  type WorkflowState,
} from "../shared/workflow";

export type WorkflowContext = {
  state: WorkflowState;
  role: WorkflowRole;
  visitType: VisitType;
  client?: string;
  files: FileType[];
  amount?: number | null;
  clientApproved?: boolean;
  zone?: string | null;
  failureTariff?: number | null;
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
  return [...new Set(files.map(file => fileAliases[file]).filter(Boolean))];
}

export function requiredFilesForAction(action: WorkflowAction, type: VisitType, client?: string): FileType[] {
  const requirements = requirementsForVisit(type, client);
  if (action === "completar_evidencias") return requirements.filter(file => ["fotografias", "croquis", "informe"].includes(file));
  if (action === "enviar_revision" || action === "aprobar_interno") return requirements.filter(file => file !== "fotomontaje");
  if (action === "entregar") return requirements;
  return [];
}

export function evaluateTransition(action: WorkflowAction, context: WorkflowContext): TransitionDecision {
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
  if (action === "facturar" && (!context.clientApproved || !context.amount || context.amount <= 0)) {
    return { ok: false, error: "No se puede facturar sin aprobación del cliente y monto adjudicado." };
  }
  if (action === "facturar_visita_fallida" && (!context.zone || !context.failureTariff || context.failureTariff <= 0)) {
    return { ok: false, error: "La visita fallida requiere zona y tarifa aplicable." };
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
  return action === "observar" || action === "anular" || action === "visita_fallida";
}
