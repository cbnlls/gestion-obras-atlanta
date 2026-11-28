import { InjectionToken } from '@angular/core';
import { Identificador } from '../modelos/tipos';

export interface RegistroArchivo {
  id: Identificador;
  nombre: string;
  mime: string;
  tamano: number;
  buffer: ArrayBuffer;
}

export interface ArchivoDAO {
  disponible(): boolean;
  guardar(archivo: Omit<RegistroArchivo, 'id'>, contexto?: { obraId: Identificador; cartaId: Identificador; subidoPor: string }): Promise<Identificador>;
  obtener(id: Identificador): Promise<RegistroArchivo | undefined>;
}

export const ARCHIVO_DAO = new InjectionToken<ArchivoDAO>('ARCHIVO_DAO');

