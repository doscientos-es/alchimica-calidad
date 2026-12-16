import { useRef, useState } from 'react'
import { Input } from '@doscientos/ui'
import { supabase } from '../lib/auth'
import { BUCKET_RECLAMACIONES, nombreVisible, type Adjuntos, type Archivo } from '../lib/anexos'

const tamaño = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)
const MAX = 20 * 1024 * 1024

type Props = {
    /** Título del anexo. Con onTitulo se puede editar (anexos añadidos). */
    titulo: string; onTitulo?: (v: string) => void
    numero: number
    valor: Adjuntos; onChange: (a: Adjuntos) => void
    nota: string; onNota: (v: string) => void
    /** Solo en los anexos añadidos: quitar el anexo entero. */
    onQuitar?: () => void
    errorTitulo?: string
}

/** Tarjeta de un anexo: título, nota y archivos (soltar o elegir, descargar y quitar). */
export function AnexoArchivos({ titulo, onTitulo, numero, valor, onChange, nota, onNota, onQuitar, errorTitulo }: Props) {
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
    const total = visibles.length + valor.nuevos.length
    const fila = 'flex items-center gap-2 rounded-md bg-[#fafafa] px-2.5 py-1.5 text-[13px]'
    const quitar = 'ml-auto shrink-0 cursor-pointer rounded p-1 text-[#a1a1aa] transition hover:bg-[#fde9e8] hover:text-[#e1251b] print:hidden'
    const icono = <svg className="size-4 shrink-0 text-[#71717a]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5" /></svg>
    const cruz = <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>

    return (
        <div className={'flex flex-col rounded-md border bg-white transition ' + (encima ? 'border-[#e1251b] ring-2 ring-[#fde9e8]' : 'border-[#e4e4e7]')}
            onDragOver={e => { e.preventDefault(); setEncima(true) }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setEncima(false) }}
            onDrop={e => { e.preventDefault(); setEncima(false); añadir(e.dataTransfer.files) }}>
            {/* Cabecera: número, título y nº de archivos */}
            <div className="flex items-center gap-2.5 border-b border-[#f4f4f5] px-3.5 py-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#f4f4f5] text-[11px] font-semibold text-[#52525b]">{numero}</span>
                {onTitulo
                    ? <Input aria-label={`Título del anexo ${numero}`} placeholder="Nombre del anexo" value={titulo} onChange={e => onTitulo(e.target.value)}
                        className={'h-8 min-w-0 flex-1 text-[13px] font-medium' + (errorTitulo ? ' border-[#e1251b]' : '')} />
                    : <p className="min-w-0 flex-1 truncate text-[13px] font-medium">{titulo}</p>}
                {total > 0 && <span className="shrink-0 rounded-full bg-[#f4f4f5] px-2 py-0.5 text-xs font-medium text-[#52525b]">{total} {total === 1 ? 'archivo' : 'archivos'}</span>}
                {onQuitar && (
                    <button type="button" aria-label={`Quitar anexo ${numero}`} title="Quitar anexo" onClick={onQuitar} className={quitar.replace('ml-auto ', '')}>
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></svg>
                    </button>
                )}
            </div>
            {errorTitulo && <p className="px-3.5 pt-2 text-xs text-[#e1251b]">{errorTitulo}</p>}

            <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                {total > 0 && (
                    <ul className="space-y-1.5">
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
                                <span className="shrink-0 text-xs text-[#a1a1aa]">{tamaño(f.size)} · al guardar</span>
                                <button type="button" aria-label={`Quitar ${f.name}`} className={quitar} onClick={() => onChange({ ...valor, nuevos: valor.nuevos.filter((_, j) => j !== i) })}>{cruz}</button>
                            </li>
                        ))}
                    </ul>
                )}
                <button type="button" onClick={() => input.current?.click()}
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-[#d4d4d8] px-3 py-2.5 text-[13px] text-[#71717a] transition hover:border-[#111111] hover:text-[#111111] print:hidden">
                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m21.4 11.6-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" /></svg>
                    Adjuntar archivos <span className="text-[#a1a1aa] max-sm:hidden">o arrástralos aquí</span>
                </button>
                <input ref={input} type="file" multiple className="hidden" onChange={e => { añadir(e.target.files); e.target.value = '' }} />
                {aviso && <p className="text-xs text-[#e1251b]">{aviso}</p>}
                <textarea aria-label={`Nota del anexo ${numero}`} rows={2} placeholder="Nota (opcional)" value={nota} onChange={e => onNota(e.target.value)}
                    className="mt-auto w-full resize-y rounded-md border border-[#e4e4e7] bg-[#fafafa] px-2.5 py-2 text-[13px] outline-none placeholder:text-[#a1a1aa] focus:border-[#111111] focus:bg-white" />
            </div>
        </div>
    )
}
