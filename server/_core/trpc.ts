import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";
import { workflowRoleSchema, type AuthorizationUser } from "../authorization";
import type { WorkflowRole } from "../../shared/workflow";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const protectedProcedure = t.procedure.use(requireUser);

function sessionRole(user: TrpcContext["user"]): WorkflowRole | null {
  if (!user) return null;
  if (user.role === "admin") return "jefe";
  const parsed = workflowRoleSchema.safeParse(user.role);
  return parsed.success ? parsed.data : null;
}

const requireWorkflowUser = t.middleware(async opts => {
  const { ctx, next } = opts;
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  const role = sessionRole(ctx.user);
  if (!role || ctx.user.active === 0) throw new TRPCError({ code: "FORBIDDEN", message: "Usuario inactivo o sin rol operativo." });
  const user: AuthorizationUser = { id: ctx.user.id, role, active: ctx.user.active !== 0 };
  return next({ ctx: { ...ctx, user: ctx.user, workflowUser: user } });
});

export const workflowProcedure = t.procedure.use(requireWorkflowUser);

export function roleProcedure(...roles: WorkflowRole[]) {
  return workflowProcedure.use(t.middleware(async opts => {
    const role = opts.ctx.workflowUser!.role;
    if (!roles.includes(role)) throw new TRPCError({ code: "FORBIDDEN", message: "El rol no puede ejecutar esta operación." });
    return opts.next();
  }));
}

export const adminProcedure = t.procedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user || ctx.user.role !== 'admin') {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  }),
);
