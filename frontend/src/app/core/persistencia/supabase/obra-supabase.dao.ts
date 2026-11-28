import { Injectable, inject } from '@angular/core';
import { SUPABASE_CLIENT } from './supabase-client';
import { Identificador, Obra } from '../../modelos/tipos';
import { ObraDAO } from '../../dao/obra.dao';
import { EstadoAplicacion } from '../../estado/estado-aplicacion';

interface ObraRow {
  id: string;
  nombre: string;
  contrato: string;
  entidad: string;
  ruc_entidad: string;
  contratista: string;
  monto: number | string;
  sistema: Obra['sistema'];
  adelanto_pct: number | string;
  plazo_dias: number;
  fecha_inicio: string;
  estado: Obra['estado'];
}

interface AsignacionRow {
  obra_id: string;
  rol: string;
  nombre: string;
}

interface AmpliacionRow {
  id: string;
  obra_id: string;
  dias: number;
  motivo: string;
  fecha: string;
  estado: string;
}

interface CalendarioVersionRow { id: string; obra_id: string; numero: number; estado: 'Borrador' | 'Presentado' | 'Aprobado'; comentario: string; }
const OBRA_ACTIVA_KEY = 'atlanta.obraActivaId';

/** Persistencia Supabase del módulo Obras y estado/versionado del calendario. */
@Injectable({ providedIn: 'root' })
export class ObraSupabaseDAO implements ObraDAO {
  private readonly supabase = inject(SUPABASE_CLIENT);
  private readonly estadoApp = inject(EstadoAplicacion);
  private readonly cache = new Map<Identificador, Obra>();
  private obraActivaId: Identificador | null = null;

