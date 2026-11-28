import { Injectable, inject } from '@angular/core';
import { Almacen } from './almacen';
import { Obra, Valorizacion } from '../../modelos/tipos';
import { ValorizacionDAO } from '../../dao/valorizacion.dao';

/** Adaptador de valorizaciones al agregado de obra que hoy persiste Almacen. */
@Injectable({ providedIn: 'root' })
export class ValorizacionAlmacenDAO implements ValorizacionDAO {
  private readonly almacen = inject(Almacen);

  async listarPorObra(obra: Obra): Promise<Valorizacion[]> {
    return obra.data.vals;
  }

  async agregar(obra: Obra, valorizacion: Valorizacion): Promise<void> {
    obra.data.vals.push(valorizacion);
    this.almacen.cambio();
  }

  async actualizar(obra: Obra, valorizacion: Valorizacion): Promise<void> {
    const indice = obra.data.vals.findIndex((actual) => actual.n === valorizacion.n);
    if (indice >= 0) obra.data.vals[indice] = valorizacion;
    this.almacen.cambio();
  }

  nuevoId(): number {
    return this.almacen.nuevoId();
  }

}


