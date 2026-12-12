// Catálogo ficticio de usuarios y equipos de la demostración.
// Es la única fuente de identidades: el frontend lo usa para la sesión simulada y
// el servidor demo para validar a quién pertenece cada sitio. En producción se
// reemplaza por las tablas usuario, equipo y miembro_equipo.

export type DemoRole = "jefe" | "revisor" | "terreno" | "dibujante";

export type DemoUser = {
  id: string;
  nombre: string;
  rol: DemoRole;
  correo: string;
  /** Solo terreno: el equipo al que pertenece. */
  equipo?: string;
};

export const EQUIPOS = ["Equipo A", "Equipo B"] as const;

export const USUARIOS: readonly DemoUser[] = [
  { id: "jefe", nombre: "Jefe de área", rol: "jefe", correo: "jefe@empresa.cl" },
  { id: "revisor", nombre: "Revisor", rol: "revisor", correo: "revisor@empresa.cl" },
  { id: "terreno-a", nombre: "Equipo A", rol: "terreno", correo: "terreno.a@empresa.cl", equipo: "Equipo A" },
  { id: "terreno-b", nombre: "Equipo B", rol: "terreno", correo: "terreno.b@empresa.cl", equipo: "Equipo B" },
  { id: "dibujante-1", nombre: "Dibujante 1", rol: "dibujante", correo: "dibujante1@empresa.cl" },
  { id: "dibujante-2", nombre: "Dibujante 2", rol: "dibujante", correo: "dibujante2@empresa.cl" },
];

/** Usuario que representa a un rol cuando solo se conoce el rol (enlaces antiguos, pruebas). */
const POR_DEFECTO: Record<DemoRole, string> = {
  jefe: "jefe",
  revisor: "revisor",
  terreno: "terreno-a",
  dibujante: "dibujante-2",
};

export const DIBUJANTES = USUARIOS.filter(usuario => usuario.rol === "dibujante").map(usuario => usuario.nombre);

export function usuarioPorId(id: unknown): DemoUser | null {
  return USUARIOS.find(usuario => usuario.id === id) ?? null;
}

export function usuarioPorDefecto(rol: unknown): DemoUser | null {
  return typeof rol === "string" && Object.hasOwn(POR_DEFECTO, rol) ? usuarioPorId(POR_DEFECTO[rol as DemoRole]) : null;
}

export function usuariosDelRol(rol: DemoRole): DemoUser[] {
  return USUARIOS.filter(usuario => usuario.rol === rol);
}

/**
 * Acepta un usuario, el id de un usuario o un rol, y devuelve el usuario.
 * Un rol se resuelve a su usuario por defecto para no romper llamadas antiguas.
 */
export function resolverUsuario(actor: unknown): DemoUser | null {
  if (actor && typeof actor === "object" && "id" in actor) return usuarioPorId((actor as DemoUser).id);
  return usuarioPorId(actor) ?? usuarioPorDefecto(actor);
}

/** Regla de propiedad: terreno ve su equipo; dibujante, sus asignaciones; jefe y revisor, todo. */
export function esSitioDe(actor: unknown, sitio: { equipo?: string | null; dibujante?: string | null }): boolean {
  const usuario = resolverUsuario(actor);
  if (!usuario) return false;
  if (usuario.rol === "terreno") return Boolean(usuario.equipo) && sitio.equipo === usuario.equipo;
  if (usuario.rol === "dibujante") return Boolean(sitio.dibujante) && sitio.dibujante === usuario.nombre;
  return true;
}