  async listar(): Promise<Obra[]> {
    const { data, error } = await this.supabase.from('obras').select('*').order('creado_en');
    if (error) throw new Error(`No se pudieron cargar las obras de Supabase: ${error.message}`);
    const rows = (data || []) as unknown as ObraRow[];
    const ids = rows.map((row) => row.id);
    if (!ids.length) {
      this.cache.clear();
      this.obraActivaId = null;
      localStorage.removeItem(OBRA_ACTIVA_KEY);
      return [];
    }

    const [asignaciones, ampliaciones, programacion, versiones, auditoria, lineasBase, avanceBase] = await Promise.all([
      this.supabase.from('contactos_obra').select('obra_id,rol,nombre').in('obra_id', ids),
      this.supabase.from('ampliaciones_plazo').select('id,obra_id,dias,motivo,fecha,estado').in('obra_id', ids),
      this.supabase.from('avance_programado').select('obra_id,periodo,monto').in('obra_id', ids),
      this.supabase.from('calendario_versiones').select('id,obra_id,numero,estado,comentario').in('obra_id', ids).order('numero'),
      this.supabase.from('auditoria').select('id,obra_id,actor_id,accion,antes,despues,ocurrido_en').in('obra_id', ids).eq('tabla', 'calendario_versiones').order('ocurrido_en'),
      this.supabase.from('calendario_lineas_base').select('obra_id,version_id,plazo_vigente_dias,aprobado_por,aprobado_en').in('obra_id', ids).order('aprobado_en'),
      this.supabase.from('calendario_avance_base').select('obra_id,version_id,periodo,monto').in('obra_id', ids),
    ]);
    for (const result of [asignaciones, ampliaciones, programacion, versiones, auditoria, lineasBase, avanceBase]) {
      if (result.error) throw new Error(`No se pudieron cargar los datos relacionados de las obras: ${result.error.message}`);
    }

    const asignacionesPorObra = new Map<string, AsignacionRow[]>();
    for (const item of (asignaciones.data || []) as unknown as AsignacionRow[]) {
      const grupo = asignacionesPorObra.get(item.obra_id) || [];
      grupo.push(item);
      asignacionesPorObra.set(item.obra_id, grupo);
    }
    const ampliacionesPorObra = new Map<string, AmpliacionRow[]>();
    for (const item of (ampliaciones.data || []) as unknown as AmpliacionRow[]) {
      const grupo = ampliacionesPorObra.get(item.obra_id) || [];
      grupo.push(item);
      ampliacionesPorObra.set(item.obra_id, grupo);
    }
    const programaPorObra = new Map<string, Record<string, number>>();
    for (const item of (programacion.data || []) as { obra_id: string; periodo: string; monto: number | string }[]) {
      const grupo = programaPorObra.get(item.obra_id) || {};
      grupo[item.periodo.slice(0, 7)] = Number(item.monto);
      programaPorObra.set(item.obra_id, grupo);
    }
    const versionPorObra = new Map<string, CalendarioVersionRow>();
    for (const version of (versiones.data || []) as CalendarioVersionRow[]) versionPorObra.set(version.obra_id, version);
    const lineaPorObra = new Map<string, any>();
    for (const linea of lineasBase.data || []) lineaPorObra.set(linea.obra_id, linea);
    const lineaVersionIds = [...lineaPorObra.values()].map((linea) => linea.version_id as string);
    const lineaItems = lineaVersionIds.length ? await this.supabase.from('calendario_items')
      .select('id,obra_id,version_id,codigo,tipo,descripcion,unidad,metrado,precio_unitario,orden').in('version_id', lineaVersionIds).order('orden') : { data: [], error: null };
    if (lineaItems.error) throw new Error(`No se pudo cargar la línea base del calendario: ${lineaItems.error.message}`);
    const lineaItemIds = (lineaItems.data || []).map((item: any) => item.id);
    const lineaMeses = lineaItemIds.length ? await this.supabase.from('calendario_meses').select('item_id,periodo,monto').in('item_id', lineaItemIds) : { data: [], error: null };
    if (lineaMeses.error) throw new Error(`No se pudieron cargar los montos de la línea base: ${lineaMeses.error.message}`);
    const lineaMontos = new Map<string, Record<string, number>>();
    for (const mes of lineaMeses.data || []) { const montos = lineaMontos.get(mes.item_id) || {}; montos[String(mes.periodo).slice(0, 7)] = Number(mes.monto); lineaMontos.set(mes.item_id, montos); }
    const lineaDatosPorObra = new Map<string, { datos: { cal: Obra['data']['cal']; prog: Record<string, number> }; fila: any }>();
    for (const [obraId, fila] of lineaPorObra) {
      const cal = (lineaItems.data || []).filter((item: any) => item.obra_id === obraId && item.version_id === fila.version_id).map((item: any) => ({
        type: item.tipo, code: item.codigo, desc: item.descripcion,
        ...(item.tipo === 'par' ? { und: item.unidad || '', metrado: Number(item.metrado || 0), pu: Number(item.precio_unitario || 0), months: lineaMontos.get(item.id) || {} } : {}),
      }));
      const prog = Object.fromEntries((avanceBase.data || []).filter((item: any) => item.obra_id === obraId && item.version_id === fila.version_id)
        .map((item: any) => [String(item.periodo).slice(0, 7), Number(item.monto)]));
      lineaDatosPorObra.set(obraId, { datos: { cal, prog }, fila });
    }
    const actorIds = [...new Set((auditoria.data || []).map((event: any) => event.actor_id).filter(Boolean))];
    const actores = actorIds.length ? await this.supabase.from('perfiles').select('id,nombre').in('id', actorIds) : { data: [], error: null };
    if (actores.error) throw new Error(`No se pudo cargar el historial del calendario: ${actores.error.message}`);
    const nombreActor = new Map((actores.data || []).map((profile: any) => [profile.id, profile.nombre]));

    const obras = rows.map((row) => {
      const asignadas = asignacionesPorObra.get(row.id) || [];
      const residente = asignadas.find((item) => item.rol === 'Residente de obra');
      const supervisor = asignadas.find((item) => item.rol === 'Supervisor');
      const lineaBase = lineaDatosPorObra.get(row.id);
      const numeroLineaBase = lineaBase ? (versiones.data || []).find((version: any) => version.id === lineaBase.fila.version_id)?.numero || 1 : 1;
      const historial = (auditoria.data || []).filter((event: any) => event.obra_id === row.id).map((event: any) => {
        const after = event.despues || {};
        const before = event.antes || {};
        const accion = after.estado === 'Presentado' ? 'Calendario presentado' : after.estado === 'Aprobado' ? 'Calendario aprobado (línea base)' : before.estado === 'Presentado' ? 'Calendario observado' : Number(after.numero) > 1 && event.accion === 'INSERT' ? 'Nueva versión (reprogramación)' : 'Calendario actualizado';
        const stamp = String(event.ocurrido_en || '');
        return { id: event.id, fecha: stamp.slice(0, 10), hora: stamp.slice(11, 16), usuario: nombreActor.get(event.actor_id) || '—',
          rol: '', accion, version: Number(after.numero || before.numero || 1), comentario: after.comentario || '' };
      });
      const mapped: Obra = {
        id: row.id,
        nombre: row.nombre,
        contrato: row.contrato,
        entidad: row.entidad,
        rucEntidad: row.ruc_entidad,
        contratista: row.contratista,
        monto: Number(row.monto),
        sistema: row.sistema,
        adelantoPct: Number(row.adelanto_pct),
        plazo: row.plazo_dias,
        inicio: row.fecha_inicio,
        estado: row.estado,
        residente: residente?.nombre || '',
        supervisor: supervisor?.nombre || '',
        ampliaciones: (ampliacionesPorObra.get(row.id) || []).map((item) => ({
          id: item.id,
          dias: item.dias,
          motivo: item.motivo,
          fecha: item.fecha,
          estado: item.estado === 'Registrada' ? 'Aprobada' : item.estado,
          usuario: '',
        })),
        programacion: programaPorObra.get(row.id) || {},
        calEstado: { estado: versionPorObra.get(row.id)?.estado || 'Borrador', version: versionPorObra.get(row.id)?.numero || 1, historial,
          ...(lineaBase ? { lineaBase: { fecha: lineaBase.fila.aprobado_en, version: numeroLineaBase,
            plazo: lineaBase.fila.plazo_vigente_dias, usuario: nombreActor.get(lineaBase.fila.aprobado_por) || '', datos: lineaBase.datos } } : {}) },
        data: { vals: [], cal: [], workers: [], pagos: [], cartas: [] },
      };
      return this.normalizar(mapped);
    });

    this.cache.clear();
    obras.forEach((obra) => this.cache.set(obra.id, obra));
    if (!obras.some((obra) => obra.id === this.obraActivaId)) {
      const guardada = localStorage.getItem(OBRA_ACTIVA_KEY);
      this.obraActivaId = obras.find((obra) => String(obra.id) === guardada)?.id ?? obras[0]?.id ?? null;
    }
    if (this.obraActivaId == null) localStorage.removeItem(OBRA_ACTIVA_KEY);
    else localStorage.setItem(OBRA_ACTIVA_KEY, String(this.obraActivaId));
    return obras;
  }

