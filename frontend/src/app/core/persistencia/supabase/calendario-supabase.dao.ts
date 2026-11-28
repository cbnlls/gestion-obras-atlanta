import { Injectable, inject } from '@angular/core';
import { CalendarioDAO } from '../../dao/calendario.dao';
import { Identificador, ItemCalendario, Obra } from '../../modelos/tipos';
import { SUPABASE_CLIENT } from './supabase-client';

interface VersionRow { id: string; numero: number; estado: 'Borrador' | 'Presentado' | 'Aprobado'; }
interface ItemRow { id: string; codigo: string; tipo: ItemCalendario['type']; descripcion: string; unidad: string | null; metrado: number | string | null; precio_unitario: number | string | null; orden: number; }

/** DAO PostgreSQL para partidas y programación mensual del calendario. */
@Injectable({ providedIn: 'root' })
export class CalendarioSupabaseDAO implements CalendarioDAO {
  private readonly supabase = inject(SUPABASE_CLIENT);

  async listarItems(obra: Obra): Promise<ItemCalendario[]> {
    const { data: version, error: versionError } = await this.supabase.from('calendario_versiones')
      .select('id,numero,estado').eq('obra_id', this.uuid(obra.id)).order('numero', { ascending: false }).limit(1).maybeSingle<VersionRow>();
    if (versionError) throw new Error(`No se pudo leer la versión del calendario: ${versionError.message}`);
    if (!version) return [];
    const { data: rows, error } = await this.supabase.from('calendario_items')
      .select('id,codigo,tipo,descripcion,unidad,metrado,precio_unitario,orden').eq('obra_id', this.uuid(obra.id)).eq('version_id', version.id).order('orden');
    if (error) throw new Error(`No se pudieron cargar las partidas: ${error.message}`);
    const items = (rows || []) as unknown as ItemRow[];
    if (!items.length) return [];
    const { data: meses, error: mesesError } = await this.supabase.from('calendario_meses')
      .select('item_id,periodo,monto').eq('obra_id', this.uuid(obra.id)).eq('version_id', version.id);
    if (mesesError) throw new Error(`No se pudo cargar la programación mensual: ${mesesError.message}`);
    const porItem = new Map<string, Record<string, number>>();
    for (const mes of meses || []) {
      const montos = porItem.get(mes.item_id) || {};
      montos[String(mes.periodo).slice(0, 7)] = Number(mes.monto);
      porItem.set(mes.item_id, montos);
    }
    return items.map((item) => ({
      type: item.tipo, code: item.codigo, desc: item.descripcion,
      ...(item.tipo === 'par' ? {
        id: item.id, und: item.unidad || '', metrado: Number(item.metrado || 0), pu: Number(item.precio_unitario || 0),
        months: porItem.get(item.id) || {},
      } : {}),
    } as ItemCalendario));
  }

