import { Injectable, inject } from '@angular/core';
import { ArchivoDAO, RegistroArchivo } from '../../dao/archivo.dao';
import { Identificador } from '../../modelos/tipos';
import { SUPABASE_CLIENT } from './supabase-client';

@Injectable({ providedIn: 'root' })
export class ArchivoSupabaseDAO implements ArchivoDAO {
  private readonly supabase = inject(SUPABASE_CLIENT);
  disponible(): boolean { return typeof Blob !== 'undefined' && typeof globalThis.crypto?.randomUUID === 'function'; }

  async guardar(archivo: Omit<RegistroArchivo, 'id'>, contexto?: { obraId: Identificador; cartaId: Identificador; subidoPor: string }): Promise<Identificador> {
    if (!contexto) throw new Error('Para guardar un documento se requiere asociarlo a una carta de obra.');
    const obraId = this.uuid(contexto.obraId), cartaId = this.uuid(contexto.cartaId);
    const { data: auth, error: authError } = await this.supabase.auth.getUser();
    if (authError || !auth.user) throw new Error('Inicia sesión para subir documentos.');
    const id = globalThis.crypto.randomUUID();
    const path = `${obraId}/${cartaId}/${id}`;
    const metadata = await this.supabase.from('carta_archivos').insert({ id, obra_id: obraId, carta_id: cartaId, ruta_storage: path,
      nombre_archivo: archivo.nombre, mime_type: archivo.mime, bytes: archivo.tamano, subido_por: auth.user.id });
    if (metadata.error) throw new Error(`No se pudo registrar el documento: ${metadata.error.message}`);
    const blob = new Blob([archivo.buffer], { type: archivo.mime });
    const uploaded = await this.supabase.storage.from('cartas-fianza').upload(path, blob, { contentType: archivo.mime, upsert: false });
    if (uploaded.error) {
      await this.supabase.from('carta_archivos').delete().eq('id', id);
      throw new Error(`No se pudo subir el documento: ${uploaded.error.message}`);
    }
    return id;
  }

  async obtener(id: Identificador): Promise<RegistroArchivo | undefined> {
    const { data: meta, error } = await this.supabase.from('carta_archivos').select('id,ruta_storage,nombre_archivo,mime_type,bytes').eq('id', this.uuid(id)).maybeSingle();
    if (error) throw new Error(`No se pudo consultar el documento: ${error.message}`);
    if (!meta) return undefined;
    const { data: file, error: downloadError } = await this.supabase.storage.from('cartas-fianza').download(meta.ruta_storage);
    if (downloadError || !file) throw new Error(`No se pudo descargar el documento: ${downloadError?.message || 'archivo no disponible'}`);
    return { id: meta.id, nombre: meta.nombre_archivo, mime: meta.mime_type, tamano: Number(meta.bytes), buffer: await file.arrayBuffer() };
  }

  private uuid(id: Identificador): string {
    const value = String(id);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new Error('El identificador no es un UUID válido.');
    return value;
  }
}
