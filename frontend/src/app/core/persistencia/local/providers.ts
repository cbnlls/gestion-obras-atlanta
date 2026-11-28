import type { Provider } from '@angular/core';
import { ARCHIVO_DAO } from '../../dao/archivo.dao';
import { CALENDARIO_DAO } from '../../dao/calendario.dao';
import { CARTA_DAO } from '../../dao/carta.dao';
import { OBRA_DAO } from '../../dao/obra.dao';
import { PERSONAL_DAO } from '../../dao/personal.dao';
import { SESION_DAO } from '../../dao/sesion.dao';
import { USUARIO_DAO } from '../../dao/usuario.dao';
import { VALORIZACION_DAO } from '../../dao/valorizacion.dao';
import { ArchivoIndexedDbDAO } from './archivo-indexeddb.dao';
import { CalendarioAlmacenDAO } from './calendario-almacen.dao';
import { CartaAlmacenDAO } from './carta-almacen.dao';
import { ObraAlmacenDAO } from './obra-almacen.dao';
import { PersonalAlmacenDAO } from './personal-almacen.dao';
import { SesionAlmacenDAO } from './sesion-almacen.dao';
import { UsuarioAlmacenDAO } from './usuario-almacen.dao';
import { ValorizacionAlmacenDAO } from './valorizacion-almacen.dao';

/** Proveedores locales alternativos, no seleccionados en la configuración de producción. */
export const PERSISTENCIA_LOCAL_PROVIDERS: Provider[] = [
  { provide: OBRA_DAO, useExisting: ObraAlmacenDAO },
  { provide: USUARIO_DAO, useExisting: UsuarioAlmacenDAO },
  { provide: VALORIZACION_DAO, useExisting: ValorizacionAlmacenDAO },
  { provide: PERSONAL_DAO, useExisting: PersonalAlmacenDAO },
  { provide: SESION_DAO, useExisting: SesionAlmacenDAO },
  { provide: CARTA_DAO, useExisting: CartaAlmacenDAO },
  { provide: CALENDARIO_DAO, useExisting: CalendarioAlmacenDAO },
  { provide: ARCHIVO_DAO, useExisting: ArchivoIndexedDbDAO },
];

