import { Injectable, inject, signal } from '@angular/core';
import { hoyIso, mLabel, mShort } from '../utils/fechas';
import { fmt } from '../utils/formato';
import { AvanceModelo } from '../modelos/avance-modelo';
import { CalendarioModelo } from '../modelos/calendario-modelo';
import { CartaModelo } from '../modelos/carta-modelo';
import { PersonalModelo } from '../modelos/personal-modelo';
import { Plazo } from '../modelos/plazo';
import { Obra } from '../modelos/tipos';
import { UsuarioModelo } from '../modelos/usuario-modelo';
import { ValorizacionModelo } from '../modelos/valorizacion-modelo';
import { ObraModelo } from '../modelos/obra-modelo';
import { ExcelServicio } from './excel';

export interface ValorizacionImportada {
  key: string;
  dias: string;
  vb: string;
  reaj: string;
  ded: string;
  advD: string;
  advM: string;
  fondo: string;
  pen: string;
}

/** Exportar a Excel (.xlsx) e importar valorizaciones.
 *  Toma los datos de los MODELOS (las mismas funciones que usan las pantallas, sin recalcular) y los entrega a ExcelServicio
 *  para darles formato. Solo exporta lo que el rol puede VER. Mientras se genera el archivo se bloquea la acción (evita descargas dobles). */
@Injectable({ providedIn: 'root' })
export class ExportarServicio {
  private readonly excel = inject(ExcelServicio);
  private readonly obras = inject(ObraModelo);
  private readonly usuarios = inject(UsuarioModelo);
  private readonly vals = inject(ValorizacionModelo);
  private readonly avance = inject(AvanceModelo);
  private readonly cartas = inject(CartaModelo);
  private readonly personal = inject(PersonalModelo);
  private readonly calendario = inject(CalendarioModelo);

  readonly ocupado = signal(false);

  /** Descarga el expediente completo de la obra activa. Devuelve el nombre del archivo; lanza un Error con el motivo si falla. */
  async exportarExpediente(): Promise<string> {
    if (this.ocupado()) throw new Error('Ya se está generando un archivo.');
    if (!this.usuarios.puede('Valorizaciones', 'ver')) throw new Error('Tu rol no tiene acceso a «Valorizaciones».');
    const o = this.obras.activa();
    if (!o) throw new Error('Selecciona una obra para exportar.');
    this.ocupado.set(true);
    try {
      await this.excel.cargar();
      const nombre = this.excel.archivo('Expediente-completo', o.contrato);
      this.excel.descargar(await this.excel.generar(await this.libroExpediente(o)), nombre);
      return nombre;
    } finally {
      this.ocupado.set(false);
    }
  }

  /** Descarga el calendario valorizado de la obra activa como libro Excel independiente. */
  async exportarCalendario(): Promise<string> {
    if (this.ocupado()) throw new Error('Ya se está generando un archivo.');
    if (!this.usuarios.puede('Calendario de obra', 'ver')) throw new Error('Tu rol no tiene acceso al calendario valorizado.');
    const o = this.obras.activa();
    if (!o) throw new Error('Selecciona una obra para exportar.');
    this.ocupado.set(true);
    try {
      await this.excel.cargar();
      const nombre = this.excel.archivo('Calendario-valorizado', o.contrato);
      this.excel.descargar(await this.excel.generar(await this.libroCalendario(o)), nombre);
      return nombre;
    } finally {
      this.ocupado.set(false);
    }
  }

  /** Descarga el avance mensual y su Curva S como libro Excel independiente. */
  async exportarAvanceFisico(): Promise<string> {
    if (this.ocupado()) throw new Error('Ya se está generando un archivo.');
    if (!this.usuarios.puede('Avance físico', 'ver')) throw new Error('Tu rol no tiene acceso al avance físico.');
    const o = this.obras.activa();
    if (!o) throw new Error('Selecciona una obra para exportar.');
    this.ocupado.set(true);
    try {
      await this.excel.cargar();
      const nombre = this.excel.archivo('Avance-fisico-Curva-S', o.contrato);
      const filas = this.avance.filas(o);
      const archivo = await this.excel.generar(await this.libroAvanceFisico(o));
      this.excel.descargar(await this.agregarGraficoCurvaNativo(archivo, filas.length), nombre);
      return nombre;
    } finally {
      this.ocupado.set(false);
    }
  }