  obtenerActiva(): Obra | null {
    return (this.obraActivaId == null ? null : this.cache.get(this.obraActivaId)) || this.cache.values().next().value || null;
  }

  seleccionar(id: Identificador): Obra | null {
    this.obraActivaId = id;
    localStorage.setItem(OBRA_ACTIVA_KEY, String(id));
    return this.cache.get(id) || null;
  }

  programacion(obra: Obra): Record<string, number> {
    return obra.programacion || {};
  }

  async guardarProgramacion(obra: Obra, programacion: Record<string, number>): Promise<void> {
    const { data: auth, error: authError } = await this.supabase.auth.getUser();
    if (authError || !auth.user) throw new Error('Inicia sesión para guardar la programación.');
    const obraId = this.uuid(obra.id);
    const actual = { ...obra.programacion };
    const entradas = Object.entries(programacion);
    if (entradas.length) {
      const { error } = await this.supabase.from('avance_programado').upsert(
        entradas.map(([periodo, monto]) => ({ obra_id: obraId, periodo: `${periodo}-01`, monto, actualizado_por: auth.user.id })),
        { onConflict: 'obra_id,periodo' },
      );
      if (error) throw new Error(`No se pudo guardar la programación: ${error.message}`);
    }
    for (const periodo of Object.keys(actual).filter((key) => !(key in programacion))) {
      const { error } = await this.supabase.from('avance_programado').delete().eq('obra_id', obraId).eq('periodo', `${periodo}-01`);
      if (error) throw new Error(`No se pudo quitar la programación del período ${periodo}: ${error.message}`);
    }
    obra.programacion = { ...programacion };
    this.estadoApp.notificarCambio();
  }

