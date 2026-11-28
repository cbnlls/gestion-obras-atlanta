import { Injectable, inject } from '@angular/core';
import { Almacen } from './almacen';
import { ArchivoDAO, RegistroArchivo } from '../../dao/archivo.dao';

/** Adaptador local conservado para desarrollo y pruebas; producción usa Supabase Storage. */
@Injectable({ providedIn: 'root' })
export class ArchivoIndexedDbDAO implements ArchivoDAO {
  private readonly almacen = inject(Almacen);
  private readonly DB = 'gestionObras.ng.archivos';
  private readonly STORE = 'archivos';

  disponible(): boolean {
    try {
      return typeof indexedDB !== 'undefined' && !!indexedDB;
    } catch {
      return false;
    }
  }

  private abrir(): Promise<IDBDatabase> {
    return new Promise((res, rej) => {
      let q: IDBOpenDBRequest;
      try {
        q = indexedDB.open(this.DB, 1);
      } catch {
        rej(new Error('No se pudo abrir el almacén de archivos del navegador.'));
        return;
      }
      q.onupgradeneeded = () => {
        if (!q.result.objectStoreNames.contains(this.STORE)) q.result.createObjectStore(this.STORE, { keyPath: 'id' });
      };
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(new Error('No se pudo abrir el almacén de archivos del navegador.'));
    });
  }

  private tx<T>(modo: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
    return this.abrir().then(
      (db) =>
        new Promise<T | undefined>((res, rej) => {
          const t = db.transaction(this.STORE, modo);
          let out: T | undefined;
          const rq = fn(t.objectStore(this.STORE));
          rq.onsuccess = () => (out = rq.result as T);
          t.oncomplete = () => {
            db.close();
            res(out);
          };
          t.onabort = t.onerror = () => {
            const e = t.error;
            db.close();
            rej(e && e.name === 'QuotaExceededError' ? new Error('QUOTA') : e || new Error('Error al escribir en el navegador.'));
          };
        }),
    );
  }

  async guardar(archivo: Omit<RegistroArchivo, 'id'>): Promise<number> {
    const id = this.almacen.nuevoId();
    await this.tx('readwrite', (store) => store.put({ ...archivo, id }));
    return id;
  }

  obtener(id: number): Promise<RegistroArchivo | undefined> {
    return this.tx<RegistroArchivo>('readonly', (store) => store.get(id));
  }
}