  /** Exporta un libro mensual consolidado con los módulos visibles para el rol. */
  async exportarReporteMensual(periodo: string): Promise<string> {
    if (this.ocupado()) throw new Error('Ya se está generando un archivo.');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) throw new Error('Selecciona un período mensual válido.');
    if (!this.usuarios.puede('Valorizaciones', 'ver')) throw new Error('Tu rol no tiene acceso a «Valorizaciones».');
    const o = this.obras.activa();
    if (!o) throw new Error('Selecciona una obra para exportar.');
    if (periodo < o.inicio.slice(0, 7)) throw new Error(`El reporte no puede ser anterior al inicio de la obra (${o.inicio.slice(0, 7)}).`);
    this.ocupado.set(true);
    try {
      await this.excel.cargar();
      const nombre = this.excel.archivo(`Reporte-mensual-${periodo}`, o.contrato);
      const wb = await this.libroReporteMensual(o, periodo);
      let archivo = await this.excel.generar(wb);
      const filasCurva = this.avance.filas(o).filter((r) => r.key <= periodo && (r.planVisible || r.em != null || r.key === periodo));
      if (this.usuarios.puede('Avance físico', 'ver') && filasCurva.length) archivo = await this.agregarGraficoCurvaNativo(archivo, filasCurva.length);
      this.excel.descargar(archivo, nombre);
      return nombre;
    } finally {
      this.ocupado.set(false);
    }
  }

  private async libroReporteMensual(o: Obra, periodo: string): Promise<unknown> {
    const mes = `${mLabel(periodo)} ${periodo.slice(0, 4)}`;
    const valores = this.vals.todas(o);
    const valoresMes = valores.filter((v) => v.key === periodo);
    const calculosMes = valoresMes.map((v) => ({ v, c: this.vals.calcular(v) }));
    const filasAvance = this.avance.filas(o).filter((r) => r.key <= periodo && (r.planVisible || r.em != null || r.key === periodo));
    const avanceMes = filasAvance.find((r) => r.key === periodo);
    const puedeVerPersonal = this.usuarios.puede('Mano de obra', 'ver');
    const pagosMes = puedeVerPersonal ? this.personal.pagos(o).filter((p) => p.fecha.slice(0, 7) === periodo).sort((a, b) => a.fecha.localeCompare(b.fecha)) : [];
    const trabajadorDe = (id: string | number) => this.personal.porId(o, id);
    const total = (xs: number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) : null;
    const sumatoria = {
      v: total(calculosMes.map(({ v }) => v.vb)),
      reajuste: total(calculosMes.map(({ v }) => v.reaj)),
      deducciones: total(calculosMes.map(({ v }) => v.ded)),
      vb: total(calculosMes.map(({ c }) => c.vn)),
      amortizacion: total(calculosMes.map(({ c }) => c.amort)),
      vn: total(calculosMes.map(({ c }) => c.sub)),
      igv: total(calculosMes.map(({ c }) => c.igv)),
      retenciones: total(calculosMes.map(({ c }) => c.rm)),
      pagar: total(calculosMes.map(({ c }) => c.pagar)),
      ejecutadoOficial: total(calculosMes.flatMap(({ v }) => v.oficial ? [v.oficial.vb] : [])),
    };
    const estadosVal = valoresMes.length ? valoresMes.map((v) => v.estado).join(', ') : 'Sin valorización en el período';
    const pagosTotal = pagosMes.length ? total(pagosMes.map((p) => p.monto)) : null;
    const nombreArchivo = this.usuarios.sesion().nombre || '—';
    const wb = await this.cargarPlantillaFormato();
    const puedeVerCalendario = this.usuarios.puede('Calendario de obra', 'ver');
    const puedeVerAvance = this.usuarios.puede('Avance físico', 'ver');
    if (puedeVerCalendario) await this.libroCalendario(o, wb);
    else { const hoja = wb.getWorksheet('CV'); if (hoja) wb.removeWorksheet(hoja.id); }
    if (puedeVerAvance) await this.libroAvanceFisico(o, wb, periodo);
    else for (const nombreHoja of ['FORMATO N°02', 'FORMATO N°02 CURVA S']) { const hoja = wb.getWorksheet(nombreHoja); if (hoja) wb.removeWorksheet(hoja.id); }

    this.excel.hojaResumenMensual(wb, 'REPORTE MENSUAL DE OBRA', `${mes} · ${o.nombre}`, [
      { titulo: 'DATOS DE LA OBRA', filas: [
        ['Proyecto', o.nombre], ['Entidad contratante', o.entidad], ['Contrato', o.contrato], ['Contratista', o.contratista],
        ['Residente de obra', o.residente], ['Supervisor', o.supervisor], ['Período', mes], ['Generado el', hoyIso(), 'fecha'], ['Generado por', nombreArchivo],
        ['Monto contractual (S/)', o.monto, 'moneda'],
      ] },
      { titulo: 'RESUMEN DE VALORIZACIÓN', filas: [
        ['Valorización del período (V)', sumatoria.v, 'moneda'], ['Reajuste ingresado (R)', sumatoria.reajuste, 'moneda'],
        ['Deducciones ingresadas (D)', sumatoria.deducciones, 'moneda'], ['Valorización bruta (V + R - D)', sumatoria.vb, 'moneda'],
        ['Total amortizaciones (A)', sumatoria.amortizacion, 'moneda'], ['Valorización neta (VB - A)', sumatoria.vn, 'moneda'],
        ['IGV', sumatoria.igv, 'moneda'], ['Retenciones y penalidades', sumatoria.retenciones, 'moneda'], ['Total a pagar', sumatoria.pagar, 'moneda'],
        ['Estado de valorización', estadosVal], ['Ejecutado oficial del período (S/)', sumatoria.ejecutadoOficial, 'moneda'],
      ] },
      { titulo: 'CONTROL DE AVANCE DE OBRA', filas: [
        ['Programado mensual (S/)', avanceMes?.pm ?? null, 'moneda'], ['Programado acumulado (S/)', avanceMes?.pa ?? null, 'moneda'],
        ['Ejecutado aprobado mensual (S/)', avanceMes?.em ?? null, 'moneda'], ['Ejecutado aprobado acumulado (S/)', avanceMes?.ea ?? null, 'moneda'],
        ['Avance programado acumulado', avanceMes?.paPct ?? null, 'pct'], ['Avance ejecutado acumulado', avanceMes?.eaPct ?? null, 'pct'],
        ['Situación del período', avanceMes?.estado.texto ?? 'Sin datos de avance'],
      ] },
      { titulo: 'PLANILLAS Y PAGOS', filas: [
        ['Pagos de personal del período (S/)', puedeVerPersonal ? pagosTotal : null, 'moneda'],
        ['Cantidad de pagos registrados', puedeVerPersonal ? pagosMes.length : null, 'entero'],
      ] },
    ]);
    if (this.usuarios.puede('Ficha técnica', 'ver')) this.hojaObra(wb, o, `Reporte mensual · ${mes}`);

    const detalleVal = calculosMes.map(({ v, c }) => [
      v.n, `${mLabel(v.key)} ${v.key.slice(0, 4)}`, v.dias, v.vb, v.reaj, v.ded, c.vn, v.advD, v.advM, c.amort, c.sub, c.igv,
      c.rm, c.pagar, v.estado, v.registradoPor?.usuario || '', v.oficial?.vb ?? null, v.oficial?.aprobadoPor || '', v.oficial?.fecha || null,
    ]);
    this.excel.hojaTabla(wb, {
      nombre: 'Valorización', titulo: 'RESUMEN DE VALORIZACIÓN', sub: `${o.nombre} · Contrato ${o.contrato} · ${mes}`, tema: 'atlanta',
      columnas: [
        { h: 'N.º', w: 8, f: 'entero' }, { h: 'Período', w: 15, f: 'texto' }, { h: 'Días', w: 8, f: 'entero' },
        { h: 'Valorización (V) S/', w: 17, f: 'moneda' }, { h: 'Reajuste (R) S/', w: 16, f: 'moneda' }, { h: 'Deducciones (D) S/', w: 17, f: 'moneda' },
        { h: 'VB (V + R - D) S/', w: 18, f: 'moneda' }, { h: 'Amort. directa S/', w: 17, f: 'moneda' }, { h: 'Amort. materiales S/', w: 18, f: 'moneda' },
        { h: 'Total amortizaciones S/', w: 19, f: 'moneda' }, { h: 'VN (VB - A) S/', w: 17, f: 'moneda' }, { h: 'IGV S/', w: 15, f: 'moneda' },
        { h: 'Retenciones y penalidades S/', w: 21, f: 'moneda' }, { h: 'Total a pagar S/', w: 17, f: 'moneda' }, { h: 'Estado', w: 23, f: 'texto' },
        { h: 'Registrado por', w: 24, f: 'texto' }, { h: 'VB oficial aprobado S/', w: 20, f: 'moneda' }, { h: 'Aprobado por', w: 24, f: 'texto' }, { h: 'Fecha aprobación', w: 17, f: 'fecha' },
      ],
      filas: detalleVal,
      notas: ['Los importes de reajustes, deducciones y amortizaciones se exportan como fueron registrados. El resumen se calcula con las reglas generales del sistema.', 'Solo las valorizaciones aprobadas alimentan el avance físico.'],
    });

    const puedeVerPagos = this.usuarios.puede('Mano de obra', 'ver');
    const filasPagos = puedeVerPagos ? pagosMes.map((p) => {
      const t = trabajadorDe(p.workerId);
      return [p.fecha, t?.nombre || 'Trabajador no encontrado', t?.dni || '', t?.cargo || '', t?.cat || '', t?.mensual ?? null, p.monto, p.obs];
    }) : [];
    this.excel.hojaTabla(wb, {
      nombre: 'Planillas y pagos', titulo: 'PLANILLAS Y PAGOS DE PERSONAL', sub: `${o.nombre} · ${mes}`, tema: 'atlanta',
      columnas: [
        { h: 'Fecha', w: 14, f: 'fecha' }, { h: 'Trabajador', w: 30, f: 'texto' }, { h: 'DNI', w: 14, f: 'texto' }, { h: 'Cargo', w: 24, f: 'texto' },
        { h: 'Categoría', w: 18, f: 'texto' }, { h: 'Pago mensual S/', w: 18, f: 'moneda' }, { h: 'Monto pagado S/', w: 18, f: 'moneda' }, { h: 'Observación', w: 40, f: 'texto' },
      ],
      filas: filasPagos,
      total: filasPagos.length ? ['TOTAL PAGADO', null, null, null, null, null, pagosTotal, null] : null,
      notas: !puedeVerPagos ? ['No tienes permiso para consultar la mano de obra y los pagos de esta obra.'] : !pagosMes.length ? ['No hay pagos de personal registrados en este período.'] : ['Esta versión registra pagos individuales; no genera todavía una planilla consolidada separada. No se exporta asistencia diaria.'],
    });

    // El informe mensual sirve también como paquete de seguimiento: conserva el
    // calendario por meses y agrega los módulos vigentes que el rol puede consultar.
    if (this.usuarios.puede('Cartas de fianza', 'ver')) {
      const cartas = this.cartas.todas(o);
      this.excel.hojaTabla(wb, {
        nombre: 'Cartas de fianza', titulo: 'CARTAS DE FIANZA', sub: `${o.nombre} · Estado al cierre de ${mes}`, tema: 'atlanta',
        columnas: [
          { h: 'Tipo', w: 24, f: 'texto' }, { h: 'Número', w: 18, f: 'texto' }, { h: 'Banco', w: 24, f: 'texto' },
          { h: 'Monto (S/)', w: 16, f: 'moneda' }, { h: 'Emisión', w: 14, f: 'fecha' }, { h: 'Vencimiento', w: 14, f: 'fecha' }, { h: 'Estado', w: 18, f: 'texto' },
        ],
        filas: cartas.filter((c) => !c.emision || c.emision.slice(0, 7) <= periodo).map((c) => [c.tipo, c.num, c.banco, c.monto, c.emision, c.vence, this.cartas.estado(c)]),
        notas: ['Corte mensual: se incluyen las cartas emitidas hasta el período seleccionado. Los archivos adjuntos no se incrustan en el Excel.'],
      });
    }
    if (puedeVerPersonal) {
      const trabajadores = this.personal.todos(o);
      this.excel.hojaTabla(wb, {
        nombre: 'Personal', titulo: 'PADRÓN DE MANO DE OBRA', sub: `${o.nombre} · Situación al cierre de ${mes}`, tema: 'atlanta',
        columnas: [
          { h: 'Trabajador', w: 30, f: 'texto' }, { h: 'DNI', w: 14, f: 'texto' }, { h: 'Cargo', w: 24, f: 'texto' }, { h: 'Categoría', w: 18, f: 'texto' },
          { h: 'Ingreso', w: 14, f: 'fecha' }, { h: 'Cese', w: 14, f: 'fecha' }, { h: 'Pago mensual (S/)', w: 18, f: 'moneda' }, { h: 'Estado', w: 12, f: 'texto' },
        ],
        filas: trabajadores.filter((t) => !t.ini || t.ini.slice(0, 7) <= periodo).map((t) => [t.nombre, t.dni, t.cargo, t.cat, t.ini, t.fin, t.mensual, this.personal.activo(t) ? 'Activo' : 'Cesado']),
        notas: ['Corte mensual: se incluyen trabajadores con fecha de ingreso hasta el período seleccionado. Los pagos del período están en «Planillas y pagos».'],
      });
    }

    const actividad: (string | number)[][] = [];
    if (this.usuarios.puede('Valorizaciones', 'ver')) {
      for (const v of valores) for (const h of v.historial || []) if (h.fecha.startsWith(periodo)) {
        actividad.push([h.fecha, h.hora, h.usuario, h.rol, 'Valorizaciones', h.accion, `Valorización N.º ${v.n} · ${mLabel(v.key)} ${v.key.slice(0, 4)}`, h.version, h.comentario || '']);
      }
    }
    if (this.usuarios.puede('Calendario de obra', 'ver')) {
      for (const h of o.calEstado.historial || []) if (h.fecha.startsWith(periodo)) {
        actividad.push([h.fecha, h.hora, h.usuario, h.rol, 'Calendario de obra', h.accion, `Calendario · versión ${h.version}`, h.version, h.comentario || '']);
      }
    }
    actividad.sort((a, b) => `${a[0]} ${a[1]}`.localeCompare(`${b[0]} ${b[1]}`));
    this.excel.hojaTabla(wb, {
      nombre: 'Actividad', titulo: 'ACTIVIDAD DEL MES', sub: `${o.nombre} · ${mes}`, tema: 'atlanta',
      columnas: [
        { h: 'Fecha', w: 14, f: 'fecha' }, { h: 'Hora', w: 10, f: 'texto' }, { h: 'Usuario', w: 24, f: 'texto' }, { h: 'Rol', w: 20, f: 'texto' },
        { h: 'Módulo', w: 22, f: 'texto' }, { h: 'Acción', w: 38, f: 'texto' }, { h: 'Registro afectado', w: 36, f: 'texto' }, { h: 'Versión', w: 10, f: 'entero' }, { h: 'Comentario', w: 44, f: 'texto' },
      ],
      filas: actividad,
      notas: ['El historial disponible actualmente registra acciones de valorizaciones y calendario. La auditoría general de los demás módulos aún debe implementarse.'],
    });
    return wb;
  }

  /** ExcelJS no crea gráficos nativos; se genera la Curva S con Chart.js y se inserta como imagen PNG. */
  private async agregarCurvaS(wb: any, ws: any, filas: ReturnType<AvanceModelo['filas']>, columnaInicial = 12, filaInicial = 3, ancho = 760, alto = 400): Promise<void> {
    const chartJs = await import('chart.js');
    chartJs.Chart.register(chartJs.CategoryScale, chartJs.LinearScale, chartJs.PointElement, chartJs.LineElement, chartJs.LineController, chartJs.BarElement, chartJs.BarController, chartJs.Legend, chartJs.Tooltip);
    const canvas = document.createElement('canvas');
    canvas.width = 1400;
    canvas.height = 700;
    const fondo = {
      id: 'fondoCurvaS',
      beforeDraw(chart: any) {
        const { ctx, width, height } = chart;
        ctx.save(); ctx.fillStyle = '#121b2d'; ctx.fillRect(0, 0, width, height); ctx.restore();
      },
    };
    const etiquetaReal = {
      id: 'etiquetaRealAcumulado',
      afterDatasetsDraw(chart: any) {
        const meta = chart.getDatasetMeta(0), ctx = chart.ctx;
        ctx.save(); ctx.font = 'bold 18px Arial'; ctx.fillStyle = '#F5A000'; ctx.textAlign = 'center';
        meta.data.forEach((point: any, i: number) => {
          const value = filas[i]?.eaPct;
          if (value == null) return;
          ctx.fillText(`${value.toFixed(1)}%`, point.x, point.y - 14);
        });
        ctx.restore();
      },
    };
    const chart = new chartJs.Chart(canvas, {
      type: 'bar',
      data: {
        labels: filas.map((r) => [mShort(r.key), `${r.dias}d`]),
        datasets: [
          { type: 'line', label: 'Real acumulado', data: filas.map((r) => r.eaPct == null ? null : r.eaPct / 100), borderColor: '#F5A000', backgroundColor: '#121b2d', pointBorderColor: '#F5A000', pointBackgroundColor: '#121b2d', pointBorderWidth: 3, pointRadius: 6, showLine: false, order: 0 },
          { type: 'line', label: 'Plan acumulado', data: filas.map((r) => r.paPct / 100), borderColor: '#AEB8C8', backgroundColor: '#AEB8C8', pointRadius: 0, borderWidth: 2, borderDash: [7, 6], tension: 0, spanGaps: false, order: 1 },
          { type: 'bar', label: 'Programado mensual', data: filas.map((r) => r.pDef ? r.pmPct / 100 : null), backgroundColor: '#263650', borderColor: '#263650', borderRadius: 4, order: 2 },
          { type: 'bar', label: 'Ejecutado mensual', data: filas.map((r) => r.emPct == null ? null : r.emPct / 100), backgroundColor: '#F5A000', borderColor: '#F5A000', borderRadius: 4, order: 3 },
        ],
      },
      options: {
        responsive: false, animation: false, devicePixelRatio: 1,
        plugins: {
          legend: { position: 'top', align: 'end', labels: { color: '#D0D5DD', usePointStyle: true, pointStyle: 'circle', boxWidth: 10, padding: 16, font: { family: 'Arial', size: 14 } } },
          tooltip: { enabled: false },
        },
        scales: {
          x: { stacked: false, grid: { display: false }, border: { color: '#26354e' }, ticks: { color: '#AEB8C8', font: { family: 'Arial', size: 13 }, maxRotation: 0 } },
          y: { min: 0, max: 1, border: { display: false }, grid: { color: '#26354e', lineWidth: 1 }, ticks: { stepSize: 0.2, color: '#AEB8C8', padding: 8, font: { family: 'Arial', size: 13 }, callback: (v: string | number) => `${Math.round(Number(v) * 100)}%` } },
        },
      },
      plugins: [fondo, etiquetaReal],
    } as any);
    const dataUrl = canvas.toDataURL('image/png');
    const imageId = wb.addImage({ base64: dataUrl.split(',')[1], extension: 'png' });
    ws.addImage(imageId, { tl: { col: columnaInicial, row: filaInicial }, ext: { width: ancho, height: alto } });
    chart.destroy();
  }

  private async cargarPlantillaFormato(): Promise<any> {
    const lib = await this.excel.cargar();
    const response = await fetch(new URL('assets/formato-obras.xlsx', document.baseURI));
    if (!response.ok) throw new Error('No se pudo cargar la plantilla Excel de obras.');
    const wb = new lib.Workbook();
    await wb.xlsx.load(await response.arrayBuffer());
    wb.creator = 'Atlanta E.I.R.L. · Gestión de obras';
    return wb;
  }

  private copiarEstiloFila(ws: any, origen: number, destino: number, columnas: number): void {
    if (origen === destino) return;
    for (let col = 1; col <= columnas; col++) {
      const from = ws.getRow(origen).getCell(col), to = ws.getRow(destino).getCell(col);
      if (from.hasStyle) to.style = structuredClone(from.style);
      if (from.numFmt) to.numFmt = from.numFmt;
      if (from.alignment) to.alignment = structuredClone(from.alignment);
      if (from.border) to.border = structuredClone(from.border);
    }
    ws.getRow(destino).height = ws.getRow(origen).height;
  }

  private colorearBanda(ws: any, fila: number, desde: number, hasta: number, fondo: string, texto = 'FFFFFFFF'): void {
    for (let col = desde; col <= hasta; col++) {
      const celda = ws.getRow(fila).getCell(col);
      // ExcelJS can share a blank cell's style with its column. Detach before styling
      // so a header fill never paints the entire sheet column.
      celda.style = structuredClone(celda.style || {});
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fondo } };
      celda.font = { ...celda.font, bold: true, color: { argb: texto } };
      celda.alignment = { ...celda.alignment, vertical: 'middle', horizontal: 'center', wrapText: true };
    }
  }

  private colorearTitulo(ws: any, celda: string): void {
    const c = ws.getCell(celda);
    c.style = structuredClone(c.style || {});
    c.font = { ...c.font, name: 'Arial', size: 16, bold: true, color: { argb: 'FFC62828' } };
    c.alignment = { ...c.alignment, horizontal: 'center', vertical: 'middle', wrapText: true };
  }

  private async libroAvanceFisico(o: Obra, libroExistente?: any, hasta?: string): Promise<unknown> {
    const wb = libroExistente || await this.cargarPlantillaFormato();
    const ws = wb.getWorksheet('FORMATO N°02');
    const curva = wb.getWorksheet('FORMATO N°02 CURVA S');
    if (!ws || !curva) throw new Error('La plantilla no contiene el formato de avance físico.');
    const filas = this.avance.filas(o).filter((r) => !hasta || r.key <= hasta);
    const set = (sheet: any, cell: string, value: unknown) => { sheet.getCell(cell).value = value as any; };
    set(ws, 'A1', 'CONTROL GENERAL DE AVANCE DE OBRA'); set(ws, 'A2', 'FORMATO N°02');
    this.colorearTitulo(ws, 'A1'); ws.getCell('A2').font = { ...ws.getCell('A2').font, bold: true, size: 13, color: { argb: 'FF1F2937' } };
    set(ws, 'A3', 'ENTIDAD'); set(ws, 'B3', `: ${o.entidad}`); set(ws, 'L3', 'MONTO CONTRATADO :'); set(ws, 'M3', o.monto);
    set(ws, 'A4', 'CONTRATO DE OBRA'); set(ws, 'B4', `: ${o.contrato}`); set(ws, 'L4', 'PLAZO DE EJECUCION VIGENTE :'); set(ws, 'M4', `${Plazo.plazoVigente(o)} d.c.`);
    set(ws, 'A5', 'OBRA'); set(ws, 'B5', `: ${o.nombre}`); set(ws, 'L5', 'FECHA DE INICIO DE OBRA :'); set(ws, 'M5', this.excel.fecha(o.inicio));
    set(ws, 'A6', 'CONTRATISTA'); set(ws, 'B6', `: ${o.contratista}`); set(ws, 'L6', 'FECHA VIGENTE DE TERMINO DE OBRA :'); set(ws, 'M6', this.excel.fecha(Plazo.finVigente(o)));
    set(ws, 'A7', 'SUPERVISION'); set(ws, 'B7', `: ${o.supervisor || '—'}`);
    const encabezados = ['N°','MES','PROGRAMADO MENSUAL','PROGRAMADO ACUMULADO','% PROGRAMADO MENSUAL','% PROGRAMADO ACUMULADO','EJECUTADO MENSUAL','EJECUTADO ACUMULADO','% EJECUTADO MENSUAL','% EJECUTADO ACUMULADO','ESTADO','80% PROGRAMADO','% EJECUTADO','CONCLUSIÓN'];
    encabezados.forEach((v,i)=>set(ws,`${String.fromCharCode(65+i)}10`,v));
    this.colorearBanda(ws, 9, 1, 2, 'FF344054'); this.colorearBanda(ws, 9, 3, 6, 'FF164E8B'); this.colorearBanda(ws, 9, 7, 10, 'FFC62828'); this.colorearBanda(ws, 9, 11, 14, 'FF344054');
    this.colorearBanda(ws, 10, 1, 2, 'FF475467'); this.colorearBanda(ws, 10, 3, 6, 'FF164E8B'); this.colorearBanda(ws, 10, 7, 10, 'FFC62828'); this.colorearBanda(ws, 10, 11, 14, 'FF475467');
    filas.forEach((r,i)=>{
      const n=11+i; this.copiarEstiloFila(ws,11,n,14);
      const vals: unknown[]=[r.n,`${mLabel(r.key)} ${r.key.slice(0,4)}`,r.pDef?r.pm:null,r.pDef||r.pa>0?r.pa:null,r.pDef?r.pmPct/100:null,r.pDef||r.pa>0?r.paPct/100:null,r.em,r.ea,r.emPct==null?null:r.emPct/100,r.eaPct==null?null:r.eaPct/100,r.estado.texto,r.pDef||r.pa>0?r.paPct*0.8/100:null,r.eaPct==null?null:r.eaPct/100,(r.eaPct==null||!(r.pDef||r.pa>0))?'':r.eaPct>=r.paPct*0.8?'NO SOLICITAR CALENDARIO ACELERADO':'SOLICITAR CALENDARIO ACELERADO'];
      vals.forEach((v,j)=>set(ws,`${String.fromCharCode(65+j)}${n}`,v));
    });
    const totalRow=11+filas.length; this.copiarEstiloFila(ws,18,totalRow,14);
    set(ws,`A${totalRow}`,'TOTAL'); set(ws,`C${totalRow}`,filas.reduce((s,r)=>s+(r.pDef?r.pm:0),0)); set(ws,`D${totalRow}`,filas.at(-1)?.pa||0); set(ws,`E${totalRow}`,filas.reduce((s,r)=>s+(r.pDef?r.pmPct:0),0)/100); set(ws,`F${totalRow}`,(filas.at(-1)?.paPct||0)/100); set(ws,`G${totalRow}`,filas.reduce((s,r)=>s+(r.em||0),0)); set(ws,`H${totalRow}`,filas.at(-1)?.ea||0); set(ws,`I${totalRow}`,filas.reduce((s,r)=>s+(r.emPct||0),0)/100); set(ws,`J${totalRow}`,filas.at(-1)?.eaPct==null?null:filas.at(-1)!.eaPct!/100);
    if (!libroExistente) wb.worksheets.slice().forEach((s:any)=>{if(s.name!=='FORMATO N°02'&&s.name!=='FORMATO N°02 CURVA S') wb.removeWorksheet(s.id);});
    // Las celdas de los extremos están fusionadas con la fila de grupos; coloreamos solo las subcolumnas libres al final.
    this.colorearBanda(ws, 10, 3, 6, 'FF164E8B'); this.colorearBanda(ws, 10, 7, 10, 'FFC62828'); this.colorearBanda(ws, 10, 12, 14, 'FF475467');

    set(curva,'A1','CONTROL GENERAL DE AVANCE DE OBRA'); set(curva,'A2','FORMATO N°02');
    this.colorearTitulo(curva, 'A1'); curva.getCell('A2').font = { ...curva.getCell('A2').font, bold: true, size: 13, color: { argb: 'FF1F2937' } };
    set(curva,'A3','ENTIDAD'); set(curva,'B3',`: ${o.entidad}`); set(curva,'A4','CONTRATO DE OBRA'); set(curva,'B4',`: ${o.contrato}`); set(curva,'A5','OBRA'); set(curva,'B5',`: ${o.nombre}`); set(curva,'A6','CONTRATISTA'); set(curva,'B6',`: ${o.contratista}`); set(curva,'H6','MONTO CONTRATADO'); set(curva,'I6',o.monto); set(curva,'J6','s/IGV');
    const headers=['N°','FECHA','DÍAS','MONTO MENSUAL','MONTO ACUMULADO','% MENSUAL','% ACUMULADO','MONTO MENSUAL','MONTO ACUMULADO','% MENSUAL','% ACUMULADO']; headers.forEach((v,i)=>set(curva,`${String.fromCharCode(65+i)}33`,v));
    this.colorearBanda(curva, 32, 1, 3, 'FF344054'); this.colorearBanda(curva, 32, 4, 7, 'FF164E8B'); this.colorearBanda(curva, 32, 8, 11, 'FFED7D31');
    this.colorearBanda(curva, 33, 1, 3, 'FF475467'); this.colorearBanda(curva, 33, 4, 7, 'FF164E8B'); this.colorearBanda(curva, 33, 8, 11, 'FFED7D31');
    const baseline=34; this.copiarEstiloFila(curva,34,baseline,11); [0,this.excel.fecha(o.inicio),0,0,0,0,0,0,0,0,0].forEach((v,i)=>set(curva,`${String.fromCharCode(65+i)}${baseline}`,v));
    const periodos=Plazo.periodosObra(o);
    filas.forEach((r,i)=>{const n=35+i; this.copiarEstiloFila(curva,35,n,11); const p=periodos.find(x=>x.key===r.key); const vals=[i+1,this.excel.fecha(p?.hasta),r.dias,r.pDef?r.pm:null,r.pDef||r.pa>0?r.pa:null,r.pDef?r.pmPct/100:null,r.pDef||r.pa>0?r.paPct/100:null,r.em,r.ea,r.emPct==null?null:r.emPct/100,r.eaPct==null?null:r.eaPct/100]; vals.forEach((v,j)=>set(curva,`${String.fromCharCode(65+j)}${n}`,v));});
    const curveTotal=35+filas.length; this.copiarEstiloFila(curva,42,curveTotal,11); set(curva,`A${curveTotal}`,'TOTAL'); set(curva,`C${curveTotal}`,filas.reduce((s,r)=>s+r.dias,0)); set(curva,`D${curveTotal}`,filas.reduce((s,r)=>s+(r.pDef?r.pm:0),0)); set(curva,`E${curveTotal}`,filas.at(-1)?.pa||0); set(curva,`F${curveTotal}`,filas.reduce((s,r)=>s+(r.pDef?r.pmPct:0),0)/100); set(curva,`G${curveTotal}`,(filas.at(-1)?.paPct||0)/100); set(curva,`H${curveTotal}`,filas.reduce((s,r)=>s+(r.em||0),0)); set(curva,`I${curveTotal}`,filas.at(-1)?.ea||0); set(curva,`J${curveTotal}`,filas.reduce((s,r)=>s+(r.emPct||0),0)/100); set(curva,`K${curveTotal}`,filas.at(-1)?.eaPct==null?null:filas.at(-1)!.eaPct!/100);
    this.colorearBanda(curva,curveTotal,1,3,'FF344054'); this.colorearBanda(curva,curveTotal,4,7,'FF164E8B'); this.colorearBanda(curva,curveTotal,8,11,'FFED7D31');
    curva.getCell(34,12).value='Inicio';
    filas.forEach((r,i)=>{curva.getCell(35+i,12).value=`${mShort(r.key).slice(0,3)} ${r.dias}d`;});
    curva.getColumn(12).hidden=true;
    curva.pageSetup.orientation='landscape'; curva.pageSetup.paperSize=9; curva.pageSetup.fitToPage=true; curva.pageSetup.fitToWidth=1; curva.pageSetup.fitToHeight=1; curva.pageSetup.scale=100; curva.pageSetup.firstPageNumber=2; curva.pageSetup.useFirstPageNumber=true; curva.pageSetup.printArea=`A1:K${curveTotal}`; curva.pageSetup.horizontalCentered=true; curva.pageSetup.showGridLines=false;
    curva.pageMargins={left:0.2,right:0.2,top:0.25,bottom:0.25,header:0.1,footer:0.1};
    curva.views=[{state:'normal',showGridLines:false,zoomScale:85}];
    return wb;
  }

  /** Inserta un gráfico OOXML nativo y editable en Excel sobre las columnas de la tabla. */
  private async agregarGraficoCurvaNativo(blob: Blob, cantidad: number): Promise<Blob> {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const last = Math.max(35, 34 + cantidad);
    const tab = "'FORMATO N°02 CURVA S'!";
    const line = (idx: number, name: string, col: string, color: string, dash = false) => `<c:ser><c:idx val="${idx}"/><c:order val="${idx}"/><c:tx><c:v>${name}</c:v></c:tx><c:cat><c:strRef><c:f>${tab}$L$34:$L$${last}</c:f></c:strRef></c:cat><c:val><c:numRef><c:f>${tab}$${col}$34:$${col}$${last}</c:f></c:numRef></c:val><c:spPr><a:ln w="28575"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill>${dash?'<a:prstDash val="dash"/>':''}</a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="19050"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:ln></c:spPr></c:marker><c:smooth val="0"/></c:ser>`;
    const chartXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:lang val="es-PE"/><c:chart><c:plotArea><c:layout/><c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${line(0,'Programado acumulado','G','4472C4',true)}${line(1,'Ejecutado acumulado','K','C00000')}<c:marker val="1"/><c:smooth val="0"/><c:axId val="62001"/><c:axId val="62002"/></c:lineChart>
    <c:catAx><c:axId val="62001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:solidFill><a:srgbClr val="B7C9D6"/></a:solidFill></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1000"><a:solidFill><a:srgbClr val="404040"/></a:solidFill><a:latin typeface="Arial"/></a:defRPr></a:pPr><a:endParaRPr lang="es-PE"/></a:p></c:txPr><c:crossAx val="62002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx>
    <c:valAx><c:axId val="62002"/><c:scaling><c:orientation val="minMax"/><c:max val="1"/><c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="D9E2F3"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="0%" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1000"><a:solidFill><a:srgbClr val="404040"/></a:solidFill><a:latin typeface="Arial"/></a:defRPr></a:pPr><a:endParaRPr lang="es-PE"/></a:p></c:txPr><c:crossAx val="62001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/><c:majorUnit val="0.2"/></c:valAx>
    </c:plotArea><c:legend><c:legendPos val="b"/><c:layout/><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1000"><a:solidFill><a:srgbClr val="404040"/></a:solidFill><a:latin typeface="Arial"/></a:defRPr></a:pPr><a:endParaRPr lang="es-PE"/></a:p></c:txPr><c:overlay val="0"/></c:legend><c:plotVisOnly val="0"/><c:dispBlanksAs val="span"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr></c:chartSpace>`;
    const drawingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"><xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>7</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>10</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>30</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="1" name="Curva S nativa"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart r:id="rId1"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>`;
    const nsMain='http://schemas.openxmlformats.org/spreadsheetml/2006/main', nsRel='http://schemas.openxmlformats.org/officeDocument/2006/relationships', nsPackage='http://schemas.openxmlformats.org/package/2006/relationships';
    const parseXml=(xml:string)=>new DOMParser().parseFromString(xml,'application/xml');
    const workbookDoc=parseXml(await zip.file('xl/workbook.xml')!.async('string'));
    const relsDoc=parseXml(await zip.file('xl/_rels/workbook.xml.rels')!.async('string'));
    const curveSheet=Array.from(workbookDoc.getElementsByTagNameNS(nsMain,'sheet')).find((el)=>el.getAttribute('name')==='FORMATO N°02 CURVA S');
    const sheetRid=curveSheet?.getAttributeNS(nsRel,'id');
    const sheetRel=Array.from(relsDoc.getElementsByTagNameNS(nsPackage,'Relationship')).find((el)=>el.getAttribute('Id')===sheetRid);
    if(!sheetRel) throw new Error('No se encontró la hoja de Curva S en el libro exportado.');
    const sheetTarget=sheetRel.getAttribute('Target')||'';
    const sheetPath=sheetTarget.startsWith('/')?sheetTarget.slice(1):`xl/${sheetTarget.replace(/^\.\.\//,'')}`;
    const sheetFile=sheetPath.slice(sheetPath.lastIndexOf('/')+1);
    const sheetRelsPath=`xl/worksheets/_rels/${sheetFile}.rels`;
    const drawingPath='xl/drawings/drawing1.xml', chartPath='xl/charts/chart1.xml';
    const sheetDrawingRid='rIdCurvaS';
    zip.file(chartPath, chartXml);
    zip.file(drawingPath, drawingXml.replace('r:id="rId1"','r:id="rIdChart"'));
    zip.file('xl/drawings/_rels/drawing1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${nsPackage}"><Relationship Id="rIdChart" Type="${nsRel}/chart" Target="../charts/chart1.xml"/></Relationships>`);
    zip.file(sheetRelsPath, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${nsPackage}"><Relationship Id="${sheetDrawingRid}" Type="${nsRel}/drawing" Target="../drawings/drawing1.xml"/></Relationships>`);
    let sheet = await zip.file(sheetPath)!.async('string');
    sheet = sheet.replace('</worksheet>', `<drawing r:id="${sheetDrawingRid}"/></worksheet>`);
    sheet = sheet.replace(/<sheetPr([^>]*)>([\s\S]*?)<\/sheetPr>/, (_match, attrs: string, inner: string) => {
      const setup = /<pageSetUpPr\b[^>]*\/>/.test(inner)
        ? inner.replace(/<pageSetUpPr\b[^>]*\/>/, '<pageSetUpPr fitToPage="1"/>')
        : `${inner}<pageSetUpPr fitToPage="1"/>`;
      return `<sheetPr${attrs}>${setup}</sheetPr>`;
    });
    sheet = sheet.replace(/<pageSetup\b([^>]*)\/>/, (_match, attrs: string) => {
      let next = attrs.replace(/\s+scale="[^"]*"/, '');
      const setAttr = (source: string, key: string, value: string) => new RegExp(`\\b${key}="[^"]*"`).test(source) ? source.replace(new RegExp(`\\b${key}="[^"]*"`), `${key}="${value}"`) : `${source} ${key}="${value}"`;
      next = setAttr(next,'fitToWidth','1'); next = setAttr(next,'fitToHeight','1'); next = setAttr(next,'firstPageNumber','2'); next = setAttr(next,'useFirstPageNumber','1');
      return `<pageSetup${next}/>`;
    });
    zip.file(sheetPath, sheet);
    let types = await zip.file('[Content_Types].xml')!.async('string');
    types = types.replace('</Types>', '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/><Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>');
    zip.file('[Content_Types].xml', types);
    const out = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    return new Blob([out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  private async construirLibroAvanceFisico(o: Obra, titulo: string): Promise<unknown> {
    const filas = this.avance.filas(o);
    const wb = this.excel.libro(`${titulo} · ${o.nombre}`);
    const ws = this.excel.hojaTabla(wb, {
      nombre: 'Avance físico', titulo, sub: this.sub(o), tema: 'atlanta',
      columnas: [
        { h: 'N.º', w: 8, f: 'entero' }, { h: 'Período', w: 15, f: 'texto' }, { h: 'Días', w: 8, f: 'entero' },
        { h: 'Programado mensual S/', w: 19, f: 'moneda' }, { h: 'Programado acumulado S/', w: 21, f: 'moneda' },
        { h: '% programado mensual', w: 17, f: 'pct' }, { h: '% programado acumulado', w: 18, f: 'pct' },
        { h: 'Ejecutado aprobado mensual S/', w: 22, f: 'moneda' }, { h: 'Ejecutado aprobado acumulado S/', w: 24, f: 'moneda' },
        { h: '% ejecutado mensual', w: 17, f: 'pct' }, { h: '% ejecutado acumulado', w: 18, f: 'pct' },
        { h: 'Diferencia acumulada (puntos)', w: 21, f: 'pts' }, { h: 'Estado', w: 34, f: 'texto' },
      ],
      filas: filas.map((r) => [r.n, `${mLabel(r.key)} ${r.key.slice(0, 4)}`, r.dias, r.pDef ? r.pm : null,
        r.pDef || r.pa > 0 ? r.pa : null, r.pDef ? r.pmPct : null, r.pDef || r.pa > 0 ? r.paPct : null,
        r.em, r.ea, r.emPct, r.eaPct, r.dif, r.estado.texto]),
      notas: [`Monto contractual: S/ ${fmt(o.monto)}. Total ejecutado aprobado: S/ ${fmt(this.vals.totalEjecutado(o))}.`,
        'El ejecutado considera únicamente valorizaciones aprobadas. La Curva S compara los porcentajes acumulados programado y ejecutado.'],
    });
    if (filas.length) await this.agregarCurvaS(wb, ws, filas, 14);
    return wb;
  }

  private async libroCalendario(o: Obra, libroExistente?: any): Promise<unknown> {
    const wb = libroExistente || await this.cargarPlantillaFormato();
    const ws = wb.getWorksheet('CV');
    if (!ws) throw new Error('La plantilla no contiene el formato de calendario valorizado.');
    const set=(cell:string,value:unknown)=>{ws.getCell(cell).value=value as any;};
    set('A1','CALENDARIO VALORIZADO DE OBRA');
    this.colorearTitulo(ws, 'A1');
    [['A4','PROYECTO'],['B4',`: ${o.nombre} · Contrato ${o.contrato}`],['A5','ENTIDAD'],['B5',`: ${o.entidad}`],['A6','CONTRATISTA'],['B6',`: ${o.contratista}`],['A7','SUPERVISIÓN'],['B7',`: ${o.supervisor||'—'}`]].forEach(([c,v])=>set(c as string,v));
    const periodos=Plazo.periodosObra(o), meses=periodos.map(p=>p.key), partidas=this.calendario.partidas(o);
    periodos.forEach((p,i)=>{const col=7+i; ws.getCell(8,col).value=i+1; ws.getCell(9,col).value=this.excel.fecha(`${p.key}-01`); ws.getColumn(col).hidden=false; ws.getColumn(col).width=12;});
    this.colorearBanda(ws, 9, 1, 6, 'FF164E8B'); if (periodos.length) this.colorearBanda(ws, 9, 7, 6+periodos.length, 'FF164E8B');
    const items=this.calendario.items(o);
    items.forEach((it,i)=>{const row=10+i; const styleRow=it.type==='cap'?10:it.type==='sub'?11:12; this.copiarEstiloFila(ws,styleRow,row,Math.max(6,6+periodos.length));
      let vals:unknown[];
      if(it.type!=='par'){const sub=this.calendario.subtotalesDe(o,it.code,meses); vals=[it.code,it.desc,null,null,null,sub.parcial,...meses.map(k=>sub.porMes[k]||0)];}
      else {const p=it as import('../modelos/tipos').Partida; vals=[p.code,p.desc,p.und,p.metrado,p.pu,this.calendario.parcial(p),...meses.map(k=>p.months[k]||0)];}
      vals.forEach((v,j)=>ws.getRow(row).getCell(j+1).value=v as any);
    });
    const totalRow=10+items.length; this.copiarEstiloFila(ws,10,totalRow,6+periodos.length); ws.getCell(totalRow,2).value='TOTAL PROGRAMADO'; ws.getCell(totalRow,6).value=partidas.reduce((s,p)=>s+this.calendario.parcial(p),0); meses.forEach((k,i)=>ws.getCell(totalRow,7+i).value=partidas.reduce((s,p)=>s+(p.months[k]||0),0));
    for(let c=7+periodos.length;c<=43;c++) ws.getColumn(c).hidden=true;
    if (!libroExistente) { const rest=wb.worksheets.slice(); rest.forEach((s:any)=>{if(s.name!=='CV')wb.removeWorksheet(s.id);}); }
    ws.pageSetup.orientation='landscape'; ws.pageSetup.fitToPage=true; ws.pageSetup.fitToWidth=1; ws.pageSetup.fitToHeight=0;
    return wb;
  }

  private hojaCalendario(wb: unknown, o: Obra): void {
    const items = this.calendario.items(o);
    const periodos = Plazo.periodosObra(o);
    const meses = periodos.map((p) => p.key);
    const partidas = this.calendario.partidas(o);
    const totalParcial = partidas.reduce((total, p) => total + this.calendario.parcial(p), 0);
    const totalMensual = meses.map((mes) => partidas.reduce((total, p) => total + (p.months[mes] || 0), 0));
    this.excel.hojaTabla(wb, {
      nombre: 'Calendario', titulo: 'Calendario valorizado de obra', sub: `${this.sub(o)} · Versión ${o.calEstado.version} · ${o.calEstado.estado}`,
      columnas: [
        { h: 'Ítem', w: 14, f: 'texto' }, { h: 'Partida / descripción', w: 46, f: 'texto' }, { h: 'Und.', w: 9, f: 'texto' },
        { h: 'Metrado', w: 13, f: 'metrado' }, { h: 'P.U. (S/)', w: 14, f: 'moneda' }, { h: 'Parcial (S/)', w: 16, f: 'moneda' },
        ...periodos.map((p) => ({ h: `${mShort(p.key)} (${p.dias} d)`, w: 15, f: 'moneda' as const })),
      ],
      filas: items.map((r) => {
        if (r.type !== 'par') {
          const st = this.calendario.subtotalesDe(o, r.code, meses);
          return [r.code, r.desc, null, null, null, st.parcial, ...meses.map((k) => st.porMes[k] || null)];
        }
        const p = r as import('../modelos/tipos').Partida;
        return [p.code, p.desc, p.und, p.metrado || null, p.pu || null, this.calendario.parcial(p), ...meses.map((k) => p.months[k] || null)];
      }),
      total: ['TOTAL PROGRAMADO', null, null, null, null, totalParcial, ...totalMensual],
      notas: ['Capítulos y subcapítulos suman sus partidas de detalle. Los P.U. no incluyen IGV.',
        'Los montos mensuales se exportan desde la versión visible del calendario; personal pagado no forma parte de este cronograma.'],
    });
  }

  private sub(o: Obra): string {
    return `${o.nombre} · Contrato ${o.contrato}`;
  }

  /** Hoja «Obra»: datos de identificación + quién y cuándo generó el reporte. */
  private hojaObra(wb: unknown, o: Obra, reporte: string): void {
    this.excel.hojaDatos(wb, 'Obra', reporte, [
      ['Obra', o.nombre], ['N.º de contrato', o.contrato], ['Entidad contratante', o.entidad], ['RUC de la entidad', o.rucEntidad],
      ['Contratista', o.contratista], ['Sistema de contratación', o.sistema], ['Monto contractual (S/)', o.monto, 'moneda'],
      ['Plazo vigente (días)', Plazo.plazoVigente(o), 'entero'], ['Inicio', o.inicio, 'fecha'], ['Fin vigente', Plazo.finVigente(o), 'fecha'],
      ['Estado de la obra', o.estado], ['Generado el', hoyIso(), 'fecha'], ['Generado por', this.usuarios.sesion().nombre || '—'],
    ]);
  }

  /** Valorizaciones e historial de trazabilidad. */
  private libroValorizaciones(o: Obra): unknown {
    const wb = this.excel.libro('Valorizaciones');
    this.hojaObra(wb, o, 'Valorizaciones');
    const vs = this.vals.todas(o);
    this.excel.hojaTabla(wb, {
      nombre: 'Valorizaciones', titulo: 'Resumen de valorizaciones', sub: this.sub(o),
      columnas: [
        { h: 'N.º', w: 8, f: 'entero' }, { h: 'Período', w: 12, f: 'texto' }, { h: 'Días', w: 8, f: 'entero' }, { h: 'Estado', w: 23, f: 'texto' }, { h: 'Versión propuesta', w: 14, f: 'entero' },
        { h: 'VB (S/)', w: 16, f: 'moneda' }, { h: 'Reajuste (S/)', w: 16, f: 'moneda' }, { h: 'Deducción (S/)', w: 16, f: 'moneda' }, { h: 'Amort. directa (S/)', w: 17, f: 'moneda' }, { h: 'Amort. materiales (S/)', w: 18, f: 'moneda' },
        { h: 'Fondo garantía (S/)', w: 17, f: 'moneda' }, { h: 'Penalidades (S/)', w: 16, f: 'moneda' }, { h: 'VN (S/)', w: 16, f: 'moneda' }, { h: 'IGV (S/)', w: 16, f: 'moneda' }, { h: 'Total factura (S/)', w: 17, f: 'moneda' }, { h: 'Monto a pagar (S/)', w: 17, f: 'moneda' },
        { h: 'VB oficial (S/)', w: 16, f: 'moneda' }, { h: 'Aprobado por', w: 24, f: 'texto' }, { h: 'Fecha aprobación', w: 16, f: 'fecha' },
      ],
      filas: vs.map((v) => {
        const c = this.vals.calcular(v);
        return [v.n, v.key, v.dias, v.estado, v.version, v.vb, v.reaj, v.ded, v.advD, v.advM, v.fondo, v.pen, c.vn, c.igv, c.fact, c.pagar, v.oficial ? v.oficial.vb : null, v.oficial ? v.oficial.aprobadoPor : '', v.oficial ? v.oficial.fecha : null];
      }),
      notas: ['La versión propuesta puede estar pendiente de revisión. Solo la versión oficial aprobada alimenta el avance físico.', 'Los cálculos exportados provienen del modelo de valorizaciones del sistema.'],
    });
    this.excel.hojaTabla(wb, {
      nombre: 'Historial', titulo: 'Historial de auditoría de valorizaciones', sub: this.sub(o),
      columnas: [
        { h: 'Valorización', w: 13, f: 'entero' }, { h: 'Fecha', w: 13, f: 'fecha' }, { h: 'Hora', w: 9, f: 'texto' }, { h: 'Usuario', w: 24, f: 'texto' }, { h: 'Rol', w: 18, f: 'texto' }, { h: 'Acción', w: 38, f: 'texto' },
        { h: 'Versión', w: 10, f: 'entero' }, { h: 'Motivo / comentario', w: 48, f: 'texto' }, { h: 'Valores anteriores', w: 55, f: 'texto' }, { h: 'Valores nuevos / aprobados', w: 55, f: 'texto' },
      ],
      filas: vs.flatMap((v) =>
        (v.historial || []).map((h) => [v.n, h.fecha, h.hora, h.usuario, h.rol, h.accion, h.version, h.comentario || '', h.valoresAnteriores ? JSON.stringify(h.valoresAnteriores) : '', h.valoresNuevos ? JSON.stringify(h.valoresNuevos) : h.valoresAprobados ? JSON.stringify(h.valoresAprobados) : '']),
      ),
      notas: ['La trazabilidad registra las acciones disponibles en el sistema. El almacenamiento actual es local al navegador y no equivale a una auditoría inviolable de servidor.'],
    });
    return wb;
  }

  /** Libro único de expediente con las hojas que el rol puede ver. */
  private async libroExpediente(o: Obra): Promise<unknown> {
    const wb = this.libroValorizaciones(o);
    const rows = this.avance.filas(o);
    const totalEj = this.vals.totalEjecutado(o);
    if (this.usuarios.puede('Avance físico', 'ver')) {
      const wsAvance = this.excel.hojaTabla(wb, {
        nombre: 'Avance físico', titulo: 'Avance físico: programado vs ejecutado', sub: this.sub(o),
        columnas: [
          { h: 'Período', w: 12, f: 'texto' }, { h: 'Días', w: 8, f: 'entero' }, { h: 'Programado mes (S/)', w: 18, f: 'moneda' }, { h: 'Programado acum. (S/)', w: 19, f: 'moneda' }, { h: '% prog. acum.', w: 14, f: 'pct' },
          { h: 'Ejecutado mes (S/)', w: 18, f: 'moneda' }, { h: 'Ejecutado acum. (S/)', w: 19, f: 'moneda' }, { h: '% ejec. acum.', w: 14, f: 'pct' }, { h: 'Estado', w: 36, f: 'texto' },
        ],
        filas: rows.map((r) => [r.key, r.dias, r.pDef ? r.pm : null, r.pDef || r.pa > 0 ? r.pa : null, r.pDef || r.pa > 0 ? r.paPct : null, r.em, r.ea, r.eaPct, r.estado.texto]),
        notas: [`Monto contractual: S/ ${fmt(o.monto)}. Total ejecutado aprobado: S/ ${fmt(totalEj)}.`, 'Los porcentajes de la hoja se exportan como porcentajes de Excel.'],
      });
      if (rows.length) await this.agregarCurvaS(wb, wsAvance, rows, 10);
    }
    if (this.usuarios.puede('Cartas de fianza', 'ver'))
      this.excel.hojaTabla(wb, {
        nombre: 'Cartas de fianza', titulo: 'Cartas de fianza', sub: this.sub(o),
        columnas: [{ h: 'Tipo', w: 24, f: 'texto' }, { h: 'Número', w: 18, f: 'texto' }, { h: 'Banco', w: 24, f: 'texto' }, { h: 'Monto (S/)', w: 16, f: 'moneda' }, { h: 'Emisión', w: 14, f: 'fecha' }, { h: 'Vencimiento', w: 14, f: 'fecha' }, { h: 'Estado', w: 18, f: 'texto' }],
        filas: this.cartas.todas(o).map((c) => [c.tipo, c.num, c.banco, c.monto, c.emision, c.vence, this.cartas.estado(c)]),
        notas: ['Este libro contiene metadatos de cartas; los archivos adjuntos binarios no se incrustan en el Excel.'],
      });
    if (this.usuarios.puede('Mano de obra', 'ver'))
      this.excel.hojaTabla(wb, {
        nombre: 'Mano de obra', titulo: 'Padrón de mano de obra', sub: this.sub(o),
        columnas: [
          { h: 'Trabajador', w: 30, f: 'texto' }, { h: 'DNI', w: 14, f: 'texto' }, { h: 'Cargo', w: 24, f: 'texto' }, { h: 'Categoría', w: 18, f: 'texto' }, { h: 'Ingreso', w: 14, f: 'fecha' },
          { h: 'Cese', w: 14, f: 'fecha' }, { h: 'Pago mensual (S/)', w: 18, f: 'moneda' }, { h: 'Total pagado (S/)', w: 18, f: 'moneda' }, { h: 'Estado', w: 12, f: 'texto' },
        ],
        filas: this.personal.todos(o).map((w) => [w.nombre, w.dni, w.cargo, w.cat, w.ini, w.fin, w.mensual, this.personal.pagadoTrabajador(o, w), this.personal.activo(w) ? 'Activo' : 'Cesado']),
      });
    if (this.usuarios.puede('Calendario de obra', 'ver')) this.hojaCalendario(wb, o);
    return wb;
  }

  /** Descarga la plantilla para importar una valorización. */
  async plantillaImportacion(): Promise<void> {
    await this.excel.cargar();
    const wb = this.excel.libro('Plantilla de importación de valorización');
    this.excel.hojaTabla(wb, {
      nombre: 'Importar valorización', titulo: 'Plantilla para importar valorización', sub: 'Completa una fila por valorización. No cambies los encabezados.',
      columnas: [
        { h: 'Periodo', w: 14, f: 'texto' }, { h: 'Dias', w: 10, f: 'entero' }, { h: 'VB', w: 16, f: 'moneda' }, { h: 'Reajuste', w: 16, f: 'moneda' }, { h: 'Deduccion', w: 16, f: 'moneda' },
        { h: 'AdelantoDirecto', w: 18, f: 'moneda' }, { h: 'AdelantoMateriales', w: 20, f: 'moneda' }, { h: 'FondoGarantia', w: 18, f: 'moneda' }, { h: 'Penalidades', w: 16, f: 'moneda' },
      ],
      filas: [['2026-10', 30, 10000, 0, 0, 0, 0, 0, 0]],
      notas: ['Periodo debe usar AAAA-MM. Importes en soles, sin separador de moneda. La fila de ejemplo debe reemplazarse.'],
    });
    this.excel.descargar(await this.excel.generar(wb), 'Plantilla-importacion-valorizacion.xlsx');
  }

  /** Lee el Excel de una valorización (plantilla del sistema o archivo simple con encabezados en la fila 1). Lanza un Error si no es válido. */
  async leerValorizacion(file: File): Promise<ValorizacionImportada> {
    if (file.size > 10 * 1024 * 1024) throw new Error('El archivo supera el máximo de 10 MB.');
    const lib = await this.excel.cargar();
    const wb = new lib.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const ws = wb.worksheets.find((x: { name: string }) => /importar valorizaci[oó]n/i.test(x.name)) || wb.worksheets[0];
    if (!ws || ws.rowCount < 2) throw new Error('El archivo no contiene una fila de encabezados y una fila de datos.');
    const norm = (x: unknown) => String(x == null ? '' : x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    let headers: Record<string, number> = {};
    ws.getRow(4).eachCell((c: { value: unknown }, i: number) => (headers[norm(c.value)] = i));
    // Admite la plantilla descargada (encabezados en fila 4) y archivos simples con encabezados en fila 1.
    let headerRow = 4;
    if (!Object.keys(headers).length || !('periodo' in headers)) {
      headers = {};
      ws.getRow(1).eachCell((c: { value: unknown }, i: number) => (headers[norm(c.value)] = i));
      headerRow = 1;
    }
    const aliases: Record<keyof ValorizacionImportada, string[]> = {
      key: ['periodo', 'mes'], dias: ['dias'], vb: ['vb', 'valorizacionbruta', 'montoejecutado'], reaj: ['reajuste', 'reaj'], ded: ['deduccion', 'ded'],
      advD: ['adelantodirecto', 'advd'], advM: ['adelantomateriales', 'advm'], fondo: ['fondogarantia', 'fondo'], pen: ['penalidades', 'pen'],
    };
    const idx = {} as Record<keyof ValorizacionImportada, number | undefined>;
    for (const [k, names] of Object.entries(aliases) as [keyof ValorizacionImportada, string[]][]) idx[k] = names.map((n) => headers[n]).find((i) => i != null);
    const missing = (['key', 'dias', 'vb'] as const).filter((k) => idx[k] == null);
    if (missing.length) throw new Error('Faltan columnas obligatorias: ' + missing.join(', ') + '. Descarga y usa la plantilla del sistema.');
    const row = ws.getRow(headerRow + 1);
    const val = (i?: number): unknown => {
      if (i == null) return '0';
      const v = row.getCell(i).value;
      return v && typeof v === 'object' && 'result' in (v as object) ? (v as { result: unknown }).result : (v ?? '0');
    };
    const d: ValorizacionImportada = {
      key: String(val(idx.key)).trim(), dias: String(val(idx.dias)), vb: String(val(idx.vb)), reaj: String(val(idx.reaj)), ded: String(val(idx.ded)),
      advD: String(val(idx.advD)), advM: String(val(idx.advM)), fondo: String(val(idx.fondo)), pen: String(val(idx.pen)),
    };
    if (!/^\d{4}-\d{2}$/.test(d.key)) throw new Error('El período debe tener formato AAAA-MM (ej.: 2026-10).');
    return d;
  }
}




