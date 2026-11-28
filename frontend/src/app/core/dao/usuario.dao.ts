import { InjectionToken } from '@angular/core';
import { Identificador, Modulo, Permisos, Usuario } from '../modelos/tipos';

/** Acceso a perfiles de aplicación y configuración de permisos.
 * La autenticación y la sesión se separarán en un servicio propio. */
export interface UsuarioDAO {
  nuevoId(): Identificador;
  listar(): Promise<Usuario[]>;
  porId(id: Identificador): Usuario | undefined;
  porCorreo(correo: string): Usuario | undefined;
  existeUsuario(nombre: string): boolean;
  existeCorreo(correo: string): boolean;
  agregar(usuario: Usuario, contrasena?: string): Promise<Usuario | void>;
  actualizar(usuario: Usuario): Promise<void>;
  administradoresActivos(): number;
  cargarPermisos(): Promise<Permisos>;
  establecerPermiso(modulo: Modulo, rolIdx: number, nivel: Permisos[Modulo][number]): Promise<void>;
}

export const USUARIO_DAO = new InjectionToken<UsuarioDAO>('USUARIO_DAO');

