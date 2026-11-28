import { InjectionToken } from '@angular/core';
import { Carta, Identificador, Obra } from '../modelos/tipos';

export interface CartaDAO {
  listarPorObra(obra: Obra): Promise<Carta[]>;
  registrar(obra: Obra, carta: Carta, sustituyeId?: Identificador): Promise<void>;
  actualizar(obra: Obra, carta: Carta): Promise<void>;
  nuevoId(): Identificador;
}

export const CARTA_DAO = new InjectionToken<CartaDAO>('CARTA_DAO');

