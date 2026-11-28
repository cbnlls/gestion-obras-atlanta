import { InjectionToken } from '@angular/core';
import { Sesion } from '../modelos/tipos';

/** Datos mínimos de sesión para la interfaz; Supabase Auth conserva tokens y sesión real. */
export interface SesionDAO {
  obtener(): Sesion;
  establecer(sesion: Sesion): void;
}

export const SESION_DAO = new InjectionToken<SesionDAO>('SESION_DAO');

