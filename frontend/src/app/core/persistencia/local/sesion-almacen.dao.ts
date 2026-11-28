import { Injectable, inject } from '@angular/core';
import { Sesion } from '../../modelos/tipos';
import { SesionDAO } from '../../dao/sesion.dao';
import { Almacen } from './almacen';

/** Adaptador de sesión temporal para la versión con datos locales. */
@Injectable({ providedIn: 'root' })
export class SesionAlmacenDAO implements SesionDAO {
  private readonly almacen = inject(Almacen);

  obtener(): Sesion {
    return this.almacen.sesion;
  }

  establecer(sesion: Sesion): void {
    this.almacen.sesion = sesion;
  }
}