  nuevoId(): Identificador {
    return globalThis.crypto.randomUUID();
  }

  normalizar(obra: Obra): Obra {
    obra.rucEntidad ??= '';
    obra.ampliaciones ??= [];
    obra.programacion ??= {};
    obra.calEstado ??= { estado: 'Borrador', version: 1, historial: [] };
    obra.data ??= { vals: [], cal: [], workers: [], pagos: [], cartas: [] };
    obra.data.vals ??= [];
    obra.data.cal ??= [];
    obra.data.workers ??= [];
    obra.data.pagos ??= [];
    obra.data.cartas ??= [];
    return obra;
  }

  async crear(obra: Obra): Promise<void> {
    const { data: auth, error: authError } = await this.supabase.auth.getUser();
    if (authError || !auth.user) throw new Error('Inicia sesión para registrar una obra.');
    const { error } = await this.supabase.from('obras').insert({
      id: this.uuid(obra.id), nombre: obra.nombre, contrato: obra.contrato, entidad: obra.entidad,
      ruc_entidad: obra.rucEntidad || '', contratista: obra.contratista, monto: obra.monto,
      sistema: obra.sistema, adelanto_pct: obra.adelantoPct, plazo_dias: obra.plazo,
      fecha_inicio: obra.inicio, estado: obra.estado, creada_por: auth.user.id,
    });
    if (error) throw new Error(`No se pudo crear la obra en Supabase: ${error.message}`);
    try {
      await this.sincronizarResponsables(obra);
    } catch (cause) {
      await this.supabase.from('obras').delete().eq('id', this.uuid(obra.id));
      throw cause;
    }
    this.cache.set(obra.id, obra);
    this.obraActivaId = obra.id;
    localStorage.setItem(OBRA_ACTIVA_KEY, String(obra.id));
  }

  async actualizar(obra: Obra): Promise<void> {
    const { data: auth, error: authError } = await this.supabase.auth.getUser();
    if (authError || !auth.user) throw new Error('Inicia sesión para actualizar la obra.');
    const { error } = await this.supabase.from('obras').update({
      nombre: obra.nombre, contrato: obra.contrato, entidad: obra.entidad, ruc_entidad: obra.rucEntidad || '',
      contratista: obra.contratista, monto: obra.monto, sistema: obra.sistema,
      adelanto_pct: obra.adelantoPct, plazo_dias: obra.plazo, fecha_inicio: obra.inicio, estado: obra.estado,
    }).eq('id', this.uuid(obra.id));
    if (error) throw new Error(`No se pudo actualizar la obra en Supabase: ${error.message}`);
    const admin = await this.supabase.from('perfiles').select('es_administrador').eq('id', auth.user.id).maybeSingle();
    if (admin.error) throw new Error(`No se pudo verificar el perfil actual: ${admin.error.message}`);
    if (admin.data?.es_administrador) {
      await this.sincronizarResponsables(obra);
      await this.sincronizarAmpliaciones(obra);
    }
    await this.sincronizarEstadoCalendario(obra);
    const enCache = this.cache.get(obra.id);
    if (enCache && enCache !== obra) Object.assign(enCache, obra);
    else this.cache.set(obra.id, obra);
    this.estadoApp.notificarCambio();
  }

