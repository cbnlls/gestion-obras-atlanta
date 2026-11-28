import { Injectable, inject, signal } from '@angular/core';
import { PERSONAL_DAO } from '../dao/personal.dao';
import { MES3, corte, hoy } from '../utils/fechas';
import { r2 } from '../utils/formato';
import { CATEGORIAS, CONTRATOS, Categoria, Contrato, Identificador, MOTIVOS_CESE, MotivoCese, Obra, Pago, Res, Trabajador } from './tipos';
import { Plazo } from './plazo';
import { UsuarioModelo } from './usuario-modelo';
import { Validar } from './validar';

export interface DatosTrabajador {
  nombre: string;
  dni: string;
  cargo: string;
  cat: string;
  ini: string;
  mensual: string;
  contrato: string;
}

export interface DatosPago {
  w: Identificador;
  fecha: string;
  monto: string;
  obs: string;
}

export interface ResumenMes {
  key: string;
  total: number;
  acumulado: number;
  pagos: (Pago & { trabajador: string })[];
}

/** Mano de obra: padrón de trabajadores, ceses y PAGOS registrados (resumen por mes y año).
 *  El gasto de mano de obra NO es avance físico. */
@Injectable({ providedIn: 'root' })
export class PersonalModelo {
  private readonly personalDao = inject(PERSONAL_DAO);
  private readonly usuarios = inject(UsuarioModelo);
  private readonly cache = signal(new Map<Identificador, { trabajadores: Trabajador[]; pagos: Pago[] }>());
  private readonly cargandoDatos = signal(false);
  readonly cargando = this.cargandoDatos.asReadonly();

  async cargar(obras: Obra[]): Promise<void> {
    this.cargandoDatos.set(true);
    try {
      const pares = await Promise.all(obras.map(async (obra) => {
        const [trabajadores, pagos] = await Promise.all([this.personalDao.listarTrabajadores(obra), this.personalDao.listarPagos(obra)]);
        return [obra.id, { trabajadores, pagos }] as const;
      }));
      this.cache.set(new Map(pares));
    } finally {
      this.cargandoDatos.set(false);
    }
  }

  pagos(o: Obra): Pago[] {
    return this.cache().get(o.id)?.pagos ?? o.data.pagos;
  }

  todos(o: Obra): Trabajador[] {
    return this.cache().get(o.id)?.trabajadores ?? o.data.workers;
  }
  porId(o: Obra, id: Identificador): Trabajador | undefined {
    return this.todos(o).find((w) => String(w.id) === String(id));
  }
  activo(w: Trabajador): boolean {
    return !w.fin || new Date(w.fin + 'T12:00:00') > hoy();
  }
  activos(o: Obra): Trabajador[] {
    return this.todos(o).filter((w) => this.activo(w));
  }
  contarCategoria(o: Obra, cat: Categoria): number {
    return this.activos(o).filter((w) => w.cat === cat).length;
  }
  buscar(o: Obra, q: string): Trabajador[] {
    q = (q || '').trim().toLowerCase();
    return this.todos(o).filter((w) => !q || (w.nombre + ' ' + w.dni + ' ' + w.cargo).toLowerCase().includes(q));
  }
  /** Trabajadores al cierre de cada mes. */
  porMes(o: Obra): { lab: string; n: number }[] {
    const ws = this.todos(o);
    if (!ws.length) return [];
    const primero = ws.map((w) => w.ini.slice(0, 7)).sort()[0];
    return Plazo.meses(o)
      .filter((k) => k >= primero && k <= corte())
      .map((k) => ({ lab: MES3[+k.slice(5, 7) - 1], n: ws.filter((w) => w.ini.slice(0, 7) <= k && (!w.fin || w.fin.slice(0, 7) > k)).length }));
  }

  async agregar(o: Obra, d: DatosTrabajador): Promise<Res<{ w: Trabajador }>> {
    const a = this.usuarios.autorizar('Mano de obra');
    if (!a.ok) return a;
    const err = [
      ['nombre', Validar.nombre(d.nombre)],
      ['dni', Validar.dni(d.dni)],
      ['cargo', Validar.texto(d.cargo, 80)],
      ['cat', (CATEGORIAS as readonly string[]).includes(d.cat) ? '' : 'Selecciona una categoría.'],
      ['ini', Validar.fecha(d.ini)],
      ['contrato', (CONTRATOS as readonly string[]).includes(d.contrato) ? '' : 'Selecciona el tipo de contrato.'],
      ['mensual', Validar.importe(d.mensual, { positivo: true })],
    ].find((r) => r[1]);
    if (err) return { ok: false, campo: err[0], error: err[1] };
    if (d.ini < o.inicio) return { ok: false, campo: 'ini', error: `La fecha de ingreso no puede ser anterior al inicio de la obra (${o.inicio}).` };
    if (this.todos(o).some((w) => w.dni === d.dni.trim())) return { ok: false, campo: 'dni', error: 'Ya existe un trabajador con ese DNI.' };
    const w: Trabajador = {
      id: this.personalDao.nuevoId(),
      nombre: d.nombre.trim(),
      dni: d.dni.trim(),
      cargo: d.cargo.trim(),
      cat: d.cat as Categoria,
      ini: d.ini,
      fin: null,
      mensual: Validar.numero(d.mensual),
      contrato: d.contrato as Contrato,
    };
    await this.personalDao.agregarTrabajador(o, w);
    this.cache.update((cache) => {
      const datos = cache.get(o.id) ?? { trabajadores: o.data.workers, pagos: this.pagos(o) };
      const trabajadores = datos.trabajadores.some((actual) => actual.id === w.id) ? datos.trabajadores : [...datos.trabajadores, w];
      return new Map(cache).set(o.id, { ...datos, trabajadores });
    });
    return { ok: true, w };
  }

