import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/auth'
import { BUCKET_RECLAMACIONES, nombreVisible, type Archivo } from '../lib/anexos'

const extension = (nombre: string) => (nombre.includes('.') ? nombre.split('.').pop()!.toLowerCase() : '')
const tipoVista = (nombre: string) => {
    const ext = extension(nombre)
    if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'svg'].includes(ext)) return 'imagen'
    return ext === 'pdf' ? 'pdf' : null
}

/** Enlace temporal a un archivo ya subido (el bucket es privado). */
async function enlace(a: Archivo, segundos: number, descarga = false) {
    const { data } = await supabase!.storage.from(BUCKET_RECLAMACIONES)
        .createSignedUrl(a.ruta, segundos, descarga ? { download: nombreVisible(a.nombre) } : undefined)
    return data?.signedUrl ?? ''
}

type Props = {
    /** Archivo ya subido, o uno recién elegido que aún no se ha guardado */
    archivo: Archivo | File
    detalle?: string
    onQuitar: () => void
}

/** Miniatura de un archivo: vista previa de imágenes y PDF, que se abre en grande al pulsarla. */
export function VistaArchivo({ archivo, detalle, onQuitar }: Props) {
    const nuevo = archivo instanceof File
    const nombre = nuevo ? archivo.name : nombreVisible(archivo.nombre)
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
        if (archivo instanceof File) {
            const local = URL.createObjectURL(archivo)
            Promise.resolve().then(() => vivo && setUrl(local))
            return () => { vivo = false; URL.revokeObjectURL(local) }
        }
        enlace(archivo, 3600).then(u => vivo && setUrl(u))
        return () => { vivo = false }
    }, [nuevo ? archivo : ruta]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => { if (abierto) dialogo.current?.showModal() }, [abierto])

    const descargar = async () => {
        if (archivo instanceof File) return
        const u = await enlace(archivo, 60, true)
        if (u) window.open(u, '_blank')
    }
    const abrir = async () => {
        if (!tipo) { descargar(); return }
        // Los ya subidos piden un enlace nuevo, por si el de la miniatura ha caducado
        const u = archivo instanceof File ? url : await enlace(archivo, 3600)
        if (u) setAbierto(u)
    }
    const pulsable = !!tipo || !nuevo
    const boton = 'inline-flex cursor-pointer items-center rounded-md border border-[#e4e4e7] bg-white px-3 py-1.5 text-[13px] font-medium transition hover:bg-[#fafafa]'

    return (
        <li className="relative overflow-hidden rounded-md border border-[#e4e4e7] bg-white">
            <button type="button" onClick={abrir} disabled={!pulsable} title={tipo ? 'Ver en grande' : nuevo ? undefined : 'Descargar'}
                className="group block w-full cursor-pointer text-left disabled:cursor-default">
                <span className="relative flex h-32 items-center justify-center overflow-hidden bg-[#f4f4f5] print:hidden">
                    {tipo === 'imagen' && url ? (
                        <img src={url} alt="" loading="lazy" onError={() => setUrlRota(url)} className="size-full object-cover transition group-hover:scale-105" />
                    ) : tipo === 'pdf' && url ? (
                        // Primera página del PDF a mitad de tamaño (la barra de desplazamiento queda fuera);
                        // sin eventos, para que el clic abra la vista grande
                        <iframe src={url + '#toolbar=0&navpanes=0&scrollbar=0&view=FitH'} title="" tabIndex={-1} aria-hidden="true" loading="lazy" className="pointer-events-none absolute top-0 left-0 h-[36rem] w-[calc(200%+2.5rem)] max-w-none origin-top-left scale-50 border-0" />
                    ) : (
                        <span className="flex flex-col items-center gap-1.5 text-[#71717a]">
                            <svg className="size-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5" /></svg>
                            <span className="text-[11px] font-semibold uppercase">{extension(nombre) || 'archivo'}</span>
                        </span>
                    )}
                </span>
                <span className="block border-t border-[#f4f4f5] px-2.5 py-1.5">
                    <span className="block truncate text-[13px] group-enabled:group-hover:text-[#e1251b]" title={nombre}>{nombre}</span>
                    {detalle && <span className="block truncate text-xs text-[#71717a]">{detalle}</span>}
                </span>
            </button>
            <button type="button" aria-label={`Quitar ${nombre}`} title="Quitar" onClick={onQuitar}
                className="absolute top-1.5 right-1.5 cursor-pointer rounded-md border border-[#e4e4e7] bg-white p-1.5 text-[#52525b] shadow-sm transition hover:bg-[#fde9e8] hover:text-[#e1251b] print:hidden">
                <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>

            {abierto && (
                <dialog ref={dialogo} aria-label={nombre} onClose={() => setAbierto('')} onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close() }}
                    className="m-auto w-[min(64rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-lg bg-white p-0 shadow-xl backdrop:bg-black/60 print:hidden">
                    <div className="flex items-center gap-2 border-b border-[#e4e4e7] px-4 py-2.5">
                        <p className="min-w-0 flex-1 truncate text-[13px] font-semibold">{nombre}</p>
                        {!nuevo && <button type="button" className={boton} onClick={descargar}>Descargar</button>}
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
