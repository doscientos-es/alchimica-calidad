import { useRef, useState } from 'react'
import { supabase } from '../lib/auth'
import { BUCKET_RECLAMACIONES, nombreVisible, type Adjuntos, type Archivo } from '../lib/anexos'
import { Nota } from './Nota'

const tamaño = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)
const MAX = 20 * 1024 * 1024

/** Zona para adjuntar archivos a un anexo: soltar o elegir, ver, descargar y quitar. */
export function AnexoArchivos({ titulo, valor, onChange, nota, onNota }: {
    titulo: string; valor: Adjuntos; onChange: (a: Adjuntos) => void; nota: string; onNota: (v: string) => void
}) {
    const input = useRef<HTMLInputElement>(null)
    const [encima, setEncima] = useState(false)
    const [aviso, setAviso] = useState('')

    const añadir = (lista: FileList | null) => {
        if (!lista?.length) return
        const archivos = [...lista]
        const grandes = archivos.filter(f => f.size > MAX)
        setAviso(grandes.length ? `No se pueden adjuntar archivos de más de 20 MB: ${grandes.map(f => f.name).join(', ')}` : '')
        const validos = archivos.filter(f => f.size <= MAX)
        if (validos.length) onChange({ ...valor, nuevos: [...valor.nuevos, ...validos] })
    }
    const descargar = async (a: Archivo) => {
        const { data } = await supabase!.storage.from(BUCKET_RECLAMACIONES).createSignedUrl(a.ruta, 60, { download: nombreVisible(a.nombre) })
        if (data?.signedUrl) window.open(data.signedUrl, '_blank')
    }
    const visibles = valor.existentes.filter(a => !valor.borrar.includes(a.ruta))
    const fila = 'flex items-center gap-2 rounded-md border border-[#e4e4e7] bg-white px-2.5 py-1.5 text-[13px]'
    const quitar = 'ml-auto shrink-0 cursor-pointer rounded p-1 text-[#a1a1aa] transition hover:bg-[#fde9e8] hover:text-[#e1251b] print:hidden'
    const icono = <svg className="size-4 shrink-0 text-[#71717a]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5" /></svg>
    const cruz = <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>

    return (
        <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
                <p className="text-[12.5px] font-medium">{titulo}</p>
                <Nota titulo={titulo.split(' · ')[0]} valor={nota} onChange={onNota} />
            </div>
            {nota.trim() && <p className="mb-2 -mt-1 text-xs whitespace-pre-line text-[#71717a]">{nota}</p>}
            {(visibles.length > 0 || valor.nuevos.length > 0) && (
                <ul className="mb-2 space-y-1.5">
                    {visibles.map(a => (
                        <li key={a.ruta} className={fila}>
                            {icono}
                            <button type="button" onClick={() => descargar(a)} className="min-w-0 cursor-pointer truncate text-left hover:text-[#e1251b] hover:underline" title="Descargar">{nombreVisible(a.nombre)}</button>
                            <button type="button" aria-label={`Quitar ${nombreVisible(a.nombre)}`} className={quitar} onClick={() => onChange({ ...valor, borrar: [...valor.borrar, a.ruta] })}>{cruz}</button>
                        </li>
                    ))}
                    {valor.nuevos.map((f, i) => (
                        <li key={i + f.name} className={fila}>
                            {icono}
                            <span className="min-w-0 truncate">{f.name}</span>
                            <span className="shrink-0 text-xs text-[#a1a1aa]">{tamaño(f.size)} · se sube al guardar</span>
                            <button type="button" aria-label={`Quitar ${f.name}`} className={quitar} onClick={() => onChange({ ...valor, nuevos: valor.nuevos.filter((_, j) => j !== i) })}>{cruz}</button>
                        </li>
                    ))}
                </ul>
            )}
            <button type="button" onClick={() => input.current?.click()}
                onDragOver={e => { e.preventDefault(); setEncima(true) }} onDragLeave={() => setEncima(false)}
                onDrop={e => { e.preventDefault(); setEncima(false); añadir(e.dataTransfer.files) }}
                className={'flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed px-3 py-3 text-[13px] text-[#71717a] transition print:hidden '
                    + (encima ? 'border-[#e1251b] bg-[#fde9e8] text-[#e1251b]' : 'border-[#d4d4d8] bg-[#fafafa] hover:border-[#111111] hover:text-[#111111]')}>
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m21.4 11.6-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" /></svg>
                Adjuntar archivos <span className="text-[#a1a1aa]">o arrástralos aquí</span>
            </button>
            <input ref={input} type="file" multiple className="hidden" onChange={e => { añadir(e.target.files); e.target.value = '' }} />
            {aviso && <p className="mt-1.5 text-xs text-[#e1251b]">{aviso}</p>}
        </div>
    )
}