  async guardarItems(obra: Obra, items: ItemCalendario[]): Promise<void> {
    const obraId = this.uuid(obra.id);
    const { data: auth, error: authError } = await this.supabase.auth.getUser();
    if (authError || !auth.user) throw new Error('Inicia sesión para guardar el calendario.');
    let { data: version, error } = await this.supabase.from('calendario_versiones').select('id,numero,estado')
      .eq('obra_id', obraId).order('numero', { ascending: false }).limit(1).maybeSingle<VersionRow>();
    if (error) throw new Error(`No se pudo consultar el calendario: ${error.message}`);
    if (!version) {
      const inserted = await this.supabase.from('calendario_versiones').insert({ obra_id: obraId, numero: 1, estado: 'Borrador', creado_por: auth.user.id })
        .select('id,numero,estado').single<VersionRow>();
      if (inserted.error) throw new Error(`No se pudo crear el calendario: ${inserted.error.message}`);
      version = inserted.data;
    }
    if (version.estado !== 'Borrador') throw new Error('El calendario está presentado o aprobado. Abre una nueva versión antes de modificarlo.');
    const existing = await this.supabase.from('calendario_items').select('id,codigo').eq('obra_id', obraId).eq('version_id', version.id);
    if (existing.error) throw new Error(`No se pudieron consultar las partidas existentes: ${existing.error.message}`);
    const idPorCodigoExistente = new Map((existing.data || []).map((item) => [item.codigo, item.id]));
    const idPorCodigo = new Map(items.map((item) => [item.code, idPorCodigoExistente.get(item.code) || globalThis.crypto.randomUUID()]));
    const rows = items.map((item, orden) => ({
      id: idPorCodigo.get(item.code)!, obra_id: obraId, version_id: version!.id, codigo: item.code, tipo: item.type,
      descripcion: item.desc, unidad: item.type === 'par' ? item.und : null,
      metrado: item.type === 'par' ? item.metrado : null,
      precio_unitario: item.type === 'par' ? item.pu : null, orden,
    }));
    if (rows.length) {
      const savedItems = await this.supabase.from('calendario_items').upsert(rows, { onConflict: 'version_id,codigo' });
      if (savedItems.error) throw new Error(`No se pudieron guardar las partidas: ${savedItems.error.message}`);
    }
    const months = items.flatMap((item, index) => item.type === 'par'
      ? Object.entries(item.months || {}).map(([periodo, monto]) => ({ obra_id: obraId, version_id: version!.id, item_id: idPorCodigo.get(item.code)!, periodo: `${periodo}-01`, monto }))
      : []);
    if (months.length) {
      const savedMonths = await this.supabase.from('calendario_meses').upsert(months, { onConflict: 'item_id,periodo' });
      if (savedMonths.error) throw new Error(`Las partidas se guardaron, pero no sus montos mensuales: ${savedMonths.error.message}`);
    }

    // Escribe primero el estado nuevo; limpia lo quitado al final para conservar el calendario
    // si una escritura intermedia falla. Los meses se reemplazan por item y periodo.
    const existingIds = (existing.data || []).map((item) => item.id as string);
    const existingMonths = existingIds.length
      ? await this.supabase.from('calendario_meses').select('item_id,periodo').in('item_id', existingIds)
      : { data: [], error: null };
    if (existingMonths.error) throw new Error(`No se pudieron consultar los montos existentes: ${existingMonths.error.message}`);
    const monthKeys = new Set(months.map((month) => `${month.item_id}:${month.periodo}`));
    const obsoleteByItem = new Map<string, string[]>();
    for (const month of existingMonths.data || []) {
      const itemId = String(month.item_id);
      const period = String(month.periodo).slice(0, 10);
      if (monthKeys.has(`${itemId}:${period}`)) continue;
      const periods = obsoleteByItem.get(itemId) || [];
      periods.push(period);
      obsoleteByItem.set(itemId, periods);
    }
    for (const [itemId, periods] of obsoleteByItem) {
      const removedMonths = await this.supabase.from('calendario_meses').delete().eq('item_id', itemId).in('periodo', periods);
      if (removedMonths.error) throw new Error(`No se pudieron quitar montos mensuales antiguos: ${removedMonths.error.message}`);
    }

    const retainedCodes = new Set(items.map((item) => item.code));
    const obsoleteIds = (existing.data || []).filter((item) => !retainedCodes.has(item.codigo)).map((item) => item.id as string);
    if (obsoleteIds.length) {
      const removedItems = await this.supabase.from('calendario_items').delete().eq('obra_id', obraId).eq('version_id', version.id).in('id', obsoleteIds);
      if (removedItems.error) throw new Error(`No se pudieron quitar partidas eliminadas: ${removedItems.error.message}`);
    }
  }

  nuevoId(): Identificador { return globalThis.crypto.randomUUID(); }

  private uuid(id: Identificador): string {
    const value = String(id);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new Error('El identificador no es un UUID válido.');
    return value;
  }
}
