import { useRef, useState } from 'react'
import { validarArchivo, type Adjuntos, type ProgresoArchivo } from '../lib/anexos'
import { VistaArchivo } from './VistaArchivo'



type Props = {
    soloLectura?: boolean
    progresos?: ReadonlyMap<File, ProgresoArchivo>
    titulo: string
    numero: number
    valor: Adjuntos; onChange: (a: Adjuntos) => void
    nota: string; onNota: (v: string) => void
}

/** Tarjeta de un anexo: título, nota y archivos (soltar o elegir, ver y quitar). */
export function AnexoArchivos({ titulo, numero, valor, onChange, nota, onNota, soloLectura = false, progresos }: Props) {
    const input = useRef<HTMLInputElement>(null)
    const [encima, setEncima] = useState(false)
    const [aviso, setAviso] = useState('')

    const añadir = (lista: FileList | null) => {
        if (soloLectura || !lista?.length) return
        const archivos = [...lista]
        const rechazados = archivos.flatMap(f => { const error = validarArchivo(f); return error ? [f.name + ': ' + error] : [] })
        setAviso(rechazados.join(' '))
        const validos = archivos.filter(f => !validarArchivo(f))
        if (validos.length) onChange({ ...valor, nuevos: [...valor.nuevos, ...validos] })
    }
    const visibles = valor.existentes.filter(a => !valor.borrar.includes(a.ruta))
    const total = visibles.length + valor.nuevos.length

    return (
        <div className={'flex min-w-0 flex-col rounded-lg border bg-white transition ' + (encima ? 'border-[#e1251b] ring-2 ring-[#fde9e8]' : 'border-[#e4e4e7]')}
            onDragOver={e => { e.preventDefault(); setEncima(true) }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setEncima(false) }}
            onDrop={e => { e.preventDefault(); setEncima(false); añadir(e.dataTransfer.files) }}>
            {/* Cabecera: número, título y nº de archivos */}
            <div className="flex items-center gap-2.5 border-b border-[#f4f4f5] px-3.5 py-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#f4f4f5] text-[11px] font-semibold text-[#52525b]">{numero}</span>
                <p className="min-w-0 flex-1 truncate text-[13px] font-medium">{titulo}</p>
                {total > 0 && <span className="shrink-0 rounded-full bg-[#f4f4f5] px-2 py-0.5 text-xs font-medium text-[#52525b]">{total} {total === 1 ? 'archivo' : 'archivos'}</span>}
            </div>

            <div className="flex flex-1 flex-col gap-3 p-3.5">
                {/* Archivos en cuadrícula; el botón de adjuntar es una casilla más, o toda la fila si aún no hay ninguno */}
                <ul className={total ? 'grid grid-cols-[repeat(auto-fill,minmax(min(10.5rem,100%),1fr))] gap-3 max-sm:grid-cols-2' : 'flex flex-1'}>
                    {visibles.map(a => (
                        <VistaArchivo key={a.ruta} archivo={a} soloLectura={soloLectura} onQuitar={() => onChange({ ...valor, borrar: [...valor.borrar, a.ruta] })} />
                    ))}
                    {valor.nuevos.map((f, i) => (
                        <VistaArchivo key={i + f.name} archivo={f} soloLectura={soloLectura} progreso={progresos?.get(f)} onQuitar={() => onChange({ ...valor, nuevos: valor.nuevos.filter((_, j) => j !== i) })} />
                    ))}
                    {!soloLectura && <li className={'print:hidden ' + (total ? '' : 'flex flex-1')}>
                        <button type="button" onClick={() => input.current?.click()}
                            className={'flex size-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#d4d4d8] px-3 text-center text-[13px] font-medium text-[#52525b] transition hover:border-[#111111] hover:bg-[#fafafa] hover:text-[#111111] ' + (total ? 'min-h-28 py-3' : 'py-6')}>
                            <svg className="mb-0.5 size-5 text-[#a1a1aa]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>
                            {total ? 'Añadir otro' : 'Adjuntar archivos'}
                            <span className="text-xs font-normal text-[#a1a1aa] max-sm:hidden">o arrástralo aquí</span>
                        </button>
                    </li>}
                </ul>
                <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.gif" multiple className="hidden" onChange={e => { añadir(e.target.files); e.target.value = '' }} />
                {aviso && <p className="text-xs text-[#e1251b]">{aviso}</p>}
                <textarea readOnly={soloLectura} aria-label={`Nota del anexo ${numero}`} rows={2} placeholder="Nota (opcional)" value={nota} onChange={e => onNota(e.target.value)}
                    className="mt-auto w-full resize-y rounded-lg border border-[#e4e4e7] bg-[#fafafa] px-2.5 py-2 text-[13px] outline-none placeholder:text-[#a1a1aa] focus:border-[#111111] focus:bg-white" />
            </div>
        </div>
    )
}
