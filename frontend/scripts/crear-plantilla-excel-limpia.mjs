import fs from 'node:fs/promises';
import path from 'node:path';
import ExcelJS from 'exceljs';

const raiz = path.resolve(import.meta.dirname, '..');
const fuente = 'C:/Users/luisf/Downloads/sxd.xlsx';
const destino = path.join(raiz, 'public/assets/formato-obras.xlsx');
const hojas = ['CV', 'FORMATO N°02', 'FORMATO N°02 CURVA S'];

const original = new ExcelJS.Workbook();
await original.xlsx.readFile(fuente);
const limpio = new ExcelJS.Workbook();

for (const nombre of hojas) {
  const origen = original.getWorksheet(nombre);
  if (!origen) throw new Error(`No existe la hoja «${nombre}» en sxd.xlsx.`);
  const hoja = limpio.addWorksheet(nombre);

  hoja.properties = structuredClone(origen.properties);
  hoja.pageSetup = structuredClone(origen.pageSetup);
  hoja.pageMargins = structuredClone(origen.pageMargins);
  hoja.views = structuredClone(origen.views);
  hoja.headerFooter = structuredClone(origen.headerFooter);

  for (let c = 1; c <= origen.columnCount; c++) {
    const a = origen.getColumn(c);
    const b = hoja.getColumn(c);
    b.width = a.width;
    b.hidden = a.hidden;
    b.outlineLevel = a.outlineLevel;
    b.style = structuredClone(a.style);
  }

  const rangos = new Map();
  for (let r = 1; r <= origen.rowCount; r++) {
    for (let c = 1; c <= origen.columnCount; c++) {
      const celda = origen.getRow(r).getCell(c);
      if (!celda.isMerged || celda.master.address === celda.address) continue;
      const master = celda.master;
      const clave = master.address;
      const actual = rangos.get(clave) || { r1: master.row, c1: master.col, r2: master.row, c2: master.col };
      actual.r2 = Math.max(actual.r2, r);
      actual.c2 = Math.max(actual.c2, c);
      rangos.set(clave, actual);
    }
  }
  for (const { r1, c1, r2, c2 } of rangos.values()) hoja.mergeCells(r1, c1, r2, c2);

  for (let r = 1; r <= origen.rowCount; r++) {
    const filaOrigen = origen.getRow(r);
    const fila = hoja.getRow(r);
    fila.height = filaOrigen.height;
    fila.hidden = filaOrigen.hidden;
    fila.outlineLevel = filaOrigen.outlineLevel;
    fila.style = structuredClone(filaOrigen.style);
    for (let c = 1; c <= origen.columnCount; c++) {
      const desde = filaOrigen.getCell(c);
      if (desde.isMerged && desde.master.address !== desde.address) continue;
      const hasta = fila.getCell(c);
      hasta.style = structuredClone(desde.style);
      hasta.value = null;
    }
  }
}

await fs.mkdir(path.dirname(destino), { recursive: true });
await limpio.xlsx.writeFile(destino);
console.log(destino);
