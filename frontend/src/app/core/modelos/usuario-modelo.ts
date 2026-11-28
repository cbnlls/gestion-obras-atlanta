import { Injectable, inject, signal } from '@angular/core';
import { OBRA_DAO } from '../dao/obra.dao';
import { AUTENTICACION_DAO } from '../dao/autenticacion.dao';
import { SESION_DAO } from '../dao/sesion.dao';
import { USUARIO_DAO } from '../dao/usuario.dao';
import { EstadoAplicacion } from '../estado/estado-aplicacion';
import { Identificador, Modulo, Nivel, Permisos, ROLES, Res, Rol, Usuario } from './tipos';
import { Validar } from './validar';

export interface DatosUsuario {
  nombre: string;
  user: string;
  mail: string;
  rol: string;
  obras: Identificador[];
  activo: boolean;
  contrasena?: string;
}

/** Usuarios, roles, permisos por módulo y sesión. La identidad delega en AutenticacionDAO;
 * la autorización de datos se aplicará también en la persistencia y en las políticas RLS. */
@Injectable({ providedIn: 'root' })
export class UsuarioModelo {
  private readonly estadoApp = inject(EstadoAplicacion);
  private readonly autenticacion = inject(AUTENTICACION_DAO);
  private readonly obrasDao = inject(OBRA_DAO);
  private readonly sesionDao = inject(SESION_DAO);
  private readonly usuariosDao = inject(USUARIO_DAO);
  private readonly usuariosCache = signal<Usuario[]>([]);
  private readonly permisosCache = signal<Permisos>({} as Permisos);
  private permisosCargados = false;
  private cargaPermisos: Promise<void> | null = null;
  private readonly cargandoDatos = signal(false);
  readonly cargando = this.cargandoDatos.asReadonly();

  /** Carga perfiles y permisos desde el DAO al iniciar la aplicación. */
  async cargar(): Promise<void> {
    this.cargandoDatos.set(true);
    try {
      const [usuarios] = await Promise.all([this.usuariosDao.listar(), this.cargarPermisos()]);
      this.usuariosCache.set(usuarios);
      this.estadoApp.notificarCambio();
    } finally {
      this.cargandoDatos.set(false);
    }
  }

  /** Carga la matriz una sola vez y permite que los guards esperen antes de autorizar una ruta directa. */
  async cargarPermisos(): Promise<void> {
    if (this.permisosCargados) return;
    if (!this.cargaPermisos) {
      this.cargaPermisos = this.usuariosDao.cargarPermisos()
        .then((permisos) => {
          this.permisosCache.set(permisos);
          this.permisosCargados = true;
        })
        .finally(() => { this.cargaPermisos = null; });
    }
    await this.cargaPermisos;
  }

  todos(): Usuario[] {
    return this.usuariosCache();
  }
  permisos(): Permisos {
    return this.permisosCache();
  }
  sesion() {
    return this.sesionDao.obtener();
  }
  esAdministrador(): boolean {
    return this.sesionDao.obtener().rol === 'Administrador';
  }
  /** ¿Hay una sesión iniciada? */
  haySesion(): boolean {
    return this.sesionDao.obtener().rol !== null;
  }

  /** Nivel del rol de la sesión en un módulo: 'E' editar · 'V' ver · 'N' sin acceso. */
  nivel(modulo: Modulo): Nivel {
    const ri = ROLES.indexOf(this.sesionDao.obtener().rol as Rol);
    const p = this.permisosCache()[modulo];
    return ri < 0 || !p ? 'N' : p[ri];
  }
  puede(modulo: Modulo, accion: 'ver' | 'editar' = 'ver'): boolean {
    const n = this.nivel(modulo);
    return accion === 'editar' ? n === 'E' : n === 'E' || n === 'V';
  }
  /** Usado por TODAS las operaciones que modifican datos. */
  autorizar(modulo: Modulo, accion: 'ver' | 'editar' = 'editar'): Res {
    if (this.puede(modulo, accion)) return { ok: true };
    const rol = this.sesionDao.obtener().rol || 'sin sesión';
    return { ok: false, error: `Tu rol (${rol}) no tiene permiso para ${accion === 'editar' ? 'modificar' : 'ver'} «${modulo}».` };
  }

