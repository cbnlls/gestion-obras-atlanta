import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { UsuarioModelo } from './core/modelos/usuario-modelo';
import { PERSISTENCIA_SUPABASE_PROVIDERS } from './core/persistencia/supabase/providers';
import { SUPABASE_AUTH_PROVIDER, SUPABASE_CLIENT_PROVIDER } from './core/persistencia/supabase/supabase-client';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'top' })),
    SUPABASE_CLIENT_PROVIDER,
    ...PERSISTENCIA_SUPABASE_PROVIDERS,
    SUPABASE_AUTH_PROVIDER,
    provideAppInitializer(() => inject(UsuarioModelo).restaurarSesion()),
  ],
};


