import { Injectable, inject } from '@angular/core';
import { Almacen } from './almacen';
import { Obra, Pago, Trabajador } from '../../modelos/tipos';
import { PersonalDAO } from '../../dao/personal.dao';

/** Adaptador de trabajadores y pagos al almacén local actual. */
@Injectable({ providedIn: 'root' })
export class PersonalAlmacenDAO implements PersonalDAO {
  private readonly almacen = inject(Almacen);

  async listarTrabajadores(obra: Obra): Promise<Trabajador[]> {
    return obra.data.workers;
  }

  async listarPagos(obra: Obra): Promise<Pago[]> {
    return obra.data.pagos;
  }

  async agregarTrabajador(obra: Obra, trabajador: Trabajador): Promise<void> {
    obra.data.workers.push(trabajador);
    this.almacen.cambio();
  }

  async actualizarTrabajador(obra: Obra, trabajador: Trabajador): Promise<void> {
    const indice = obra.data.workers.findIndex((actual) => actual.id === trabajador.id);
    if (indice >= 0) obra.data.workers[indice] = trabajador;
    this.almacen.cambio();
  }

  async agregarPago(obra: Obra, pago: Pago): Promise<void> {
    obra.data.pagos.push(pago);
    this.almacen.cambio();
  }

  nuevoId(): number {
    return this.almacen.nuevoId();
  }

}


