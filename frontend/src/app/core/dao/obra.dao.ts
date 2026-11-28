import { InjectionToken } from '@angular/core';
import { Identificador, Obra } from '../modelos/tipos';

/** Contrato de persistencia para obras. Los servicios de dominio dependen de este contrato,
 * no de localStorage, Supabase ni de la implementación concreta. */
export interface ObraDAO {
  listar(): Promise<Obra[]>;
  obtenerActiva(): Obra | null;
  seleccionar(id: Identificador): Obra | null;
  programacion(obra: Obra): Record<string, number>;
  guardarProgramacion(obra: Obra, programacion: Record<string, number>): Promise<void>;
  nuevoId(): Identificador;
  normalizar(obra: Obra): Obra;
  crear(obra: Obra): Promise<void>;
  actualizar(obra: Obra): Promise<void>;
  guardarCambios(): void;
}

export const OBRA_DAO = new InjectionToken<ObraDAO>('OBRA_DAO');

