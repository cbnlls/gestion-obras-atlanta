import { InjectionToken } from '@angular/core';
import { Identificador, Obra, Valorizacion } from '../modelos/tipos';

export interface ValorizacionDAO {
  listarPorObra(obra: Obra): Promise<Valorizacion[]>;
  agregar(obra: Obra, valorizacion: Valorizacion): Promise<void>;
  actualizar(obra: Obra, valorizacion: Valorizacion): Promise<void>;
  nuevoId(): Identificador;
}

export const VALORIZACION_DAO = new InjectionToken<ValorizacionDAO>('VALORIZACION_DAO');

