import { InjectionToken } from '@angular/core';
import type { Provider } from '@angular/core';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { SUPABASE_CONFIG } from './configuracion';
import { AUTENTICACION_DAO } from '../../dao/autenticacion.dao';
import { AutenticacionSupabaseDAO } from './autenticacion-supabase.dao';

/** Cliente compartido para Auth, Data API y Storage de Supabase. */
export const SUPABASE_CLIENT = new InjectionToken<SupabaseClient<Database>>('SUPABASE_CLIENT');

export const SUPABASE_CLIENT_PROVIDER: Provider = {
  provide: SUPABASE_CLIENT,
  useFactory: (): SupabaseClient<Database> => {
    const { url, publishableKey } = SUPABASE_CONFIG;
    if (!url || !publishableKey.startsWith('sb_publishable_')) {
      throw new Error('La configuración pública de Supabase está incompleta.');
    }

    return createClient(url, publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  },
};

export const SUPABASE_AUTH_PROVIDER: Provider = {
  provide: AUTENTICACION_DAO,
  useExisting: AutenticacionSupabaseDAO,
};
