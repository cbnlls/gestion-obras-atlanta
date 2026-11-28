import { Injectable, signal } from '@angular/core';

/** Señal común para recalcular la interfaz después de una operación de datos. */
@Injectable({ providedIn: 'root' })
export class EstadoAplicacion {
  private readonly revisionInterna = signal(0);
  readonly revision = this.revisionInterna.asReadonly();

  notificarCambio(): void {
    this.revisionInterna.update((revision) => revision + 1);
  }
}

