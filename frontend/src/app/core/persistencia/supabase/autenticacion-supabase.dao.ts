import { Injectable, inject } from '@angular/core';
import type { AuthError, SupabaseClient } from '@supabase/supabase-js';
import type { Sesion } from '../../modelos/tipos';
import type { AutenticacionDAO } from '../../dao/autenticacion.dao';
import { SUPABASE_CLIENT } from './supabase-client';

interface PerfilAutenticado {
  id: string;
  nombre: string;
  activo: boolean;
  es_administrador: boolean;
}

/** Adaptador de Supabase Auth. El perfil y su estado activo se verifican antes de abrir la aplicación. */
@Injectable({ providedIn: 'root' })
export class AutenticacionSupabaseDAO implements AutenticacionDAO {
  private readonly supabase = inject(SUPABASE_CLIENT);

  async iniciarSesionConGoogle(): Promise<void> {
    const { error } = await this.supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/login`,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw this.errorAutenticacion(error);
  }

  async iniciarSesionConCorreo(correo: string, contrasena: string): Promise<Sesion> {
    const { data, error } = await this.supabase.auth.signInWithPassword({ email: correo, password: contrasena });
    if (error) throw this.errorAutenticacion(error);
    if (!data.user) throw new Error('No se pudo validar la cuenta.');
    try {
      return await this.cargarPerfil(data.user.id);
    } catch (errorPerfil) {
      await this.supabase.auth.signOut();
      throw errorPerfil;
    }
  }

  async restaurarSesion(): Promise<Sesion | null> {
    const { data, error } = await this.supabase.auth.getSession();
    if (error) throw this.errorAutenticacion(error);
    const userId = data.session?.user.id;
    if (!userId) return null;

    try {
      return await this.cargarPerfil(userId);
    } catch {
      await this.supabase.auth.signOut();
      return null;
    }
  }

  async cerrarSesion(): Promise<void> {
    const { error } = await this.supabase.auth.signOut();
    if (error) throw this.errorAutenticacion(error);
  }

  private async cargarPerfil(userId: string): Promise<Sesion> {
    const [{ data: auth, error: authError }, { data: claimsData, error: claimsError }] = await Promise.all([
      this.supabase.auth.getUser(), this.supabase.auth.getClaims(),
    ]);
    if (authError || !auth.user) throw new Error('La sesión de Google ya no está vigente.');
    if (claimsError) throw new Error(`No se pudo validar el método de acceso: ${claimsError.message}`);
    const providers = auth.user.app_metadata?.providers;
    const amr = claimsData?.claims?.amr;
    const metodo = Array.isArray(amr) ? amr.map((item: any) => item?.method) : [];
    const accesoGoogle = Array.isArray(providers) && providers.includes('google') && metodo.includes('oauth');
    const accesoPassword = metodo.includes('password');
    const { data, error } = await this.supabase
      .from('perfiles')
      .select('id,nombre,activo,es_administrador')
      .eq('id', userId)
      .maybeSingle<PerfilAutenticado>();

    if (error) throw new Error(`No se pudo validar el perfil en Supabase: ${error.message}`);
    if (!data) throw new Error('La cuenta no tiene un perfil habilitado en el sistema. Contacta al administrador.');
    if (!data.activo) throw new Error('La cuenta todavía no está activada por el administrador.');
    if (data.es_administrador) {
      if (!accesoGoogle) throw new Error('La cuenta Administrador debe ingresar con Google.');
      return { nombre: data.nombre, rol: 'Administrador', userId: data.id };
    }
    const { data: asignaciones, error: asignacionError } = await this.supabase.from('obra_usuarios').select('rol').eq('usuario_id', userId);
    if (asignacionError) throw new Error(`No se pudo validar el rol asignado: ${asignacionError.message}`);
    const roles = (asignaciones || []).map((asignacion) => asignacion.rol);
    const soloLectura = roles.length > 0 && roles.every((rol) => rol === 'Solo lectura');
    if (!accesoGoogle && !(accesoPassword && soloLectura)) {
      throw new Error('Correo y contraseña solo están habilitados para cuentas de Solo lectura. Para los demás roles, ingresa con Google.');
    }
    const rol = asignaciones?.[0]?.rol;
    if (rol !== 'Residente de obra' && rol !== 'Supervisor' && rol !== 'Solo lectura') {
      throw new Error('La cuenta está activa, pero todavía no tiene un rol asignado a ninguna obra. Contacta al Administrador.');
    }
    return { nombre: data.nombre, rol, userId: data.id };
  }

  private errorAutenticacion(error: AuthError): Error {
    if (error.status === 400 || error.status === 401) return new Error('Correo o contraseña incorrectos, o el tipo de acceso no corresponde a tu rol.');
    return new Error(`No se pudo iniciar sesión con Supabase: ${error.message}`);
  }
}
