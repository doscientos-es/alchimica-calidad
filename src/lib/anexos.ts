import { createSupabaseFileStorage } from '@doscientos/files-supabase'
import { FileStorageError, type FileStorage } from '@doscientos/files-core'
import { supabase } from './auth'
import { POLITICA_ARCHIVOS, rutaArchivo, tipoArchivo, validarArchivo, extension } from './politicaArchivos'
export { rutaArchivo, validarArchivo, extension } from './politicaArchivos'

export const BUCKET_RECLAMACIONES = 'reclamaciones'
export const almacenReclamaciones = () => {
    if (!supabase) throw new Error('Supabase no está configurado.')
    return createSupabaseFileStorage(supabase, { bucket: BUCKET_RECLAMACIONES, validation: POLITICA_ARCHIVOS })
}
export type Archivo = { nombre: string; ruta: string; bytes?: number }
export type Adjuntos = { existentes: Archivo[]; nuevos: File[]; borrar: string[] }
export type ProgresoArchivo = {
    fase: 'pendiente' | 'preparando' | 'subiendo' | 'confirmando' | 'completado' | 'error'
    porcentaje: number | null
}
export type SeguimientoSubida = (archivo: File, progreso: ProgresoArchivo) => void
export const adjuntosVacios = (): Adjuntos => ({ existentes: [], nuevos: [], borrar: [] })
export const nombreVisible = (nombre: string) => nombre.replace(/^\d{13}-(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-)?/i, '')
export const tipoVista = (nombre: string) => {
    const ext = extension(nombre)
    if (['png','jpg','jpeg','webp','gif','bmp','avif','svg'].includes(ext)) return 'imagen'
    return ext === 'pdf' ? 'pdf' : null
}
export function errorArchivo(error: unknown): string {
    if (error instanceof FileStorageError && error.code === 'invalid_file') return 'Archivo no admitido o superior a 20 MB.'
    return 'No se ha podido completar la operación con el archivo. Comprueba tu acceso y vuelve a intentarlo.'
}
export async function enlace(a: Archivo, segundos: number, descarga = false) {
    try {
        return (await almacenReclamaciones().getDownloadUrl(a.ruta, {
            expiresIn: segundos, ...(descarga ? { download: nombreVisible(a.nombre) } : {}),
        })).url
    } catch { return '' }
}
/** Conserva lo pendiente; un éxito parcial no obliga a repetir las subidas correctas. */
export async function guardarAdjuntos(almacen: FileStorage, carpeta: string, adj: Adjuntos, seguimiento?: SeguimientoSubida) {
    const siguiente: Adjuntos = { existentes: [...adj.existentes], nuevos: [], borrar: [] }
    const fallos: string[] = []
    for (const ruta of adj.borrar) {
        try {
            await almacen.remove(ruta)
            siguiente.existentes = siguiente.existentes.filter(a => a.ruta !== ruta)
        } catch (e) { siguiente.borrar.push(ruta); fallos.push(errorArchivo(e)) }
    }
    for (const archivo of adj.nuevos) {
        seguimiento?.(archivo, { fase: 'preparando', porcentaje: null })
        try {
            const error = validarArchivo(archivo)
            if (error) {
                siguiente.nuevos.push(archivo); fallos.push(archivo.name + ': ' + error)
                seguimiento?.(archivo, { fase: 'error', porcentaje: null })
                continue
            }
            const path = rutaArchivo(carpeta, archivo)
            const body = archivo.type ? archivo : new File([archivo], archivo.name, { type: tipoArchivo(archivo) })
            await almacen.upload({ path, body, contentType: tipoArchivo(archivo), upsert: false }, seguimiento ? {
                onProgress: ({ percentage }) => seguimiento(archivo, {
                    fase: percentage === 100 ? 'confirmando' : 'subiendo', porcentaje: percentage,
                }),
            } : undefined)
            siguiente.existentes.push({ ruta: path, nombre: path.split('/').pop()!, bytes: archivo.size })
            seguimiento?.(archivo, { fase: 'completado', porcentaje: 100 })
        } catch (e) {
            siguiente.nuevos.push(archivo); fallos.push(archivo.name + ': ' + errorArchivo(e))
            seguimiento?.(archivo, { fase: 'error', porcentaje: null })
        }
    }
    return { adjuntos: siguiente, fallos }
}
