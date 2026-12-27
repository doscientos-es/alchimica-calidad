import { useEffect, useRef, useState } from 'react'
import { almacenReclamaciones, enlace, extension, nombreVisible, tipoVista, type Archivo, type ProgresoArchivo } from '../lib/anexos'

const tamaño = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)

type Props = {
    /** Archivo ya subido, o uno recién elegido que aún no se ha guardado */
    archivo: Archivo | File
    onQuitar: () => void
    soloLectura?: boolean
    progreso?: ProgresoArchivo
}

/** Miniatura de un archivo: vista previa de imágenes y PDF, que se abre en grande al pulsarla. */
export function VistaArchivo({ archivo, onQuitar, soloLectura = false, progreso }: Props) {
    const nuevo = archivo instanceof File
    const nombre = nuevo ? archivo.name : nombreVisible(archivo.nombre)
    const bytes = nuevo ? archivo.size : archivo.bytes
    const detalle = [extension(nombre).toUpperCase(), bytes ? tamaño(bytes) : ''].filter(Boolean).join(' · ')
    const ruta = nuevo ? '' : archivo.ruta
    const [url, setUrl] = useState('')
    const [urlRota, setUrlRota] = useState('')
    // Dirección del archivo abierto en grande ('' = cerrado)
    const [abierto, setAbierto] = useState('')
    const dialogo = useRef<HTMLDialogElement>(null)
    // Si el navegador no sabe mostrar la imagen, se trata como un archivo sin vista previa
    const tipo = url && url === urlRota ? null : tipoVista(nombre)

    useEffect(() => {
        if (!tipoVista(nombre)) return
        let vivo = true
        let local = ''
        const preparar = async () => {
            try {
                if (tipoVista(nombre) === 'pdf') {
                    const datos = archivo instanceof File ? archivo : (await almacenReclamaciones().download(archivo.ruta)).body
                    const contenido = datos instanceof Uint8Array ? new Uint8Array(datos).buffer : datos
                    const blob = new Blob([contenido], { type: 'application/pdf' })
                    const u = URL.createObjectURL(blob)
                    if (!vivo) { URL.revokeObjectURL(u); return }
                    local = u; setUrl(u)
                } else if (archivo instanceof File) {
                    local = URL.createObjectURL(archivo); if (vivo) setUrl(local)
                } else {
                    const u = await enlace(archivo, 3600)
                    if (vivo) setUrl(u)
                }
            } catch { if (vivo) setUrl('') }
        }
        void preparar()
        return () => { vivo = false; if (local) URL.revokeObjectURL(local) }
    }, [nuevo ? archivo : ruta]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => { if (abierto) dialogo.current?.showModal() }, [abierto])

    const descargar = async () => {
        if (archivo instanceof File) {
            // Aún sin guardar: se descarga la copia que está en el navegador
            const a = document.createElement('a')
            a.href = url
            a.download = nombre
            a.click()
            return
        }
        const u = await enlace(archivo, 60, true)
        if (u) window.open(u, '_blank')
    }
    const abrir = async () => {
        if (!tipo) { descargar(); return }
        // Los ya subidos piden un enlace nuevo, por si el de la miniatura ha caducado
        const u = archivo instanceof File || tipo === 'pdf' ? url : await enlace(archivo, 3600)
        if (u) setAbierto(u)
    }
    const pulsable = !!tipo || !nuevo
    const boton = 'inline-flex cursor-pointer items-center rounded-md border border-[#e4e4e7] bg-white px-3 py-1.5 text-[13px] font-medium transition hover:bg-[#fafafa]'

    return (
        <li className="group/archivo relative overflow-hidden rounded-lg border border-[#e4e4e7] bg-white transition hover:border-[#d4d4d8] hover:shadow-md">
            <button type="button" onClick={abrir} disabled={!pulsable} title={tipo ? 'Ver en grande' : nuevo ? undefined : 'Descargar'}
                className="block w-full cursor-pointer text-left disabled:cursor-default">
                <span className="relative flex aspect-video items-center justify-center overflow-hidden bg-[#f4f4f5] print:hidden">
                    {tipo === 'imagen' && url ? (
                        <img src={url} alt="" loading="lazy" onError={() => setUrlRota(url)} className="size-full object-cover transition duration-300 group-hover/archivo:scale-105" />
                    ) : tipo === 'pdf' && url ? (
                        // Primera página del PDF a mitad de tamaño (la barra de desplazamiento queda fuera);
                        // sin eventos, para que el clic abra la vista grande
                        <iframe src={url + '#toolbar=0&navpanes=0&scrollbar=0&view=FitH'} title="" tabIndex={-1} aria-hidden="true" loading="lazy" className="pointer-events-none absolute -top-1 -left-1 h-[36rem] w-[calc(200%+2.5rem)] max-w-none origin-top-left scale-50 border-0" />
                    ) : (
                        <span className="flex flex-col items-center gap-1.5 text-[#71717a]">
                            <svg className="size-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5" /></svg>
                                                    </span>
                    )}
                </span>
                <span className="block border-t border-[#f4f4f5] px-3 py-2">
                    <span className="block truncate text-[13px] font-medium" title={nombre}>{nombre}</span>
                    <span className="mt-0.5 block truncate text-xs text-[#71717a]">{detalle}{nuevo && <span className="text-[#a16207]"> · Sin guardar</span>}</span>
                </span>
            </button>
            {progreso && <div className="space-y-1.5 border-t border-[#e4e4e7] px-3 py-2 print:hidden">
                <p role="status" className={'text-xs font-medium ' + (progreso.fase === 'error' ? 'text-[#b4231a]' : 'text-[#52525b]')}>
                    {progreso.fase === 'pendiente' ? 'Esperando turno…'
                        : progreso.fase === 'preparando' ? 'Preparando subida…'
                        : progreso.fase === 'subiendo' ? (progreso.porcentaje === null ? 'Subiendo…' : `Subiendo ${progreso.porcentaje} %`)
                        : progreso.fase === 'confirmando' ? 'Transferencia completa · Confirmando…'
                        : progreso.fase === 'completado' ? 'Subido y confirmado' : 'Error de subida · Pendiente de reintento'}
                </p>
                {progreso.fase !== 'error' && <progress aria-label={`Subida de ${nombre}`} max={100}
                    value={progreso.porcentaje ?? undefined} className="block h-2 w-full accent-[#111111]" />}
            </div>}
            {!soloLectura && <button type="button" aria-label={`Quitar ${nombre}`} title="Quitar" onClick={onQuitar}
                className="absolute top-2 right-2 cursor-pointer rounded-full bg-white/95 p-1.5 text-[#52525b] shadow-sm ring-1 ring-black/10 transition group-focus-within/archivo:opacity-100 group-hover/archivo:opacity-100 hover:bg-[#e1251b] hover:text-white pointer-fine:opacity-0 print:hidden">
                <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>}

            {abierto && (
                <dialog ref={dialogo} aria-label={nombre} onClose={() => setAbierto('')} onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close() }}
                    className="m-auto w-[min(64rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-lg bg-white p-0 shadow-xl backdrop:bg-black/60 print:hidden">
                    <div className="flex items-center gap-2 border-b border-[#e4e4e7] px-4 py-2.5">
                        <p className="min-w-0 flex-1 truncate text-[13px] font-semibold">{nombre}</p>
                        <button type="button" className={boton + ' gap-1.5'} onClick={descargar}>
                            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>
                            Descargar
                        </button>
                        <button type="button" className={boton} onClick={() => dialogo.current?.close()}>Cerrar</button>
                    </div>
                    {tipo === 'pdf'
                        ? <iframe src={abierto} title={nombre} className="block h-[80vh] w-full border-0" />
                        : <div className="flex h-[80vh] items-center justify-center bg-[#f4f4f5] p-3"><img src={abierto} alt={nombre} className="max-h-full max-w-full object-contain" /></div>}
                </dialog>
            )}
        </li>
    )
}
