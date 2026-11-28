import { Injectable, inject } from '@angular/core';
import { PersonalDAO } from '../../dao/personal.dao';
import { Identificador, Obra, Pago, Trabajador } from '../../modelos/tipos';
import { SUPABASE_CLIENT } from './supabase-client';

@Injectable({ providedIn: 'root' })
export class PersonalSupabaseDAO implements PersonalDAO {
  private readonly supabase = inject(SUPABASE_CLIENT);

  async listarTrabajadores(obra: Obra): Promise<Trabajador[]> {
    const { data, error } = await this.supabase.from('trabajadores').select('*').eq('obra_id', this.uuid(obra.id)).order('nombre');
    if (error) throw new Error(`No se pudieron cargar los trabajadores: ${error.message}`);
    return (data || []).map((r) => ({ id: r.id, nombre: r.nombre, dni: r.dni, cargo: r.cargo, cat: r.categoria,
      ini: r.fecha_ingreso, fin: r.fecha_cese, mensual: Number(r.pago_mensual_referencial), contrato: r.tipo_contrato, motivo: r.motivo_cese || undefined } as Trabajador));
  }

  async listarPagos(obra: Obra): Promise<Pago[]> {
    const { data, error } = await this.supabase.from('pagos_personal').select('id,planilla_detalles!inner(trabajador_id),fecha_pago,monto,observacion')
      .eq('obra_id', this.uuid(obra.id)).order('fecha_pago');
    if (error) throw new Error(`No se pudieron cargar los pagos: ${error.message}`);
    return (data || []).map((r: any) => ({ id: r.id, workerId: r.planilla_detalles.trabajador_id, fecha: r.fecha_pago, monto: Number(r.monto), obs: r.observacion }));
  }

  async agregarTrabajador(obra: Obra, trabajador: Trabajador): Promise<void> {
    const { data: auth } = await this.supabase.auth.getUser();
    if (!auth.user) throw new Error('Inicia sesión para registrar trabajadores.');
    const { error } = await this.supabase.from('trabajadores').insert({ id: this.uuid(trabajador.id), obra_id: this.uuid(obra.id),
      nombre: trabajador.nombre, dni: trabajador.dni, cargo: trabajador.cargo, categoria: trabajador.cat, fecha_ingreso: trabajador.ini,
      fecha_cese: trabajador.fin, pago_mensual_referencial: trabajador.mensual, tipo_contrato: trabajador.contrato,
      motivo_cese: trabajador.motivo || null, creado_por: auth.user.id });
    if (error) throw new Error(`No se pudo guardar al trabajador: ${error.message}`);
  }

  async actualizarTrabajador(obra: Obra, trabajador: Trabajador): Promise<void> {
    const { error } = await this.supabase.from('trabajadores').update({ fecha_cese: trabajador.fin, motivo_cese: trabajador.motivo || null })
      .eq('obra_id', this.uuid(obra.id)).eq('id', this.uuid(trabajador.id));
    if (error) throw new Error(`No se pudo actualizar al trabajador: ${error.message}`);
  }

  async agregarPago(obra: Obra, pago: Pago): Promise<void> {
    const user = await this.supabase.auth.getUser();
    if (user.error || !user.data.user) throw new Error('Inicia sesión para registrar pagos.');
    const obraId = this.uuid(obra.id);
    const trabajadorId = this.uuid(pago.workerId);
    const periodo = `${pago.fecha.slice(0, 7)}-01`;
    let { data: planilla, error } = await this.supabase.from('planillas').select('id,estado').eq('obra_id', obraId).eq('periodo', periodo).maybeSingle();
    if (error) throw new Error(`No se pudo consultar la planilla mensual: ${error.message}`);
    if (!planilla) {
      const creada = await this.supabase.from('planillas').insert({ obra_id: obraId, periodo, creada_por: user.data.user.id }).select('id,estado').single();
      if (creada.error) throw new Error(`No se pudo abrir la planilla mensual: ${creada.error.message}`);
      planilla = creada.data;
    }
    if (planilla.estado !== 'Borrador') throw new Error('La planilla de este mes está cerrada.');
    let { data: detalle, error: detalleError } = await this.supabase.from('planilla_detalles').select('id').eq('obra_id', obraId)
      .eq('planilla_id', planilla.id).eq('trabajador_id', trabajadorId).maybeSingle();
    if (detalleError) throw new Error(`No se pudo consultar la fila de planilla: ${detalleError.message}`);
    if (!detalle) {
      const worker = await this.supabase.from('trabajadores').select('pago_mensual_referencial').eq('obra_id', obraId).eq('id', trabajadorId).single();
      if (worker.error) throw new Error(`No se pudo consultar el sueldo referencial: ${worker.error.message}`);
      const creada = await this.supabase.from('planilla_detalles').insert({ obra_id: obraId, planilla_id: planilla.id,
        trabajador_id: trabajadorId, monto_planilla: worker.data.pago_mensual_referencial }).select('id').single();
      if (creada.error) throw new Error(`No se pudo crear la fila de planilla: ${creada.error.message}`);
      detalle = creada.data;
    }
    const { error: pagoError } = await this.supabase.from('pagos_personal').insert({ id: this.uuid(pago.id), obra_id: obraId,
      planilla_id: planilla.id, planilla_detalle_id: detalle.id, fecha_pago: pago.fecha, monto: pago.monto,
      observacion: pago.obs, registrado_por: user.data.user.id });
    if (pagoError) throw new Error(`No se pudo registrar el pago: ${pagoError.message}`);
  }

  nuevoId(): Identificador { return globalThis.crypto.randomUUID(); }

  private uuid(id: Identificador): string {
    const value = String(id);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new Error('El identificador no es un UUID válido.');
    return value;
  }
}
