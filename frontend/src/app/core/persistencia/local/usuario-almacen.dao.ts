import { Injectable, inject } from '@angular/core';
import { Almacen } from './almacen';
import { Modulo, Nivel, Permisos, Usuario } from '../../modelos/tipos';
import { UsuarioDAO } from '../../dao/usuario.dao';

/** Adaptador del padrón y permisos al almacén actual del navegador. */
@Injectable({ providedIn: 'root' })
export class UsuarioAlmacenDAO implements UsuarioDAO {
  private readonly almacen = inject(Almacen);

  nuevoId(): number {
    return this.almacen.nuevoId();
  }

  async listar(): Promise<Usuario[]> {
    return this.almacen.usuarios;
  }

  porId(id: number): Usuario | undefined {
    return this.almacen.usuarios.find((usuario) => usuario.id === id);
  }

  porCorreo(correo: string): Usuario | undefined {
    const normalizado = correo.trim().toLowerCase();
    return this.almacen.usuarios.find((usuario) => usuario.mail.toLowerCase() === normalizado);
  }

  existeUsuario(nombre: string): boolean {
    const normalizado = nombre.trim().toLowerCase();
    return this.almacen.usuarios.some((usuario) => usuario.user.toLowerCase() === normalizado);
  }

  existeCorreo(correo: string): boolean {
    const normalizado = correo.trim().toLowerCase();
    return this.almacen.usuarios.some((usuario) => usuario.mail.toLowerCase() === normalizado);
  }

  async agregar(usuario: Usuario): Promise<void> {
    this.almacen.usuarios.push(usuario);
    this.almacen.cambio();
  }

  async actualizar(usuario: Usuario): Promise<void> {
    const indice = this.almacen.usuarios.findIndex((actual) => actual.id === usuario.id);
    if (indice >= 0) this.almacen.usuarios[indice] = usuario;
    this.almacen.cambio();
  }

  administradoresActivos(): number {
    return this.almacen.usuarios.filter((usuario) => usuario.activo && usuario.rol === 'Administrador').length;
  }

  async cargarPermisos(): Promise<Permisos> {
    return this.almacen.permisos;
  }

  async establecerPermiso(modulo: Modulo, rolIdx: number, nivel: Nivel): Promise<void> {
    this.almacen.permisos[modulo][rolIdx] = nivel;
    this.almacen.cambio();
  }
}


