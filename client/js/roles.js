// Roles, menús y control de acceso por pantalla (simulación del RBAC de la sección 5.2 del informe).
// En el sistema real la validación vive en el backend (DRF, respuesta 403); aquí se representa
// en el cliente para que el prototipo muestre el mismo comportamiento.

import { usuarioPorId, usuarioPorDefecto } from '../../shared/demo-users.ts';

const CLAVE_ROL = 'egc-demo-rol';
// Evita recuperar HTML antiguo sin bundle después de una publicación.
const UI_VERSION = 'egc-20261211';

// links: [archivo, etiqueta, ícono, { deshabilitado }]
export const ROLES = {
  jefe: {
    etiqueta: 'Jefe de área', correo: 'jefe@empresa.cl', identidad: 'Jefe de área', inicio: 'panel.html',
    descripcion: 'Administra sitios, asignaciones y el avance completo de la operación.',
    permisos: ['Crear asignaciones', 'Gestionar estados', 'Entregar y facturar'],
    grupos: [{
      id: 'operacion', titulo: 'Operación', icono: 'grid',
      links: [
        ['panel.html', 'Panel', 'panel'],
        ['asignacion.html', 'Nueva asignación', 'add'],
        ['detalle.html', 'Sitios', 'sites'],
        ['crear-estado.html', 'Crear estado', 'add']
      ]
    }]
  },
  revisor: {
    etiqueta: 'Revisor', correo: 'revisor@empresa.cl', identidad: 'Revisor', inicio: 'revisor.html',
    descripcion: 'Valida evidencias y planos en revisión, gestiona entregas y registra la respuesta del cliente.',
    permisos: ['Revisar expedientes', 'Aprobar u observar', 'Registrar entrega y respuesta del cliente'],
    grupos: [{
      id: 'control', titulo: 'Control', icono: 'control',
      links: [
        ['revisor.html', 'Revisión', 'review'],
        ['detalle.html', 'Sitios', 'sites']
      ]
    }]
  },
  terreno: {
    etiqueta: 'Terreno', correo: 'terreno.a@empresa.cl', identidad: 'Equipo A', inicio: 'terreno.html',
    descripcion: 'Registra visitas y entrega la documentación levantada en terreno.',
    permisos: ['Registrar visitas', 'Enlazar informes', 'Ver sitios de su equipo'],
    grupos: [{
      id: 'terreno', titulo: 'Mi trabajo', icono: 'grid',
      links: [
        ['terreno.html', 'Mis visitas', 'sites'],
        ['detalle.html', 'Mis sitios', 'panel']
      ]
    }]
  },
  dibujante: {
    etiqueta: 'Dibujante', correo: 'dibujante2@empresa.cl', identidad: 'Dibujante 2', inicio: 'dibujante.html',
    descripcion: 'Produce y entrega planos de los sitios asignados.',
    permisos: ['Ver asignaciones propias', 'Enlazar planos', 'Ver detalle del sitio'],
    grupos: [{
      id: 'dibujo', titulo: 'Mi trabajo', icono: 'grid',
      links: [
        ['dibujante.html', 'Mis planos', 'plan'],
        ['detalle.html', 'Mis sitios', 'sites']
      ]
    }]
  }
};

// Pantallas con acceso restringido y los roles que pueden abrirlas (la primera es la sesión por defecto)
export const PANTALLAS = {
  'panel.html': ['jefe'],
  'asignacion.html': ['jefe'],
  'crear-estado.html': ['jefe'],
  'detalle.html': ['jefe', 'revisor', 'terreno', 'dibujante'],
  'revisor.html': ['revisor'],
  'terreno.html': ['terreno'],
  'dibujante.html': ['dibujante']
};

// Menú de las páginas públicas (índice e ingreso)
export const MENU_PUBLICO = [{
  id: 'prototipo', titulo: 'Prototipo', icono: 'grid',
  links: [['login.html', 'Inicio de sesión', 'panel']]
}];

const CLAVE_USUARIO = 'egc-demo-usuario';
const leer = clave => { try { return localStorage.getItem(clave); } catch { return null; } };
const escribir = (clave, valor) => { try { localStorage.setItem(clave, valor); } catch { /* sin almacenamiento */ } };
const borrar = clave => { try { localStorage.removeItem(clave); } catch { /* sin almacenamiento */ } };
const guardarSesion = usuario => { escribir(CLAVE_ROL, usuario.rol); escribir(CLAVE_USUARIO, usuario.id); };

// Acepta el id de un usuario del catálogo o, por compatibilidad, un rol (usa su usuario por defecto).
export function iniciarSesionDemo(usuarioORol) {
  const usuario = usuarioPorId(usuarioORol) ?? usuarioPorDefecto(usuarioORol);
  if (!usuario || !Object.hasOwn(ROLES, usuario.rol)) return false;
  guardarSesion(usuario);
  return true;
}

// Usuario de la sesión simulada. Prioridad: ?usuario= en la URL, el usuario guardado
// (si su rol coincide con ?rol=), el usuario por defecto de ?rol= y, por último, el de la pantalla.
function resolverUsuarioSesion(permitidos) {
  const params = new URLSearchParams(location.search);
  const pedidoUsuario = usuarioPorId(params.get('usuario'));
  if (pedidoUsuario) return pedidoUsuario;
  const pedidoRol = params.get('rol');
  const guardado = usuarioPorId(leer(CLAVE_USUARIO));
  const rolValido = Object.hasOwn(ROLES, pedidoRol ?? '') ? pedidoRol : null;
  if (guardado && (!rolValido || guardado.rol === rolValido)) return guardado;
  return usuarioPorDefecto(rolValido) ?? usuarioPorDefecto(leer(CLAVE_ROL)) ?? usuarioPorDefecto(permitidos[0]);
}

export function resolverSesion(ruta) {
  const permitidos = PANTALLAS[ruta];
  if (!permitidos) {
    if (ruta === 'login.html') { borrar(CLAVE_ROL); borrar(CLAVE_USUARIO); } // entrar al ingreso equivale a cerrar sesión
    return { publica: true, rol: null, usuario: null, permitido: true };
  }
  const usuario = resolverUsuarioSesion(permitidos);
  guardarSesion(usuario);
  return { publica: false, rol: usuario.rol, usuario, permitido: permitidos.includes(usuario.rol) };
}

// Enlaces internos: conservan el rol para que la sesión simulada sea explícita.
// El usuario concreto viaja en localStorage; ?usuario= permite compartir un enlace a un usuario.
export function urlPara(archivo, rol, params = {}) {
  const q = new URLSearchParams({ rol, ...params, v: UI_VERSION });
  return `${archivo}?${q}`;
}

// Etiqueta visible de un usuario: «Terreno · Equipo B», «Dibujante · Dibujante 1» o «Jefe de área».
export const etiquetaUsuario = usuario => {
  if (!usuario) return '';
  const rol = ROLES[usuario.rol]?.etiqueta ?? usuario.rol;
  return rol === usuario.nombre ? rol : `${rol} · ${usuario.nombre}`;
};
