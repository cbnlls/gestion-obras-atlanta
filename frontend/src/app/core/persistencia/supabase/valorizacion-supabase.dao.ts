import { Injectable, inject } from '@angular/core';
import { ValorizacionDAO } from '../../dao/valorizacion.dao';
import { Identificador, Obra, Valorizacion } from '../../modelos/tipos';
import { SUPABASE_CLIENT } from './supabase-client';

@Injectable({ providedIn: 'root' })
export class ValorizacionSupabaseDAO implements ValorizacionDAO {
  private readonly supabase = inject(SUPABASE_CLIENT);

  async listarPorObra(obra: Obra): Promise<Valorizacion[]> {
    const { data: heads, error } = await this.supabase.from('valorizaciones').select('id,periodo,dias,version_actual,version_oficial,creada_por')
      .eq('obra_id', this.uuid(obra.id)).order('periodo');
    if (error) throw new Error(`No se pudieron cargar las valorizaciones: ${error.message}`);
    if (!heads?.length) return [];
    const ids = heads.map((head) => head.id);
    const { data: versions, error: versionError } = await this.supabase.from('valorizacion_versiones')
      .select('id,valorizacion_id,version,vb,reajuste,deduccion,adelanto_directo,adelanto_materiales,fondo_garantia,penalidades,estado,comentario_revision,registrada_por,registrada_en,aprobada_por,aprobada_en,pagada_en')
      .eq('obra_id', this.uuid(obra.id)).in('valorizacion_id', ids).order('version');
    if (versionError) throw new Error(`No se pudo cargar el historial de versiones: ${versionError.message}`);
    const { data: audit, error: auditError } = await this.supabase.from('auditoria').select('id,actor_id,accion,registro_id,antes,despues,ocurrido_en')
      .eq('obra_id', this.uuid(obra.id)).eq('tabla', 'valorizacion_versiones').order('ocurrido_en');
    if (auditError) throw new Error(`No se pudo cargar la trazabilidad de valorizaciones: ${auditError.message}`);
    const userIds = [...new Set([...(versions || []).flatMap((v: any) => [v.registrada_por, v.aprobada_por]), ...(audit || []).map((e: any) => e.actor_id)].filter(Boolean))];
    const profiles = userIds.length ? await this.supabase.from('perfiles').select('id,nombre').in('id', userIds) : { data: [], error: null };
    if (profiles.error) throw new Error(`No se pudieron cargar los responsables: ${profiles.error.message}`);
    const names = new Map((profiles.data || []).map((p: any) => [p.id, p.nombre]));
    return heads.map((head: any, index: number) => {
      const vs = (versions || []).filter((v: any) => v.valorizacion_id === head.id);
      const current = vs.find((v: any) => v.version === head.version_actual) || vs[vs.length - 1];
      if (!current) return null;
      const officialRow = vs.find((v: any) => v.version === head.version_oficial);
      const values = (v: any) => ({ vb: Number(v.vb), reaj: Number(v.reajuste), ded: Number(v.deduccion), advD: Number(v.adelanto_directo), advM: Number(v.adelanto_materiales), fondo: Number(v.fondo_garantia), pen: Number(v.penalidades) });
      const eventRows = (audit || []).filter((event: any) => vs.some((v: any) => v.id === event.registro_id));
      const historial = eventRows.map((event: any) => {
        const after = event.despues || {};
        const before = event.antes || {};
        const action = event.accion === 'INSERT' ? (Number(after.version) > 1 ? 'Modificó (nueva versión, pendiente de revisión)' : 'Registró y envió a revisión')
          : after.estado === 'Aprobada' ? 'Aprobó' : after.estado === 'Devuelta' ? 'Devolvió para corrección' : after.estado === 'Pagada' ? 'Marcó como pagada' : 'Actualizó';
        const time = String(event.ocurrido_en || '');
        return { id: event.id, fecha: time.slice(0, 10), hora: time.slice(11, 16), usuario: names.get(event.actor_id) || '—', rol: '',
          userId: event.actor_id, accion: action, version: Number(after.version || before.version || 1), comentario: after.comentario_revision || '',
          valoresAnteriores: event.accion === 'UPDATE' ? before : undefined, valoresNuevos: event.accion === 'INSERT' ? after : undefined,
          estadoAnterior: before.estado, estadoNuevo: after.estado };
      });
      return { n: index + 1, key: String(head.periodo).slice(0, 7), dias: Number(head.dias), ...values(current),
        estado: current.estado, version: Number(current.version),
        oficial: officialRow ? { ...values(officialRow), version: Number(officialRow.version), aprobadoPor: names.get(officialRow.aprobada_por) || '', rol: '', fecha: officialRow.aprobada_en || '' } : null,
        historial, registradoPor: { usuario: names.get(current.registrada_por) || '', rol: null, userId: current.registrada_por },
      } as Valorizacion;
    }).filter((v): v is Valorizacion => !!v);
  }

