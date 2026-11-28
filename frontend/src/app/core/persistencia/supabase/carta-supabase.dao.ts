import { Injectable, inject } from '@angular/core';
import { CartaDAO } from '../../dao/carta.dao';
import { Carta, Identificador, Obra } from '../../modelos/tipos';
import { SUPABASE_CLIENT } from './supabase-client';

@Injectable({ providedIn: 'root' })
export class CartaSupabaseDAO implements CartaDAO {
  private readonly supabase = inject(SUPABASE_CLIENT);

  async listarPorObra(obra: Obra): Promise<Carta[]> {
    const obraId = this.uuid(obra.id);
    const { data: rows, error } = await this.supabase.from('cartas_fianza').select('id,numero,tipo,banco,monto,fecha_emision,fecha_vencimiento,sustituida_por').eq('obra_id', obraId).order('fecha_emision');
    if (error) throw new Error(`No se pudieron cargar las cartas: ${error.message}`);
    if (!rows?.length) return [];
    const { data: docs, error: docsError } = await this.supabase.from('carta_archivos').select('id,carta_id,nombre_archivo,mime_type,bytes,subido_en,perfiles:perfiles!carta_archivos_subido_por_fkey(nombre)').eq('obra_id', obraId);
    if (docsError) throw new Error(`No se pudieron cargar los documentos de las cartas: ${docsError.message}`);
    const porCarta = new Map<string, any[]>();
    for (const doc of docs || []) { const list = porCarta.get(doc.carta_id) || []; list.push(doc); porCarta.set(doc.carta_id, list); }
    return rows.map((r) => ({ id: r.id, num: r.numero, tipo: r.tipo, banco: r.banco, monto: Number(r.monto), emision: r.fecha_emision,
      vence: r.fecha_vencimiento, sustituida: !!r.sustituida_por,
      docs: (porCarta.get(r.id) || []).map((d) => ({ id: d.id, nombre: d.nombre_archivo,
        tipo: d.mime_type === 'application/pdf' ? 'pdf' : d.mime_type === 'image/png' ? 'png' : 'jpg', tamano: Number(d.bytes),
        fecha: d.subido_en.slice(0, 10), usuario: Array.isArray(d.perfiles) ? d.perfiles[0]?.nombre || '' : d.perfiles?.nombre || '' })),
    } as Carta));
  }

  async registrar(obra: Obra, carta: Carta, sustituyeId?: Identificador): Promise<void> {
    const { data: auth, error: authError } = await this.supabase.auth.getUser();
    if (authError || !auth.user) throw new Error('Inicia sesión para registrar cartas.');
    const obraId = this.uuid(obra.id), cartaId = this.uuid(carta.id);
    const inserted = await this.supabase.from('cartas_fianza').insert({ id: cartaId, obra_id: obraId, numero: carta.num, tipo: carta.tipo,
      banco: carta.banco, monto: carta.monto, fecha_emision: carta.emision, fecha_vencimiento: carta.vence, creada_por: auth.user.id });
    if (inserted.error) throw new Error(`No se pudo registrar la carta: ${inserted.error.message}`);
    if (sustituyeId != null) {
      const updated = await this.supabase.from('cartas_fianza').update({ sustituida_por: cartaId }).eq('obra_id', obraId).eq('id', this.uuid(sustituyeId));
      if (updated.error) {
        await this.supabase.from('cartas_fianza').delete().eq('id', cartaId);
        throw new Error(`Se registró la carta nueva, pero no se pudo marcar la anterior como sustituida: ${updated.error.message}`);
      }
    }
  }

  async actualizar(obra: Obra, carta: Carta): Promise<void> {
    const { error } = await this.supabase.from('cartas_fianza').update({ numero: carta.num, tipo: carta.tipo, banco: carta.banco,
      monto: carta.monto, fecha_emision: carta.emision, fecha_vencimiento: carta.vence }).eq('obra_id', this.uuid(obra.id)).eq('id', this.uuid(carta.id));
    if (error) throw new Error(`No se pudo actualizar la carta: ${error.message}`);
  }

  nuevoId(): Identificador { return globalThis.crypto.randomUUID(); }
  private uuid(id: Identificador): string {
    const value = String(id);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new Error('El identificador no es un UUID válido.');
    return value;
  }
}
