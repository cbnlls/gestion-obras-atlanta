import { Injectable, inject } from '@angular/core';
import { Almacen } from './almacen';
import { ItemCalendario, Obra } from '../../modelos/tipos';
import { CalendarioDAO } from '../../dao/calendario.dao';

/** Adaptador de partidas del calendario al almacén local actual. */
@Injectable({ providedIn: 'root' })
export class CalendarioAlmacenDAO implements CalendarioDAO {
  private readonly almacen = inject(Almacen);

  async listarItems(obra: Obra): Promise<ItemCalendario[]> {
    return obra.data.cal;
  }

  async guardarItems(obra: Obra, items: ItemCalendario[]): Promise<void> {
    obra.data.cal = items;
    this.almacen.cambio();
  }

  nuevoId(): number {
    return this.almacen.nuevoId();
  }

}


