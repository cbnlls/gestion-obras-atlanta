import { InjectionToken } from '@angular/core';
import { Sesion } from '../modelos/tipos';

/** Operaciones de identidad. Cada proveedor implementa este contrato para su autenticador. */
export interface AutenticacionDAO {
  iniciarSesionConGoogle(): Promise<void>;
  iniciarSesionConCorreo(correo: string, contrasena: string): Promise<Sesion>;
  restaurarSesion(): Promise<Sesion | null>;
  cerrarSesion(): Promise<void>;
}

export const AUTENTICACION_DAO = new InjectionToken<AutenticacionDAO>('AUTENTICACION_DAO');
