import { Component, OnInit, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { UsuarioModelo } from '../core/modelos/usuario-modelo';
import { campo } from '../shared/forms/tipos';
import { falla, valido } from '../shared/forms/utiles';
import { Toast } from '../shared/servicios/toast';
import { Ico } from '../shared/ui/ico';

const BENEFICIOS = ['Monitoreo de avance en tiempo real', 'Alertas automáticas de vencimiento de garantías', 'Control centralizado de mano de obra', 'Dashboard con KPIs de todas tus obras'];

/** Inicio de sesión: la pantalla delega la autenticación al modelo de usuarios. */
@Component({
  selector: 'app-login',
  imports: [Ico, ReactiveFormsModule],
  template: `
    <section class="row g-0 min-vh-100">
      <div class="col-lg-6 d-none d-lg-flex login-l">
        <div class="logo p-0"><span class="logo-ic"><app-ico n="logo" [s]="17" /></span>Atlanta EIRL.</div>
        <h1>Gestión integral<br />de obras</h1>
        <p class="lead">Valorizaciones, avance físico, personal y cartas de fianza en un solo lugar.</p>
        <ul class="checks">
          @for (t of beneficios; track t) {
            <li><span class="tick"><app-ico n="check" [s]="12" [sw]="2.6" /></span>{{ t }}</li>
          }
        </ul>
        <div class="login-foot">© 2026 Cimiento · Gestión de obras</div>
      </div>
      <div class="col-12 col-lg-6 d-flex align-items-center justify-content-center p-4">
        <div class="login-form">
          <h2 class="h4 fw-bold mb-1">Bienvenido de vuelta</h2>
          <p class="text-body-secondary mb-4">Ingresa con Google o usa correo y contraseña si tu rol es Solo lectura.</p>
          <button class="btn btn-light border w-100 py-2 d-flex align-items-center justify-content-center gap-2" type="button" (click)="ingresarConGoogle()" [disabled]="ocupado()">
            @if (ocupado()) { <span class="spinner-border spinner-border-sm" aria-hidden="true"></span>Conectando… } @else { <span class="google-g" aria-hidden="true">G</span> Continuar con Google }
          </button>
          <div class="d-flex align-items-center gap-2 my-4 text-body-secondary small"><span class="flex-grow-1 border-top"></span>Solo lectura<span class="flex-grow-1 border-top"></span></div>
          <form [formGroup]="form" (ngSubmit)="ingresarConCorreo()" class="d-grid gap-3" novalidate>
            <label class="form-label mb-0">Correo electrónico
              <input class="form-control mt-1" type="email" formControlName="mail" autocomplete="username" placeholder="correo@gmail.com" />
            </label>
            <label class="form-label mb-0">Contraseña
              <input class="form-control mt-1" type="password" formControlName="pass" autocomplete="current-password" />
            </label>
            <button class="btn btn-warning w-100 py-2" type="submit" [disabled]="ocupado()">
              @if (ocupado()) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Verificando… } @else { Ingresar como Solo lectura }
            </button>
          </form>
          <p class="small text-body-secondary text-center mt-3 mb-0">Solo entran correos autorizados y con acceso activo.</p>
        </div>
      </div>
    </section>
  `,
})
export class Login implements OnInit {
  private readonly usuarios = inject(UsuarioModelo);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  protected readonly beneficios = BENEFICIOS;
  protected readonly ocupado = signal(false);
  protected readonly form = new FormGroup({ mail: campo('correo', { req: true }), pass: campo(null, { req: true }) });

  ngOnInit(): void {
    const error = this.route.snapshot.queryParamMap.get('error_description') || this.route.snapshot.queryParamMap.get('error');
    if (error) this.toast.mostrar('Google no autorizó el acceso: ' + error.replace(/\+/g, ' '));
  }
  protected async ingresarConGoogle(): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    try {
      const r = await this.usuarios.iniciarSesionConGoogle();
      if (!r.ok) this.toast.mostrar(r.error);
    } finally {
      this.ocupado.set(false);
    }
  }

  protected async ingresarConCorreo(): Promise<void> {
    if (!valido(this.form) || this.ocupado()) return;
    this.ocupado.set(true);
    try {
      const { mail, pass } = this.form.getRawValue();
      const r = await this.usuarios.iniciarSesionConCorreo(mail, pass);
      if (falla(r, this.form, this.toast)) return;
      this.form.controls.pass.reset('');
      await this.router.navigateByUrl('/dashboard');
    } finally {
      this.ocupado.set(false);
    }
  }
}


