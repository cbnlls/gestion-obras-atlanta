import { Injectable, inject } from '@angular/core';
import { Almacen } from './almacen';
import { Obra } from '../../modelos/tipos';
import { ObraDAO } from '../../dao/obra.dao';

/** Adaptador temporal que conserva el comportamiento actual del navegador.
 * Al migrar, se reemplaza este adaptador por uno en memoria o uno de Supabase. */
@Injectable({ providedIn: 'root' })
export class ObraAlmacenDAO implements ObraDAO {
  private readonly almacen = inject(Almacen);

  async listar(): Promise<Obra[]> {
    return this.almacen.obras;
  }

  obtenerActiva(): Obra | null {
    return this.almacen.obras.find((obra) => obra.id === this.almacen.obraActivaId) || this.almacen.obras[0] || null;
  }

  seleccionar(id: number): Obra | null {
    this.almacen.obraActivaId = id;
    this.guardarCambios();
    return this.obtenerActiva();
  }

  programacion(obra: Obra): Record<string, number> {
    return obra.programacion || {};
  }

  async guardarProgramacion(obra: Obra, programacion: Record<string, number>): Promise<void> {
    obra.programacion = programacion;
    this.guardarCambios();
  }

  nuevoId(): number {
    return this.almacen.nuevoId();
  }

  normalizar(obra: Obra): Obra {
    return this.almacen.normalizarObra(obra);
  }

  async crear(obra: Obra): Promise<void> {
    this.almacen.obras.push(obra);
    this.almacen.obraActivaId = obra.id;
    this.guardarCambios();
  }

  async actualizar(obra: Obra): Promise<void> {
    const indice = this.almacen.obras.findIndex((actual) => actual.id === obra.id);
    if (indice >= 0) Object.assign(this.almacen.obras[indice], obra);
    this.guardarCambios();
  }

  guardarCambios(): void {
    this.almacen.cambio();
  }
}


