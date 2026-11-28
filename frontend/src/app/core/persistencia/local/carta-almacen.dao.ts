import { Injectable, inject } from '@angular/core';
import { Almacen } from './almacen';
import { Carta, Obra } from '../../modelos/tipos';
import { CartaDAO } from '../../dao/carta.dao';

/** Adaptador de cartas de fianza al almacén local actual. */
@Injectable({ providedIn: 'root' })
export class CartaAlmacenDAO implements CartaDAO {
  private readonly almacen = inject(Almacen);

  async listarPorObra(obra: Obra): Promise<Carta[]> {
    return obra.data.cartas;
  }

  async registrar(obra: Obra, carta: Carta, sustituyeId?: number): Promise<void> {
    if (sustituyeId != null) {
      const base = obra.data.cartas.find((actual) => actual.id === sustituyeId);
      if (base) Object.assign(base, { sustituida: true });
    }
    obra.data.cartas.push(carta);
    this.almacen.cambio();
  }

  async actualizar(obra: Obra, carta: Carta): Promise<void> {
    const indice = obra.data.cartas.findIndex((actual) => actual.id === carta.id);
    if (indice >= 0) obra.data.cartas[indice] = carta;
    this.almacen.cambio();
  }

  nuevoId(): number {
    return this.almacen.nuevoId();
  }

}


