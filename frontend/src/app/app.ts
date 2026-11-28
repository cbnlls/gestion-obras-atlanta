import { NgComponentOutlet } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { EstadoAplicacion } from './core/estado/estado-aplicacion';
import { ObraModelo } from './core/modelos/obra-modelo';
import { UsuarioModelo } from './core/modelos/usuario-modelo';
import { ValorizacionModelo } from './core/modelos/valorizacion-modelo';
import { CalendarioModelo } from './core/modelos/calendario-modelo';
import { PersonalModelo } from './core/modelos/personal-modelo';
import { CartaModelo } from './core/modelos/carta-modelo';
import { hoyIso } from './core/utils/fechas';
import { ModalServicio } from './shared/servicios/modal';
import { Tema } from './shared/servicios/tema';
import { Toast } from './shared/servicios/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, NgComponentOutlet],
  template: `
    @if (cargandoDatos()) {
      <main class="min-vh-100 d-flex flex-column align-items-center justify-content-center gap-3 text-body-secondary" role="status" aria-live="polite">
        <span class="spinner-border text-warning" aria-hidden="true"></span>
        <span>Cargando información del sistema…</span>
      </main>
    } @else {
      <router-outlet />
    }
    @if (modal.actual(); as m) {
      <ng-container *ngComponentOutlet="m.componente" />
    }
    <div class="toast-container position-fixed bottom-0 start-50 translate-middle-x p-3">
      <div class="toast align-items-center text-bg-dark border-0" [class.show]="toast.visible()" role="status" aria-live="polite" aria-atomic="true">
        <div class="d-flex"><div class="toast-body">{{ toast.mensaje() }}</div></div>
      </div>
    </div>
  `,
})
export class App {
  protected readonly modal = inject(ModalServicio);
  protected readonly toast = inject(Toast);
  private readonly router = inject(Router);
  private readonly estadoApp = inject(EstadoAplicacion);
  private readonly obras = inject(ObraModelo);
  private readonly usuarios = inject(UsuarioModelo);
  private readonly valorizaciones = inject(ValorizacionModelo);
  private readonly calendario = inject(CalendarioModelo);
  private readonly personal = inject(PersonalModelo);
  private readonly cartas = inject(CartaModelo);
  protected readonly cargandoDatos = computed(() => this.obras.cargando() || this.usuarios.cargando() || this.valorizaciones.cargando() || this.calendario.cargando() || this.personal.cargando() || this.cartas.cargando());
  private dia = hoyIso();
  private usuarioCargado: string | null = null;

  constructor() {
    inject(Tema).iniciar();
    this.cargarSiAutenticado();
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd)).subscribe(() => this.cargarSiAutenticado());
    // si la pestaña queda abierta de un día para otro, «hoy» y los días para vencer se actualizan con la siguiente acción
    ['click', 'keydown'].forEach((ev) =>
      document.addEventListener(
        ev,
        () => {
          if (hoyIso() !== this.dia) {
            this.dia = hoyIso();
            this.estadoApp.notificarCambio();
          }
        },
        true,
      ),
    );
  }

  private cargarSiAutenticado(): void {
    const sesion = this.usuarios.sesion();
    if (!sesion.rol || sesion.userId == null) { this.usuarioCargado = null; return; }
    const userId = String(sesion.userId);
    if (this.usuarioCargado === userId) return;
    this.usuarioCargado = userId;
    void Promise.all([this.obras.cargar(), this.usuarios.cargar()])
      .then(() => {
        const obras = this.obras.todas();
        return Promise.all([this.valorizaciones.cargar(obras), this.calendario.cargar(obras), this.personal.cargar(obras), this.cartas.cargar(obras)]);
      })
      .catch((e: unknown) => {
        this.usuarioCargado = null;
        this.toast.mostrar('No se pudieron cargar los datos de Supabase: ' + ((e as Error).message || 'error desconocido'));
      });
  }
}


