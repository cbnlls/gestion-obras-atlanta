import type { Provider } from '@angular/core';
import { ARCHIVO_DAO } from '../../dao/archivo.dao';
import { CALENDARIO_DAO } from '../../dao/calendario.dao';
import { CARTA_DAO } from '../../dao/carta.dao';
import { OBRA_DAO } from '../../dao/obra.dao';
import { PERSONAL_DAO } from '../../dao/personal.dao';
import { SESION_DAO } from '../../dao/sesion.dao';
import { USUARIO_DAO } from '../../dao/usuario.dao';
import { VALORIZACION_DAO } from '../../dao/valorizacion.dao';
import { ArchivoSupabaseDAO } from './archivo-supabase.dao';
import { CalendarioSupabaseDAO } from './calendario-supabase.dao';
import { CartaSupabaseDAO } from './carta-supabase.dao';
import { ObraSupabaseDAO } from './obra-supabase.dao';
import { PersonalSupabaseDAO } from './personal-supabase.dao';
import { SesionMemoriaDAO } from './sesion-memoria.dao';
import { UsuarioSupabaseDAO } from './usuario-supabase.dao';
import { ValorizacionSupabaseDAO } from './valorizacion-supabase.dao';

/** DAO de producción: los datos del negocio y los adjuntos pasan por Supabase + RLS. */
export const PERSISTENCIA_SUPABASE_PROVIDERS: Provider[] = [
  { provide: OBRA_DAO, useExisting: ObraSupabaseDAO },
  { provide: USUARIO_DAO, useExisting: UsuarioSupabaseDAO },
  { provide: VALORIZACION_DAO, useExisting: ValorizacionSupabaseDAO },
  { provide: PERSONAL_DAO, useExisting: PersonalSupabaseDAO },
  { provide: SESION_DAO, useExisting: SesionMemoriaDAO },
  { provide: CARTA_DAO, useExisting: CartaSupabaseDAO },
  { provide: CALENDARIO_DAO, useExisting: CalendarioSupabaseDAO },
  { provide: ARCHIVO_DAO, useExisting: ArchivoSupabaseDAO },
];