  guardarCambios(): void {}

  private async sincronizarEstadoCalendario(obra: Obra): Promise<void> {
    const obraId = this.uuid(obra.id);
    const { data: auth, error: authError } = await this.supabase.auth.getUser();
    if (authError || !auth.user) throw new Error('Inicia sesión para actualizar el calendario.');
    const { data: versiones, error } = await this.supabase.from('calendario_versiones').select('id,numero,estado')
      .eq('obra_id', obraId).order('numero');
    if (error) throw new Error(`No se pudo consultar el estado del calendario: ${error.message}`);
    let actual = (versiones || []).at(-1) as { id: string; numero: number; estado: string } | undefined;
    if (actual && obra.calEstado.version > actual.numero) {
      if (actual.estado !== 'Aprobado') throw new Error('Solo se puede abrir una nueva versión después de aprobar el calendario actual.');
      const anteriorId = actual.id;
      const nueva = await this.supabase.from('calendario_versiones').insert({ obra_id: obraId, numero: obra.calEstado.version,
        estado: 'Borrador', comentario: obra.calEstado.historial.at(-1)?.comentario || '', creado_por: auth.user.id }).select('id,numero,estado').single();
      if (nueva.error) throw new Error(`No se pudo abrir la nueva versión del calendario: ${nueva.error.message}`);
      actual = nueva.data;
      try {
        const { data: items, error: itemsError } = await this.supabase.from('calendario_items')
          .select('id,codigo,tipo,descripcion,unidad,metrado,precio_unitario,orden').eq('obra_id', obraId).eq('version_id', anteriorId).order('orden');
        if (itemsError) throw new Error(`No se pudieron copiar las partidas de la versión anterior: ${itemsError.message}`);
        const copiados = (items || []).map((item) => ({ ...item, id: globalThis.crypto.randomUUID(), obra_id: obraId, version_id: actual!.id }));
        const idNuevo = new Map((items || []).map((item, i) => [item.id, copiados[i].id]));
        if (copiados.length) {
          const { error: copyError } = await this.supabase.from('calendario_items').insert(copiados);
          if (copyError) throw new Error(`No se pudieron copiar las partidas a la nueva versión: ${copyError.message}`);
        }
        const { data: meses, error: mesesError } = await this.supabase.from('calendario_meses')
          .select('item_id,periodo,monto').eq('obra_id', obraId).eq('version_id', anteriorId);
        if (mesesError) throw new Error(`No se pudo leer la programación mensual anterior: ${mesesError.message}`);
        const mesesCopiados = (meses || []).flatMap((mes) => {
          const itemId = idNuevo.get(mes.item_id);
          return itemId ? [{ obra_id: obraId, version_id: actual!.id, item_id: itemId, periodo: mes.periodo, monto: mes.monto }] : [];
        });
        if (mesesCopiados.length) {
          const { error: copyMonthsError } = await this.supabase.from('calendario_meses').insert(mesesCopiados);
          if (copyMonthsError) throw new Error(`No se pudo copiar la programación mensual: ${copyMonthsError.message}`);
        }
      } catch (copyError) {
        await this.supabase.from('calendario_versiones').delete().eq('obra_id', obraId).eq('id', actual.id);
        throw copyError;
      }
    }
    if (!actual) {
      const creada = await this.supabase.from('calendario_versiones').insert({ obra_id: obraId, numero: obra.calEstado.version,
        estado: 'Borrador', creado_por: auth.user.id }).select('id,numero,estado').single();
      if (creada.error) throw new Error(`No se pudo iniciar el calendario: ${creada.error.message}`);
      actual = creada.data;
    }
    if (actual.estado !== obra.calEstado.estado) {
      const { error: updateError } = await this.supabase.from('calendario_versiones').update({ estado: obra.calEstado.estado,
        comentario: obra.calEstado.historial.at(-1)?.comentario || '' }).eq('id', actual.id).eq('obra_id', obraId);
      if (updateError) throw new Error(`No se pudo cambiar el estado del calendario: ${updateError.message}`);
    }
  }

