import { InjectionToken } from '@angular/core';
import { Identificador, ItemCalendario, Obra } from '../modelos/tipos';

export interface CalendarioDAO {
  listarItems(obra: Obra): Promise<ItemCalendario[]>;
  guardarItems(obra: Obra, items: ItemCalendario[]): Promise<void>;
  nuevoId(): Identificador;
}

export const CALENDARIO_DAO = new InjectionToken<CalendarioDAO>('CALENDARIO_DAO');

