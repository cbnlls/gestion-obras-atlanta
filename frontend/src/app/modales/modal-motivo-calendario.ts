import { Component, inject, signal } from '@angular/core';
import { ModalServicio } from '../shared/servicios/modal';
import { ModalMarco } from '../shared/ui/modal';

interface ConfiguracionMotivo {
  titulo: string;
  etiqueta: string;
  ayuda: string;
  placeholder: string;
  accion: string;
}

/** Pide un motivo para observar el calendario o abrir una reprogramación. */
@Component({
  selector: 'app-modal-motivo-calendario',
  imports: [ModalMarco],
  template: `
    <app-modal [titulo]="config.titulo">
      <div class="d-grid gap-2">
        <label for="motivo-calendario" class="form-label fw-semibold">{{ config.etiqueta }}</label>
        <textarea id="motivo-calendario" class="form-control" rows="3" maxlength="300"
          [value]="motivo()" [placeholder]="config.placeholder"
          (input)="motivo.set($any($event.target).value)"></textarea>
        <div class="d-flex justify-content-between small text-body-secondary">
          <span>{{ config.ayuda }}</span>
          <span>{{ motivo().length }}/300</span>
        </div>
      </div>
      <div pie>
        <button type="button" class="btn btn-outline-secondary" (click)="modal.cerrar()">Cancelar</button>
        <button type="button" class="btn btn-warning" [disabled]="motivo().trim().length < 5" (click)="guardar()">{{ config.accion }}</button>
      </div>
    </app-modal>
  `,
})
export class ModalMotivoCalendario {
  protected readonly modal = inject(ModalServicio);
  protected readonly motivo = signal('');
  protected readonly config = this.modal.param<ConfiguracionMotivo>('config') ?? {
    titulo: 'Motivo', etiqueta: 'Motivo', ayuda: 'Escribe al menos 5 caracteres.', placeholder: '', accion: 'Continuar',
  };

  protected guardar(): void {
    const texto = this.motivo().trim();
    if (texto.length >= 5) this.modal.cerrar(texto);
  }
}

/** Confirma la aprobación que convierte el calendario presentado en línea base bloqueada. */
@Component({
  selector: 'app-modal-confirmacion-calendario',
  imports: [ModalMarco],
  template: `
    <app-modal titulo="Aprobar calendario">
      <p class="mb-0">{{ mensaje }}</p>
      <div pie>
        <button type="button" class="btn btn-outline-secondary" (click)="modal.cerrar(false)">Cancelar</button>
        <button type="button" class="btn btn-success" (click)="modal.cerrar(true)">{{ accion }}</button>
      </div>
    </app-modal>
  `,
})
export class ModalConfirmacionCalendario {
  protected readonly modal = inject(ModalServicio);
  protected readonly mensaje = this.modal.param<string>('mensaje') ?? '';
  protected readonly accion = this.modal.param<string>('accion') ?? 'Confirmar';
}