  private async sincronizarResponsables(obra: Obra): Promise<void> {
    await this.asignarResponsable(obra, 'Residente de obra', obra.residente);
    await this.asignarResponsable(obra, 'Supervisor', obra.supervisor);
  }

  private async asignarResponsable(obra: Obra, rol: 'Residente de obra' | 'Supervisor', nombre: string): Promise<void> {
    const obraId = this.uuid(obra.id);
    if (!nombre.trim()) {
      const { error } = await this.supabase.from('obra_usuarios').delete().eq('obra_id', obraId).eq('rol', rol);
      if (error) throw new Error(`No se pudo quitar el ${rol} de la obra: ${error.message}`);
      return;
    }
    const { data: perfiles, error: perfilError } = await this.supabase.from('perfiles').select('id,nombre').ilike('nombre', nombre.trim());
    if (perfilError) throw new Error(`No se pudo buscar el perfil «${nombre}»: ${perfilError.message}`);
    if (!perfiles?.length) throw new Error(`No existe un usuario autorizado con el nombre «${nombre}». Autorízalo primero desde Usuarios y roles.`);
    if (perfiles.length > 1) throw new Error(`Hay más de un perfil llamado «${nombre}». Debe elegirse por correo para evitar asignar la cuenta equivocada.`);
    const { data: auth, error: authError } = await this.supabase.auth.getUser();
    if (authError || !auth.user) throw new Error('Inicia sesión para asignar responsables.');
    const { data: actual, error: actualError } = await this.supabase
      .from('obra_usuarios')
      .select('usuario_id')
      .eq('obra_id', obraId)
      .eq('rol', rol)
      .maybeSingle();
    if (actualError) throw new Error(`No se pudo consultar la asignación de ${rol}: ${actualError.message}`);
    const { error } = actual
      ? await this.supabase.from('obra_usuarios').update({ usuario_id: perfiles[0].id, asignado_por: auth.user.id }).eq('obra_id', obraId).eq('usuario_id', actual.usuario_id)
      : await this.supabase.from('obra_usuarios').insert({ obra_id: obraId, usuario_id: perfiles[0].id, rol, asignado_por: auth.user.id });
    if (error) throw new Error(`No se pudo asignar ${rol}: ${error.message}`);
  }

  private async sincronizarAmpliaciones(obra: Obra): Promise<void> {
    const { data: existentes, error: consultaError } = await this.supabase.from('ampliaciones_plazo').select('id').eq('obra_id', this.uuid(obra.id));
    if (consultaError) throw new Error(`No se pudo consultar el historial de plazo: ${consultaError.message}`);
    const ids = new Set((existentes || []).map((item) => item.id as string));
    const nuevas = obra.ampliaciones.filter((item) => !ids.has(this.uuid(item.id)));
    if (!nuevas.length) return;
    const { data: auth, error: authError } = await this.supabase.auth.getUser();
    if (authError || !auth.user) throw new Error('Inicia sesión para registrar ampliaciones.');
    const { error } = await this.supabase.from('ampliaciones_plazo').insert(
      nuevas.map((item) => ({ id: this.uuid(item.id), obra_id: this.uuid(obra.id), dias: item.dias, motivo: item.motivo, fecha: item.fecha, estado: 'Registrada', creado_por: auth.user.id })),
    );
    if (error) throw new Error(`No se pudo guardar el historial de ampliaciones: ${error.message}`);
  }

  private uuid(id: Identificador): string {
    const value = String(id);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
      throw new Error('El identificador de la obra no es un UUID válido.');
    }
    return value;
  }
}
