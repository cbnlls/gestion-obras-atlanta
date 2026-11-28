import { Injectable, inject } from '@angular/core';
import { UsuarioDAO } from '../../dao/usuario.dao';
import { Identificador, MODULOS, Modulo, Nivel, Permisos, ROLES, Rol, Usuario } from '../../modelos/tipos';
import { SUPABASE_CLIENT } from './supabase-client';

@Injectable({ providedIn: 'root' })
export class UsuarioSupabaseDAO implements UsuarioDAO {
  private readonly supabase = inject(SUPABASE_CLIENT);
  private cache: Usuario[] = [];

  nuevoId(): Identificador { return globalThis.crypto.randomUUID(); }

  async listar(): Promise<Usuario[]> {
    const [{ data: perfiles, error }, { data: asignaciones, error: asignError }] = await Promise.all([
      this.supabase.from('perfiles').select('id,nombre,usuario,correo,activo,es_administrador').order('nombre'),
      this.supabase.from('obra_usuarios').select('usuario_id,obra_id,rol'),
    ]);
    if (error) throw new Error(`No se pudieron cargar los perfiles: ${error.message}`);
    if (asignError) throw new Error(`No se pudieron cargar los roles por obra: ${asignError.message}`);
    const users = (perfiles || []).map((p: any) => {
      const roles = (asignaciones || []).filter((a: any) => a.usuario_id === p.id);
      const rol = p.es_administrador ? 'Administrador' : (roles[0]?.rol || 'Solo lectura');
      return { id: p.id, nombre: p.nombre, user: p.usuario, mail: p.correo, rol, activo: p.activo,
        obras: p.es_administrador ? 'all' : roles.map((a: any) => a.obra_id) } as Usuario;
    });
    this.cache = users;
    return users;
  }

  porId(id: Identificador): Usuario | undefined { return this.cache.find((u) => String(u.id) === String(id)); }
  porCorreo(correo: string): Usuario | undefined { const c = correo.trim().toLowerCase(); return this.cache.find((u) => u.mail.toLowerCase() === c); }
  existeUsuario(nombre: string): boolean { const n = nombre.trim().toLowerCase(); return this.cache.some((u) => u.user.toLowerCase() === n); }
  existeCorreo(correo: string): boolean { return !!this.porCorreo(correo); }
  administradoresActivos(): number { return this.cache.filter((u) => u.activo && u.rol === 'Administrador').length; }

  async agregar(usuario: Usuario, contrasena?: string): Promise<Usuario> {
    if (usuario.rol === 'Administrador') throw new Error('El administrador inicial se configura desde Supabase; no se invita desde aquí.');
    const { data, error } = await this.supabase.functions.invoke('invitar-usuario', { body: {
      nombre: usuario.nombre, usuario: usuario.user, correo: usuario.mail, rol: usuario.rol,
      obras: Array.isArray(usuario.obras) ? usuario.obras.map((id) => this.uuid(id)) : [], activo: usuario.activo,
      ...(contrasena ? { contrasena } : {}),
    } });
    if (error) throw new Error(`No se pudo autorizar el acceso de Google: ${await this.mensajeErrorFuncion(error)}`);
    await this.listar();
    const creada = data?.userId ? this.porId(data.userId) : undefined;
    if (!creada) throw new Error('La invitación se procesó, pero no se pudo volver a cargar el perfil creado.');
    return creada;
  }

  async actualizar(usuario: Usuario): Promise<void> {
    const { error } = await this.supabase.from('perfiles').update({ activo: usuario.activo, nombre: usuario.nombre, usuario: usuario.user })
      .eq('id', this.uuid(usuario.id));
    if (error) throw new Error(`No se pudo actualizar el perfil: ${error.message}`);
    this.cache = this.cache.map((u) => String(u.id) === String(usuario.id) ? usuario : u);
  }

  async cargarPermisos(): Promise<Permisos> {
    const { data, error } = await this.supabase.from('permisos_rol').select('rol,modulo,nivel');
    if (error) throw new Error(`No se pudieron cargar los permisos: ${error.message}`);
    const permisos = Object.fromEntries([...MODULOS, 'Aprobar calendario' as Modulo].map((modulo) => [modulo, ROLES.map((rol) => {
      if (rol === 'Administrador') return 'E';
      return (data || []).find((row) => row.rol === rol && row.modulo === modulo)?.nivel || 'N';
    })])) as Permisos;
    return permisos;
  }

  async establecerPermiso(modulo: Modulo, rolIdx: number, nivel: Nivel): Promise<void> {
    const rol = ROLES[rolIdx];
    if (!rol || rol === 'Administrador') throw new Error('El permiso de Administrador no se modifica.');
    const { data: auth, error: authError } = await this.supabase.auth.getUser();
    if (authError || !auth.user) throw new Error('Inicia sesión para cambiar permisos.');
    const { error } = await this.supabase.from('permisos_rol').upsert({ rol, modulo, nivel, actualizado_por: auth.user.id }, { onConflict: 'rol,modulo' });
    if (error) throw new Error(`No se pudo guardar el permiso: ${error.message}`);
  }

  private uuid(id: Identificador): string {
    const value = String(id);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new Error('El identificador no es un UUID válido.');
    return value;
  }

  private async mensajeErrorFuncion(error: { message: string; context?: unknown }): Promise<string> {
    const context = error.context;
    if (context instanceof Response) {
      try {
        const payload = await context.clone().json() as { error?: string; message?: string };
        if (payload.error || payload.message) return payload.error || payload.message || error.message;
      } catch {
        // Si el servidor no devolvió JSON, se conserva el mensaje original de la función.
      }
    }
    return error.message;
  }
}