  async cesar(o: Obra, id: Identificador, fin: string, motivo: string): Promise<Res<{ w: Trabajador }>> {
    const a = this.usuarios.autorizar('Mano de obra');
    if (!a.ok) return a;
    const w = this.porId(o, id);
    if (!w) return { ok: false, campo: 'w', error: 'Trabajador no encontrado.' };
    const e = Validar.fecha(fin);
    if (e) return { ok: false, campo: 'fin', error: e };
    if (fin < o.inicio) return { ok: false, campo: 'fin', error: `La fecha de cese no puede ser anterior al inicio de la obra (${o.inicio}).` };
    if (fin < w.ini) return { ok: false, campo: 'fin', error: 'La fecha de cese no puede ser anterior al ingreso.' };
    if (!(MOTIVOS_CESE as readonly string[]).includes(motivo)) return { ok: false, campo: 'motivo', error: 'Selecciona el motivo del cese.' };
    const cesado: Trabajador = { ...w, fin, motivo: motivo as MotivoCese };
    await this.personalDao.actualizarTrabajador(o, cesado);
    this.cache.update((cache) => {
      const datos = cache.get(o.id) ?? { trabajadores: this.todos(o), pagos: this.pagos(o) };
      return new Map(cache).set(o.id, { ...datos, trabajadores: datos.trabajadores.map((actual) => actual.id === cesado.id ? cesado : actual) });
    });
    return { ok: true, w: cesado };
  }

  /* ---- pagos ---- */
  async registrarPago(o: Obra, d: DatosPago): Promise<Res<{ pago: Pago }>> {
    const a = this.usuarios.autorizar('Mano de obra');
    if (!a.ok) return a;
    const w = this.porId(o, d.w);
    const err = [
      ['w', w ? '' : 'Selecciona un trabajador.'],
      ['fecha', Validar.fecha(d.fecha)],
      ['monto', Validar.importe(d.monto, { positivo: true })],
      ['obs', Validar.opc((v) => Validar.texto(v, 200))(d.obs)],
    ].find((r) => r[1]);
    if (err || !w) return { ok: false, campo: err ? err[0] : 'w', error: err ? err[1] : 'Selecciona un trabajador.' };
    if (d.fecha < o.inicio) return { ok: false, campo: 'fecha', error: `La fecha del pago no puede ser anterior al inicio de la obra (${o.inicio}).` };
    if (d.fecha < w.ini) return { ok: false, campo: 'fecha', error: 'La fecha del pago no puede ser anterior al ingreso del trabajador.' };
    const p: Pago = { id: this.personalDao.nuevoId(), workerId: w.id, fecha: d.fecha, monto: Validar.numero(d.monto), obs: (d.obs || '').trim() };
    await this.personalDao.agregarPago(o, p);
    this.cache.update((cache) => {
      const datos = cache.get(o.id) ?? { trabajadores: this.todos(o), pagos: o.data.pagos };
      const pagos = datos.pagos.some((actual) => actual.id === p.id) ? datos.pagos : [...datos.pagos, p];
      return new Map(cache).set(o.id, { ...datos, pagos });
    });
    return { ok: true, pago: p };
  }
  pagadoTrabajador(o: Obra, w: Trabajador): number {
    return r2(this.pagos(o).filter((p) => p.workerId === w.id).reduce((a, p) => a + p.monto, 0));
  }
  totalPagado(o: Obra): number {
    return r2(this.pagos(o).reduce((a, p) => a + p.monto, 0));
  }
  /** Resumen por mes y año en orden cronológico. */
  resumenMensual(o: Obra): ResumenMes[] {
    const g: Record<string, Pago[]> = {};
    this.pagos(o).forEach((p) => {
      (g[p.fecha.slice(0, 7)] = g[p.fecha.slice(0, 7)] || []).push(p);
    });
    let acum = 0;
    return Object.keys(g)
      .sort()
      .map((k) => {
        const pagos = g[k].slice().sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : String(a.id).localeCompare(String(b.id))));
        const total = r2(pagos.reduce((a, p) => a + p.monto, 0));
        acum = r2(acum + total);
        return { key: k, total, acumulado: acum, pagos: pagos.map((p) => ({ ...p, trabajador: (this.porId(o, p.workerId) || { nombre: '—' }).nombre })) };
      });
  }
}

