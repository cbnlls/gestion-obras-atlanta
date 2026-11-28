import { Injectable } from '@angular/core';
import { SesionDAO } from '../../dao/sesion.dao';
import { Sesion } from '../../modelos/tipos';

/** La sesión de interfaz vive solo en memoria; la sesión persistente y tokens los conserva Supabase Auth. */
@Injectable({ providedIn: 'root' })
export class SesionMemoriaDAO implements SesionDAO {
  private sesion: Sesion = { nombre: '', rol: null, userId: null };
  obtener(): Sesion { return this.sesion; }
  establecer(sesion: Sesion): void { this.sesion = sesion; }
}
