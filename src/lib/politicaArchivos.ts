import { assertSafeFilePath, validateFile } from '@doscientos/files-core'

export const TIPOS_ARCHIVO: Record<string, string> = {
    pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    png: 'image/png', webp: 'image/webp', gif: 'image/gif',
}
export const POLITICA_ARCHIVOS = {
    maxSize: 20 * 1024 * 1024, allowedTypes: Object.values(TIPOS_ARCHIVO),
    allowedExtensions: Object.keys(TIPOS_ARCHIVO).map(e => '.' + e),
    requireSize: true, requireType: true, allowEmpty: false,
}
export const extension = (nombre: string) => nombre.includes('.') ? nombre.split('.').pop()!.toLowerCase() : ''
export const tipoArchivo = (f: File) => f.type || TIPOS_ARCHIVO[extension(f.name)] || ''
export function validarArchivo(f: File): string | null {
    const resultado = validateFile({ name: f.name, type: tipoArchivo(f), size: f.size, body: f }, POLITICA_ARCHIVOS)
    if (!resultado.valid) {
        if (resultado.issues.some(i => i.code === 'file_too_large')) return 'El archivo supera el límite de 20 MB.'
        if (resultado.issues.some(i => i.code === 'file_empty')) return 'El archivo está vacío.'
        return 'Adjunta un PDF o una imagen JPG, PNG, WebP o GIF.'
    }
    if (TIPOS_ARCHIVO[extension(f.name)] !== tipoArchivo(f)) return 'El tipo del archivo no coincide con su extensión.'
    return null
}
const rutas = new WeakMap<File, Map<string, string>>()
export function rutaArchivo(carpeta: string, f: File): string {
    let porCarpeta = rutas.get(f)
    if (!porCarpeta) { porCarpeta = new Map(); rutas.set(f, porCarpeta) }
    const existente = porCarpeta.get(carpeta)
    if (existente) return existente
    const limpio = f.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_')
    const ruta = carpeta + '/' + Date.now() + '-' + crypto.randomUUID() + '-' + limpio
    assertSafeFilePath(ruta)
    porCarpeta.set(carpeta, ruta)
    return ruta
}

