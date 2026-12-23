/** Bucket privado de Supabase Storage con los anexos de las reclamaciones. */
export const BUCKET_RECLAMACIONES = 'reclamaciones'

export type Archivo = { nombre: string; ruta: string; bytes?: number }
/** Archivos de un anexo: los ya subidos, los nuevos pendientes de guardar y los marcados para quitar. */
export type Adjuntos = { existentes: Archivo[]; nuevos: File[]; borrar: string[] }
export const adjuntosVacios = (): Adjuntos => ({ existentes: [], nuevos: [], borrar: [] })

/** Nombre seguro para Storage: sin acentos ni símbolos raros, con marca de tiempo para no pisar otro. */
export const rutaArchivo = (carpeta: string, f: File) => {
    const limpio = f.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_')
    return `${carpeta}/${Date.now()}-${limpio}`
}
/** Quita la marca de tiempo del nombre guardado. */
export const nombreVisible = (nombre: string) => nombre.replace(/^\d{13}-/, '')
