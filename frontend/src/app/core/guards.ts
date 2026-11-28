import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Modulo } from './modelos/tipos';
import { UsuarioModelo } from './modelos/usuario-modelo';
import { Toast } from '../shared/servicios/toast';

/** Solo entra a la aplicación quien tiene sesión; si no, va al login. */
export const sesionGuard: CanActivateFn = () => inject(UsuarioModelo).haySesion() || inject(Router).createUrlTree(['/login']);

/** Quien ya tiene sesión no necesita ver el login. */
export const loginGuard: CanActivateFn = () => !inject(UsuarioModelo).haySesion() || inject(Router).createUrlTree(['/dashboard']);

/** El rol de la sesión debe poder ver el módulo de la pantalla. */
export const moduloGuard =
  (modulo: Modulo): CanActivateFn =>
  async () => {
    const usuarios = inject(UsuarioModelo);
    const router = inject(Router);
    const toast = inject(Toast);
    try {
      await usuarios.cargarPermisos();
    } catch (error) {
      toast.mostrar('No se pudieron validar los permisos en Supabase: ' + ((error as Error).message || 'error desconocido'));
      return router.createUrlTree(['/dashboard']);
    }
    if (usuarios.puede(modulo, 'ver')) return true;
    toast.mostrar(`Tu rol no tiene acceso a «${modulo}».`);
    return router.createUrlTree(['/dashboard']);
  };

