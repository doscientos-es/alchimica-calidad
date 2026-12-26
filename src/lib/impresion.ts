import { enlace, nombreVisible, tipoVista, type Adjuntos, type Archivo } from './anexos'

/** Una hoja de la impresión: una foto o una página de un PDF. */
export type Hoja = { clave: string; titulo: string; nombre: string; pagina: string; src: string }

const MAX_PAGINAS = 50

const cargar = (src: string) => {
    const img = new Image()
    img.src = src
    return img.decode()
}

/** Convierte cada página de un PDF en una imagen (el navegador no imprime los PDF incrustados). */
async function paginasPdf(datos: ArrayBuffer) {
    // Solo se carga al imprimir: es una librería grande
    const [pdfjs, worker] = await Promise.all([
        import('pdfjs-dist/legacy/build/pdf.mjs'),
        import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    ])
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    const tarea = pdfjs.getDocument({ data: datos, isEvalSupported: false })
    const urls: string[] = []
    try {
        const pdf = await tarea.promise
        for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGINAS); n++) {
            const pagina = await pdf.getPage(n)
            const base = pagina.getViewport({ scale: 1 })
            const viewport = pagina.getViewport({ scale: 1600 / Math.max(base.width, base.height) })
            const canvas = document.createElement('canvas')
            canvas.width = Math.ceil(viewport.width)
            canvas.height = Math.ceil(viewport.height)
            await pagina.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise
            const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.9))
            if (!blob) throw new Error('No se ha podido convertir la página')
            urls.push(URL.createObjectURL(blob))
        }
        return { urls, total: pdf.numPages }
    } catch (e) {
        urls.forEach(u => URL.revokeObjectURL(u))
        throw e
    } finally {
        await tarea.destroy()
    }
}

/** Prepara las hojas de los archivos adjuntos. `fuera` son los que no se han podido incluir. */
export async function prepararHojas(anexos: { titulo: string; adjuntos: Adjuntos }[]) {
    const hojas: Hoja[] = []
    const fuera: string[] = []
    for (const { titulo, adjuntos } of anexos) {
        const archivos: (Archivo | File)[] = [...adjuntos.existentes.filter(a => !adjuntos.borrar.includes(a.ruta)), ...adjuntos.nuevos]
        for (const a of archivos) {
            const nuevo = a instanceof File
            const nombre = nuevo ? a.name : nombreVisible(a.nombre)
            const tipo = tipoVista(nombre)
            const clave = `${titulo}/${hojas.length}/`
            if (!tipo) { fuera.push(nombre); continue }
            try {
                let blob: Blob = a as File
                if (!nuevo) {
                    const respuesta = await fetch(await enlace(a, 300))
                    if (!respuesta.ok) throw new Error('No se ha podido descargar')
                    blob = await respuesta.blob()
                }
                if (tipo === 'imagen') {
                    const src = URL.createObjectURL(blob)
                    try { await cargar(src) } catch (e) { URL.revokeObjectURL(src); throw e }
                    hojas.push({ clave, titulo, nombre, pagina: '', src })
                } else {
                    const { urls, total } = await paginasPdf(await blob.arrayBuffer())
                    urls.forEach((src, i) => hojas.push({ clave: clave + i, titulo, nombre, pagina: total > 1 ? `Página ${i + 1} de ${total}` : '', src }))
                    if (total > urls.length) fuera.push(`${nombre} (desde la página ${urls.length + 1})`)
                }
            } catch (e) {
                console.error('No se ha podido preparar para imprimir:', nombre, e)
                fuera.push(nombre)
            }
        }
    }
    return { hojas, fuera }
}

export const soltarHojas = (hojas: Hoja[]) => hojas.forEach(h => URL.revokeObjectURL(h.src))
