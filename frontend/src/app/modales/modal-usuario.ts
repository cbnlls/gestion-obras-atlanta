import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup } from '@angular/forms';
import { startWith } from 'rxjs';
import { ObraModelo } from '../core/modelos/obra-modelo';
import { Identificador, ROLES_INVITABLES } from '../core/modelos/tipos';
import { UsuarioModelo } from '../core/modelos/usuario-modelo';
import { FORM_IMPORTS } from '../shared/forms';
import { campo } from '../shared/forms/tipos';
import { falla, valido } from '../shared/forms/utiles';
import { ModalServicio } from '../shared/servicios/modal';
import { Toast } from '../shared/servicios/toast';

/** Autoriza cuentas de Google y cuentas Solo lectura con contraseña, sin enviar correos. */
@Component({
  selector: 'app-modal-usuario',
  imports: [...FORM_IMPORTS],
  template: `
    <app-modal titulo="Autorizar usuario" ancho>
      <form [formGroup]="form" class="row g-3" autocomplete="off">
        <app-campo label="Nombre completo" req><input class="form-control" formControlName="nombre" appTipo="nombre" placeholder="Ej.: Patricia Vega Lozano" /></app-campo>
        <app-campo label="Correo de Google autorizado" req><input class="form-control" formControlName="mail" appTipo="correo" placeholder="Ej.: nombre@gmail.com" /></app-campo>
        <app-campo label="Nombre de usuario" req><input class="form-control" formControlName="user" appTipo="usuario" placeholder="Ej.: pvega" /></app-campo>
        <app-campo label="Rol" req>
          <select class="form-select" formControlName="rol">
            <option value="">Seleccione...</option>
            @for (r of roles; track r) {
              <option [value]="r">{{ r }}</option>
            }
          </select>
        </app-campo>
        @if (esSoloLectura()) {
          <app-campo label="Contraseña inicial" req><input class="form-control" type="password" formControlName="contrasena" autocomplete="new-password" minlength="8" placeholder="Mínimo 8 caracteres" /></app-campo>
          <app-campo label="Confirmar contraseña" req><input class="form-control" type="password" formControlName="confirmar" autocomplete="new-password" minlength="8" /></app-campo>
          <p class="small text-body-secondary mb-0">El usuario iniciará sesión escribiendo este correo y contraseña. No se enviará ningún correo.</p>
        }
        <div class="fld col-12" [class.bad]="obrasFalta()">
          <label class="form-label small fw-semibold mb-1">Obras asignadas <span class="text-danger">*</span></label>
          <div class="chips d-flex flex-wrap gap-2 p-2 border rounded">
            @for (o of obras.todas(); track o.id) {
              <button type="button" class="btn btn-sm" [class]="seleccionada(o.id) ? 'btn-warning active' : 'btn-outline-secondary'" (click)="alternar(o.id)">{{ o.nombre }}</button>
            } @empty {
              <span class="small text-body-secondary">Aún no hay obras; podrás asignarlas después.</span>
            }
          </div>
          <div class="invalid-feedback">Selecciona al menos una obra.</div>
        </div>
        <div class="col-12">
          <div class="form-check form-switch">
            <input class="form-check-input" type="checkbox" role="switch" id="swAct" [checked]="activo()" (change)="activo.set($any($event.target).checked)" />
            <label class="form-check-label" for="swAct">{{ activo() ? 'Acceso activo' : 'Sin acceso' }}</label>
          </div>
        </div>
      </form>
      <div pie>
        <button type="button" class="btn btn-outline-secondary" (click)="modal.cerrar()">Cancelar</button>
        <button type="button" class="btn btn-warning" (click)="guardar()">Autorizar usuario</button>
      </div>
    </app-modal>
  `,
})
export class ModalUsuario {
  protected readonly modal = inject(ModalServicio);
  protected readonly obras = inject(ObraModelo);
  private readonly usuarios = inject(UsuarioModelo);
  private readonly toast = inject(Toast);
  protected readonly roles = ROLES_INVITABLES;

  protected readonly seleccion = signal<Identificador[]>([]);
  protected readonly activo = signal(true);
  private readonly intento = signal(false);

  protected readonly form = new FormGroup({
    nombre: campo('nombre', { req: true }),
    mail: campo('correo', { req: true }),
    user: campo('usuario', { req: true }),
    rol: campo(null, { req: true }),
    contrasena: new FormControl('', { nonNullable: true }),
    confirmar: new FormControl('', { nonNullable: true }),
  });
  private readonly rol = toSignal(this.form.controls.rol.valueChanges.pipe(startWith('')), { initialValue: '' });
  protected readonly esSoloLectura = computed(() => this.rol() === 'Solo lectura');

  /** Todos los roles salvo Administrador (que ve todas las obras) necesitan al menos una obra, si ya existen obras. */
  private readonly necesitaObras = computed(() => this.obras.hay() && this.rol() !== 'Administrador');
  protected readonly obrasFalta = computed(() => this.intento() && this.necesitaObras() && !this.seleccion().length);

  protected seleccionada(id: Identificador): boolean {
    return this.seleccion().includes(id);
  }
  protected alternar(id: Identificador): void {
    this.seleccion.update((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  protected async guardar(): Promise<void> {
    this.intento.set(true);
    const ok = valido(this.form);
    if (!ok || this.obrasFalta()) return;
    const v = this.form.getRawValue();
    if (this.esSoloLectura() && v.contrasena.length < 8) { this.toast.mostrar('La contraseña de Solo lectura debe tener al menos 8 caracteres.'); return; }
    if (this.esSoloLectura() && v.contrasena !== v.confirmar) { this.toast.mostrar('Las contraseñas no coinciden.'); return; }
    try {
      const r = await this.usuarios.autorizarGoogle({ nombre: v.nombre, user: v.user, mail: v.mail, rol: v.rol, obras: this.seleccion(), activo: this.activo(), contrasena: this.esSoloLectura() ? v.contrasena : undefined });
      if (falla(r, this.form, this.toast)) return;
      this.modal.cerrar(true);
      this.toast.mostrar(this.esSoloLectura() ? 'Acceso de Solo lectura creado' : 'Acceso de Google autorizado');
    } catch (e) {
      this.toast.mostrar('No se pudo crear el usuario: ' + ((e as Error).message || 'error desconocido'));
    }
  }
}

