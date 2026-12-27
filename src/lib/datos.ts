import type { Perfil, Permiso } from './permisos'
import { supabase } from './auth'

/** Perfil del usuario con sesión, que App pasa a cada página por el Outlet. */
// fichaAbierta: identificador de la ficha abierta en la página (se muestra en la barra superior)
export type FichaAbierta = { id: string; volver: () => void } | null
export type ContextoApp = { perfil: Perfil | null; permisos: Permiso[]; setFichaAbierta: (f: FichaAbierta) => void }

/** Fecha de hoy en formato AAAA-MM-DD (hora local). */
export const hoy = () => {
    const d = new Date()
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

/** AAAA-MM-DD → DD/MM/AAAA. */
export const fechaCorta = (f: string | null | undefined) => (f ? f.slice(0, 10).split('-').reverse().join('/') : '—')

/** Días naturales entre dos fechas AAAA-MM-DD, o null si falta alguna. */
export const diasEntre = (desde: string, hasta: string) => {
    if (!desde || !hasta) return null
    const n = Math.round((Date.parse(hasta) - Date.parse(desde)) / 86400000)
    return Number.isFinite(n) && n >= 0 ? n : null
}

/** Siguiente número correlativo del año: PREFIJO-AAAA-001. */
export async function siguienteNumero(tabla: string, columna: string, prefijo: string) {
    const base = `${prefijo}-${new Date().getFullYear()}-`
    if (!supabase) return base + '001'
    const { data } = await supabase.from(tabla).select(columna).ilike(columna, base + '%')
    const max = (data ?? []).reduce((m: number, fila) => {
        const n = parseInt(String((fila as unknown as Record<string, string>)[columna]).slice(base.length), 10)
        return Number.isFinite(n) && n > m ? n : m
    }, 0)
    return base + String(max + 1).padStart(3, '0')
}

/**
 * Un único mapa de estados para toda la app (mismo estado = mismo badge en todas las pantallas).
 * Verde: completado · Ámbar: pendiente · Azul: en curso · Rojo: incidencia · Gris: sin dato.
 */
const ESTADOS_BADGE: Record<string, 'ok' | 'pendiente' | 'curso' | 'mal' | 'neutro'> = {
    Aprobado: 'ok', Cerrada: 'ok', Aceptado: 'ok', Conforme: 'ok',
    Pendiente: 'pendiente', Abierta: 'pendiente', Incompleto: 'pendiente', 'Revisión necesaria': 'pendiente',
    'En curso': 'curso', 'En seguimiento': 'curso',
    Rechazado: 'mal', Bloqueado: 'mal', 'No conforme': 'mal',
}
export const claseEstado = (estado: string | null | undefined) =>
    'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ' +
    ({
        ok: 'bg-[#e8f5ec] text-[#166534]',
        pendiente: 'bg-[#fdf3e1] text-[#8a4b0f]',
        curso: 'bg-[#e8f0fc] text-[#1e4fae]',
        mal: 'bg-[#fde9e8] text-[#b4231a]',
        neutro: 'bg-[#f4f4f5] text-[#52525b]',
    })[ESTADOS_BADGE[estado ?? ''] ?? 'neutro']

/** 1234.5 → «1.234,50 €» */
export const euros = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'

/** Texto vacío → null, para guardar en la base de datos. */
export const vacioANull = (v: string | null | undefined) => (v === undefined || v === null || v.trim() === '' ? null : v.trim())

/** Traduce los errores habituales de Supabase a un mensaje para el usuario. */
export const mensajeError = (e: { code?: string; message?: string } | null | undefined) => {
    if (!e) return 'Error desconocido.'
    if (e.code === '23505') return 'Ya existe un registro con ese número.'
    if (e.code === '42501') return 'No tienes permiso para esta acción.'
    if (e.code === '23503') return 'No se puede eliminar: hay registros que dependen de este.'
    return e.message || 'No se ha podido completar la operación.'
}