  /** Inicio de sesión mediante Google; el DAO valida que el correo esté autorizado. */
  async iniciarSesionConGoogle(): Promise<Res> {
    try {
      await this.autenticacion.iniciarSesionConGoogle();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'No se pudo iniciar sesión con Google.' };
    }
  }
  async iniciarSesionConCorreo(correo: string, contrasena: string): Promise<Res> {
    const e = Validar.correo(correo);
    if (e) return { ok: false, campo: 'mail', error: e };
    if (!contrasena) return { ok: false, campo: 'pass', error: 'Escribe tu contraseña.' };
    try {
      const sesion = await this.autenticacion.iniciarSesionConCorreo(correo.trim().toLowerCase(), contrasena);
      this.sesionDao.establecer(sesion);
      this.estadoApp.notificarCambio();
      return { ok: true };
    } catch (error) {
      return { ok: false, campo: 'mail', error: error instanceof Error ? error.message : 'No se pudo iniciar sesión.' };
    }
  }
  async restaurarSesion(): Promise<void> {
    try {
      const sesion = await this.autenticacion.restaurarSesion();
      this.sesionDao.establecer(sesion ?? { nombre: '', rol: null, userId: null });
    } catch {
      this.sesionDao.establecer({ nombre: '', rol: null, userId: null });
    } finally {
      this.estadoApp.notificarCambio();
    }
  }
  async cerrarSesion(): Promise<void> {
    try {
      await this.autenticacion.cerrarSesion();
    } finally {
    this.sesionDao.establecer({ nombre: '', rol: null, userId: null });
    this.estadoApp.notificarCambio();
    }
  }

  /** Cada clic recorre: sin acceso → ver → editar. El rol Administrador no se modifica. */
  async ciclarPermiso(modulo: Modulo, rolIdx: number): Promise<Res> {
    const a = this.autorizar('Usuarios y roles');
    if (!a.ok) return a;
    if (rolIdx === 0) return { ok: false, error: 'El rol Administrador no se modifica.' };
    const p = this.permisosCache()[modulo];
    if (!p) return { ok: false, error: 'Módulo no válido.' };
    const orden: Nivel[] = ['N', 'V', 'E'];
    const nivel = orden[(orden.indexOf(p[rolIdx]) + 1) % 3];
    await this.usuariosDao.establecerPermiso(modulo, rolIdx, nivel);
    this.permisosCache.update((permisos) => ({ ...permisos, [modulo]: permisos[modulo].map((actual, i) => i === rolIdx ? nivel : actual) }));
    return { ok: true };
  }

  async autorizarGoogle(d: DatosUsuario): Promise<Res<{ u: Usuario }>> {
    const a = this.autorizar('Usuarios y roles');
    if (!a.ok) return a;
    const err = [
      ['nombre', Validar.nombre(d.nombre)],
      ['mail', Validar.correo(d.mail)],
      ['user', Validar.usuario(d.user)],
    ].find((r) => r[1]);
    if (err) return { ok: false, campo: err[0], error: err[1] };
    if (!(ROLES as readonly string[]).includes(d.rol)) return { ok: false, campo: 'rol', error: 'Selecciona un rol válido.' };
    if (d.rol === 'Administrador') return { ok: false, campo: 'rol', error: 'El Administrador principal es una cuenta única y no se puede autorizar desde este formulario.' };
    if (d.rol === 'Solo lectura' && (!d.contrasena || d.contrasena.length < 8)) return { ok: false, campo: 'clave', error: 'Asigna una contraseña de al menos 8 caracteres a los usuarios de Solo lectura.' };
    if (d.rol !== 'Solo lectura' && d.contrasena) return { ok: false, campo: 'clave', error: 'La contraseña inicial solo se asigna a usuarios de Solo lectura.' };
    if (d.rol !== 'Administrador') {
      const ids = Array.isArray(d.obras) ? d.obras : [];
      const obras = await this.obrasDao.listar();
      if (ids.some((id) => !obras.some((o) => o.id === id))) return { ok: false, campo: 'obras', error: 'Una de las obras asignadas no existe.' };
      if (obras.length && !ids.length) return { ok: false, campo: 'obras', error: 'Asigna al menos una obra a este usuario.' };
      if (d.rol === 'Supervisor' || d.rol === 'Residente de obra') {
        const campo = d.rol === 'Supervisor' ? 'supervisor' : 'residente';
        const ocupada = obras.find((obra) => ids.some((id) => String(id) === String(obra.id)) && !!obra[campo]?.trim());
        if (ocupada) return { ok: false, campo: 'obras', error: `La obra «${ocupada.nombre}» ya tiene un ${d.rol} asignado. Cada obra admite uno solo.` };
      }
    }
    if (this.usuariosDao.existeUsuario(d.user)) return { ok: false, campo: 'user', error: 'Ese nombre de usuario ya existe.' };
    if (this.usuariosDao.existeCorreo(d.mail)) return { ok: false, campo: 'mail', error: 'Ese correo ya está registrado.' };
    const u: Usuario = {
      id: this.usuariosDao.nuevoId(),
      nombre: d.nombre.trim(),
      user: d.user.trim(),
      mail: d.mail.trim(),
      rol: d.rol as Rol,
      obras: d.rol === 'Administrador' ? 'all' : [...new Set(d.obras || [])],
      activo: !!d.activo,
    };
    const registrada = (await this.usuariosDao.agregar(u, d.rol === 'Solo lectura' ? d.contrasena : undefined)) || u;
    this.usuariosCache.update((usuarios) => usuarios.some((actual) => actual.id === registrada.id) ? usuarios : [...usuarios, registrada]);
    return { ok: true, u: registrada };
  }

  async alternarAcceso(id: Identificador): Promise<Res> {
    const a = this.autorizar('Usuarios y roles');
    if (!a.ok) return a;
    const u = this.usuariosDao.porId(id);
    if (!u) return { ok: false, error: 'Usuario no encontrado.' };
    if (u.activo && u.rol === 'Administrador' && this.usuariosDao.administradoresActivos() <= 1)
      return { ok: false, error: 'No se puede revocar al único administrador activo.' };
    await this.usuariosDao.actualizar({ ...u, activo: !u.activo });
    this.usuariosCache.update((usuarios) => usuarios.map((actual) => actual.id === u.id ? { ...u, activo: !u.activo } : actual));
    return { ok: true };
  }
}



