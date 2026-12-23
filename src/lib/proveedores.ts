import { supabase } from './auth'
import { mensajeError } from './datos'

/** Fila de la vista proveedores_resumen: la media solo cuenta los envíos con puntuación. */
export type Proveedor = {
    id: string; nombre: string
    referencia: string | null; contacto: string | null; telefono: string | null; email: string | null; direccion: string | null
    recepciones: number; valoradas: number; media: number | null; rechazadas: number; ultima: string | null
}
export type Envio = { id: string; numero_entrada: string; fecha_recepcion: string | null; materia_prima: string | null; puntuacion_total: number | null; dictamen: string | null }

// Supabase no devuelve más filas de una vez
const TOPE = 1000

/** Todos los proveedores, de TOPE en TOPE (Supabase no devuelve más de una vez). */
export async function leerProveedores(): Promise<{ proveedores: Proveedor[]; error: string }> {
    const proveedores: Proveedor[] = []
    for (;;) {
        const { data, error } = await supabase!.from('proveedores_resumen').select('*').order('nombre').order('id').range(proveedores.length, proveedores.length + TOPE - 1)
        if (error) return { proveedores, error: mensajeError(error) }
        proveedores.push(...(data as Proveedor[]))
        if (data.length < TOPE) return { proveedores: proveedores.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), error: '' }
    }
}

/** Historial completo de envíos de un proveedor, del más reciente al más antiguo. */
export async function leerEnvios(proveedorId: string): Promise<{ envios: Envio[]; error: string }> {
    const envios: Envio[] = []
    for (;;) {
        const { data, error } = await supabase!.from('evaluaciones_proveedor')
            .select('id, numero_entrada, fecha_recepcion, materia_prima, puntuacion_total, dictamen').eq('proveedor_id', proveedorId)
            .order('fecha_recepcion', { ascending: false, nullsFirst: false }).order('id').range(envios.length, envios.length + TOPE - 1)
        if (error) return { envios, error: mensajeError(error) }
        envios.push(...(data as Envio[]))
        if (data.length < TOPE) return { envios, error: '' }
    }
}
