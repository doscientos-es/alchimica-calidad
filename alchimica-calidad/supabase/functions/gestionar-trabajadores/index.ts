// Edge Function: alta y baja de trabajadores (solo administradores).
// Usa la clave service_role, que vive en el servidor de Supabase y nunca llega al navegador.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { createSupabaseAdminAuth, createSupabaseServerAuth } from 'npm:@doscientos/auth-supabase@0.2.0/server'

const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const responder = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const ROLES = ['admin', 'usuario']

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
    if (req.method !== 'POST') return responder(405, { error: 'Método no permitido.' })

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
        auth: { persistSession: false, autoRefreshToken: false },
    })

    // 1. ¿Quién llama? Se verifica el token con Supabase Auth
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? ''
    let yo
    try {
        yo = await createSupabaseServerAuth(admin).requireUser(token)
    } catch {
        return responder(401, { error: 'Sesión no válida. Vuelve a iniciar sesión.' })
    }

    // 2. ¿Es administrador activo?
    const { data: perfil } = await admin.from('profiles').select('rol, activo').eq('id', yo.id).maybeSingle()
    if (!perfil || !perfil.activo || perfil.rol !== 'admin') {
        return responder(403, { error: 'Solo un administrador puede gestionar trabajadores.' })
    }

    let body: Record<string, unknown>
    try {
        body = await req.json()
    } catch {
        return responder(400, { error: 'Petición no válida.' })
    }

    // ---------- Crear trabajador ----------
    if (body.accion === 'crear') {
        const email = String(body.email ?? '').trim().toLowerCase()
        const password = String(body.password ?? '')
        const nombre = String(body.nombre ?? '').trim()
        const rol = String(body.rol ?? 'usuario')
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return responder(400, { error: 'El email no es válido.' })
        if (password.length < 8) return responder(400, { error: 'La contraseña debe tener al menos 8 caracteres.' })
        if (!ROLES.includes(rol)) return responder(400, { error: 'Rol no válido.' })

        const { data, error } = await admin.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: nombre ? { full_name: nombre } : {},
        })
        if (error || !data.user) {
            const yaExiste = /already|registered|exists/i.test(error?.message ?? '')
            return responder(400, { error: yaExiste ? 'Ya existe un usuario con ese email.' : 'No se ha podido crear el usuario.' })
        }

        // El trigger crea el perfil; aquí se fija el nombre y el rol elegidos
        const { error: errPerfil } = await admin.from('profiles')
            .upsert({ id: data.user.id, email, nombre: nombre || null, rol, activo: true })
        if (errPerfil) return responder(500, { error: 'Usuario creado, pero no se ha podido guardar su rol.' })

        return responder(200, { ok: true, id: data.user.id })
    }

    // ---------- Eliminar trabajador ----------
    if (body.accion === 'eliminar') {
        const userId = String(body.userId ?? '')
        if (!userId) return responder(400, { error: 'Falta el usuario.' })
        if (userId === yo.id) return responder(400, { error: 'No puedes eliminar tu propia cuenta.' })

        try {
            // El perfil se borra solo (on delete cascade)
            await createSupabaseAdminAuth(admin).deleteUser(userId, { confirm: true })
        } catch {
            return responder(400, { error: 'No se ha podido eliminar el usuario.' })
        }
        return responder(200, { ok: true })
    }

    return responder(400, { error: 'Acción desconocida.' })
})