  async agregar(obra: Obra, valorizacion: Valorizacion): Promise<void> {
    const auth = await this.authUser();
    const obraId = this.uuid(obra.id);
    const periodo = `${valorizacion.key}-01`;
    const { data: head, error } = await this.supabase.from('valorizaciones').insert({ obra_id: obraId, periodo, dias: valorizacion.dias, creada_por: auth.id })
      .select('id').single();
    if (error) throw new Error(`No se pudo crear la valorización: ${error.message}`);
    const { error: versionError } = await this.supabase.from('valorizacion_versiones').insert(this.versionRow(obraId, head.id, valorizacion, auth.id));
    if (versionError) throw new Error(`Se creó la cabecera pero no la versión de la valorización: ${versionError.message}`);
  }

  async actualizar(obra: Obra, valorizacion: Valorizacion): Promise<void> {
    const auth = await this.authUser();
    const obraId = this.uuid(obra.id);
    const { data: head, error } = await this.supabase.from('valorizaciones').select('id').eq('obra_id', obraId)
      .eq('periodo', `${valorizacion.key}-01`).single();
    if (error) throw new Error(`No se encontró la valorización a actualizar: ${error.message}`);
    const { data: row, error: queryError } = await this.supabase.from('valorizacion_versiones').select('id,estado')
      .eq('valorizacion_id', head.id).eq('version', valorizacion.version).maybeSingle();
    if (queryError) throw new Error(`No se pudo consultar la versión de valorización: ${queryError.message}`);
    const payload = this.versionRow(obraId, head.id, valorizacion, auth.id);
    const result = row
      ? await this.supabase.from('valorizacion_versiones').update({ ...payload, registrada_por: undefined }).eq('id', row.id)
      : await this.supabase.from('valorizacion_versiones').insert(payload);
    if (result.error) throw new Error(`No se pudo guardar la valorización: ${result.error.message}`);
  }

  nuevoId(): Identificador { return globalThis.crypto.randomUUID(); }

  private versionRow(obraId: string, headId: string, v: Valorizacion, userId: string) {
    return { obra_id: obraId, valorizacion_id: headId, version: v.version, vb: v.vb, reajuste: v.reaj, deduccion: v.ded,
      adelanto_directo: v.advD, adelanto_materiales: v.advM, fondo_garantia: v.fondo, penalidades: v.pen,
      estado: v.estado, comentario_revision: v.historial.at(-1)?.comentario || '', registrada_por: userId };
  }
  private async authUser(): Promise<{ id: string }> {
    const { data, error } = await this.supabase.auth.getUser();
    if (error || !data.user) throw new Error('Inicia sesión para guardar valorizaciones.');
    return { id: data.user.id };
  }
  private uuid(id: Identificador): string {
    const value = String(id);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new Error('El identificador no es un UUID válido.');
    return value;
  }
}
