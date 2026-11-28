import { InjectionToken } from '@angular/core';
import { Identificador, Obra, Pago, Trabajador } from '../modelos/tipos';

export interface PersonalDAO {
  listarTrabajadores(obra: Obra): Promise<Trabajador[]>;
  listarPagos(obra: Obra): Promise<Pago[]>;
  agregarTrabajador(obra: Obra, trabajador: Trabajador): Promise<void>;
  actualizarTrabajador(obra: Obra, trabajador: Trabajador): Promise<void>;
  agregarPago(obra: Obra, pago: Pago): Promise<void>;
  nuevoId(): Identificador;
}

export const PERSONAL_DAO = new InjectionToken<PersonalDAO>('PERSONAL_DAO');

