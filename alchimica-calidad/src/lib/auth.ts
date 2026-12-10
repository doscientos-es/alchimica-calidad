import { createSupabaseBrowserAuth } from '@doscientos/auth-supabase/browser'
import { readSupabasePublicEnv } from '@doscientos/auth-supabase/env'

// Lee VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY del archivo .env
function crearAuth() {
    try {
        const config = readSupabasePublicEnv(import.meta.env, {
            url: 'VITE_SUPABASE_URL',
            key: 'VITE_SUPABASE_PUBLISHABLE_KEY',
        })
        return createSupabaseBrowserAuth(config)
    } catch (e) {
        console.error(e)
        return null
    }
}

const conexion = crearAuth()

/** Cliente de Supabase (para consultas a la base de datos). Null si falta el .env */
export const supabase = conexion?.client ?? null
/** Autenticación de @doscientos/auth (login, logout, sesión). Null si falta el .env */
export const auth = conexion?.auth ?? null
