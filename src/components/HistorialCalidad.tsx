import { useEffect, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router-dom'
import { AutocompleteCombobox, Button, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, SelectField } from '@doscientos/ui'
import { supabase } from '../lib/auth'
import { fechaCorta, hoy, mensajeError } from '../lib/datos'

type Cambio = { campo: string; antes: unknown; despues: unknown }
type Entrada = {
    id: number; created_at: string; tipo: 'Lote' | 'No conformidad'; registro_id: string
    referencia: string | null; accion: 'Creado' | 'Modificado' | 'Eliminado'; cambios: Cambio[]; usuario: string | null
}
type Opcion = { id: string; label: string; detalle?: string }

const ETIQUETAS: Record<string, string> = {
    // Lotes
    producto_id: 'Producto', numero: 'Número', fecha_fabricacion: 'Fecha de fabricación', fabricante: 'Fabricante', tecnico: 'Técnico',
    decision: 'Decisión', responsable: 'Responsable', fecha_revision: 'Fecha de revisión', observaciones: 'Observaciones',
    // No conformidades
    fecha_apertura: 'Fecha de apertura', area: 'Área', reclamacion_id: 'Reclamación', origen: 'Origen', descripcion: 'Descripción',
    causa_raiz: 'Causa raíz', fecha_verificacion: 'Fecha de verificación', eficaz: 'Eficaz', evidencias: 'Evidencias',
    area_fecha: 'Conformidad del área', calidad_fecha: 'Conformidad de Calidad', lote_id: 'Lote',
}
const etiqueta = (campo: string) =>
    campo.startsWith('ensayo:') ? 'Ensayo ' + campo.slice(7)
        : campo.startsWith('accion:') ? 'Acción correctora ' + campo.slice(7)
            : ETIQUETAS[campo] ?? campo

const valor = (v: unknown) => {
    if (v === null || v === undefined || v === '') return '—'
    if (typeof v === 'boolean') return v ? 'Sí' : 'No'
    const s = String(v)
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? fechaCorta(s) : s
}
const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
const NOMBRE_ACCION = { Creado: 'Creado', Modificado: 'Modificado', Eliminado: 'Eliminado' } as const
const enlace = (e: Entrada) => e.tipo === 'Lote' ? `/control-calidad?tab=lotes&lote=${e.registro_id}` : `/no-conformidad?id=${e.registro_id}`

const POR_PAGINA = 100
const TODOS = '*'
const OPCIONES_TIPO = [{ id: TODOS, label: 'Todos' }, { id: 'Lote', label: 'Lotes' }, { id: 'No conformidad', label: 'No conformidades' }]
const OPCIONES_ACCION = [{ id: TODOS, label: 'Todas' }, { id: 'Creado', label: 'Creado' }, { id: 'Modificado', label: 'Modificado' }, { id: 'Eliminado', label: 'Eliminado' }]
const OPCIONES_PERIODO = [{ id: TODOS, label: 'Todo' }, { id: 'hoy', label: 'Hoy' }, { id: '7', label: 'Últimos 7 días' }, { id: '30', label: 'Últimos 30 días' }, { id: 'anio', label: 'Este año' }]
const diaLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** Primer día (AAAA-MM-DD) del periodo elegido, o '' si es "Todo". */
function inicioPeriodo(periodo: string) {
    if (periodo === TODOS) return ''
    const d = new Date()
    if (periodo === 'anio') return `${d.getFullYear()}-01-01`
    d.setDate(d.getDate() - (periodo === 'hoy' ? 0 : periodo === '7' ? 6 : 29))
    return diaLocal(d)
}

/** Celda de CSV para Excel. */
const celda = (v: string) => {
    // Un lote como 0153 perdería el cero: Excel lo leería como el número 153
    if (/^0\d+$/.test(v)) v = `="${v}"`
    // Un texto que empieza como una fórmula se guarda como texto, para que Excel no lo ejecute
    else if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+([.,]\d+)?$/.test(v)) v = "'" + v
    return '"' + v.replace(/"/g, '""') + '"'
}
/** Descarga las entradas en un CSV para Excel, con una fila por cada dato cambiado. */
function exportarExcel(entradas: Entrada[]) {
    const filas = [['Fecha', 'Hora', 'Tipo', 'Lote / NC', 'Acción', 'Usuario', 'Dato', 'Antes', 'Después']]
    for (const e of entradas) {
        const base = [fecha(e.created_at), hora(e.created_at), e.tipo, e.referencia ?? '', NOMBRE_ACCION[e.accion], e.usuario || 'Sistema']
        if (!e.cambios.length) filas.push([...base, '', '', ''])
        for (const c of e.cambios) filas.push([...base, etiqueta(c.campo), ...[c.antes, c.despues].map(v => (valor(v) === '—' ? '' : valor(v)))])
    }
    const csv = '\uFEFF' + filas.map(f => f.map(celda).join(';')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `alchibesa_historial_${hoy()}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Opción del menú Exportar: icono de color, nombre y para qué sirve. */
function OpcionExportar({ nombre, detalle, color, icono, onPress }: { nombre: string; detalle: string; color: string; icono: ReactNode; onPress: () => void }) {
    return (
        <DropdownMenuItem onPress={onPress} textValue={nombre} className="cursor-pointer gap-3 rounded-lg px-2.5 py-2.5">
            <span className={'flex size-9 shrink-0 items-center justify-center rounded-lg ' + color}>
                <svg className="size-[18px] text-inherit! *:text-inherit!" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icono}</svg>
            </span>
            <span className="min-w-0">
                <span className="block text-[13px] font-semibold text-[#111111]">{nombre}</span>
                <span className="block text-xs text-[#71717a]!">{detalle}</span>
            </span>
        </DropdownMenuItem>
    )
}

/** Documento para imprimir o guardar en PDF: solo se ve en papel. */
function HistorialImpreso({ entradas, filtros, momento }: { entradas: Entrada[]; filtros: string; momento: string }) {
    return (
        <div className="hidden text-[11px] leading-snug text-[#111111] print:block" data-historial-impreso>
            <header className="mb-4 flex items-start justify-between gap-6 border-b border-[#111111] pb-3">
                <img src="/logo.svg" alt="ALCHIBESA Building Chemicals" className="h-9 w-auto" />
                <div className="text-right">
                    <p className="text-sm font-semibold">Historial de cambios</p>
                    <p>Lotes y no conformidades</p>
                </div>
            </header>
            <p><span className="font-semibold">Filtros:</span> {filtros}</p>
            <p className="mb-4"><span className="font-semibold">Generado:</span> {momento} · {entradas.length} {entradas.length === 1 ? 'cambio' : 'cambios'}</p>
            <table className="w-full table-fixed border-collapse text-left [&_:is(th,td)]:border-b [&_:is(th,td)]:border-[#d4d4d8] [&_:is(th,td)]:px-1.5 [&_:is(th,td)]:py-1.5 [&_:is(th,td)]:align-top">
                <thead><tr><th className="w-[12%]">Fecha</th><th className="w-[16%]">Lote / NC</th><th className="w-[12%]">Acción</th><th className="w-[18%]">Usuario</th><th>Datos</th></tr></thead>
                <tbody>
                    {entradas.map(e => (
                        <tr key={e.id}>
                            <td className="tabular-nums">{fecha(e.created_at)}<br />{hora(e.created_at)}</td>
                            <td><span className="font-semibold">{e.referencia ?? '—'}</span><br />{e.tipo}</td>
                            <td>{NOMBRE_ACCION[e.accion]}</td>
                            <td className="break-words [overflow-wrap:anywhere]">{e.usuario || 'Sistema'}</td>
                            <td className="[overflow-wrap:anywhere]">
                                {e.cambios.length ? e.cambios.map(c => (
                                    <div key={c.campo}>{etiqueta(c.campo)}: {e.accion === 'Creado' && (c.antes === null || c.antes === undefined) ? '' : `${valor(c.antes)} → `}<span className="font-semibold">{valor(c.despues)}</span></div>
                                )) : '—'}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

/** Historial de cambios de lotes y no conformidades, lo más reciente arriba. */
export function HistorialCalidad({ lote, onQuitarLote }: {
    /** Lote abierto desde su ficha: el buscador sale ya con ese lote elegido. */
    lote: { id: string } | null
    onQuitarLote: () => void
}) {
    const [entradas, setEntradas] = useState<Entrada[] | null>(null)
    const [error, setError] = useState('')
    // texto null = se muestra el nombre de la opción elegida
    const [texto, setTexto] = useState<string | null>(lote ? null : '')
    const [elegido, setElegido] = useState<string | null>(lote ? `Lote|${lote.id}` : null)
    // Si llega otro lote desde su ficha, el buscador se rellena con él
    const [loteAnterior, setLoteAnterior] = useState(lote?.id ?? null)
    if ((lote?.id ?? null) !== loteAnterior) {
        setLoteAnterior(lote?.id ?? null)
        if (lote) { setElegido(`Lote|${lote.id}`); setTexto(null) }
    }

    // Al elegir un lote se ve también lo de sus no conformidades
    const loteElegido = elegido?.startsWith('Lote|') ? elegido.slice(5) : null
    const [delLote, setDelLote] = useState<{ id: string; ids: Set<string> } | null>(null)
    useEffect(() => {
        if (!supabase || !loteElegido) return
        let vivo = true
        supabase.from('no_conformidades').select('id').eq('lote_id', loteElegido).then(({ data: ncs }) => {
            if (vivo) setDelLote({ id: loteElegido, ids: new Set((ncs ?? []).map(n => n.id as string)) })
        })
        return () => { vivo = false }
    }, [loteElegido])
    const ncsDelLote = loteElegido && delLote?.id === loteElegido ? delLote.ids : null
    const [mostrar, setMostrar] = useState(POR_PAGINA)
    const [tipo, setTipo] = useState<string>(TODOS)
    const [accion, setAccion] = useState<string>(TODOS)
    const [usuario, setUsuario] = useState<string>(TODOS)
    const [periodo, setPeriodo] = useState<string>(TODOS)

    useEffect(() => {
        supabase?.from('historial').select('*').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(2000)
            .then(({ data, error }) => {
                if (error) { setError(mensajeError(error)); setEntradas([]); return }
                setEntradas((data ?? []) as Entrada[])
            })
    }, [])

    // Opciones del filtro: todos los lotes, todas las NC y cada lote o NC con historial
    const registros = new Map<string, Opcion>()
    for (const e of entradas ?? []) {
        const id = `${e.tipo}|${e.registro_id}`
        if (!registros.has(id)) registros.set(id, { id, label: `${e.tipo === 'Lote' ? 'Lote' : 'NC'} ${e.referencia ?? '—'}`, detalle: e.accion === 'Eliminado' ? 'Eliminado' : undefined })
    }
    const opciones: Opcion[] = [...registros.values()]
        .filter(o => tipo === TODOS || o.id.startsWith(tipo + '|'))
        .sort((a, b) => a.label.localeCompare(b.label, 'es', { numeric: true }))
    const opcionElegida = opciones.find(o => o.id === elegido)
    const textoVisible = texto ?? opcionElegida?.label ?? ''
    const q = textoVisible.trim().toLowerCase()
    const opcionesVisibles = !q || opcionElegida?.label.toLowerCase() === q ? opciones : opciones.filter(o => o.label.toLowerCase().includes(q))
    const usuarios = [...new Set((entradas ?? []).map(e => e.usuario || 'Sistema'))].sort((a, b) => a.localeCompare(b, 'es'))

    // Al cambiar el buscador se deja de ir ligado al lote de la URL
    const soltarLote = () => { if (lote) onQuitarLote() }
    const hayFiltros = !!textoVisible || !!elegido || tipo !== TODOS || accion !== TODOS || usuario !== TODOS || periodo !== TODOS
    const limpiar = () => { setTexto(''); setElegido(null); setTipo(TODOS); setAccion(TODOS); setUsuario(TODOS); setPeriodo(TODOS); setMostrar(POR_PAGINA); soltarLote() }
    const filtro = <T,>(set: (v: T) => void) => (v: T) => { set(v); setMostrar(POR_PAGINA) }

    // Filtros de los desplegables; después, la opción elegida o el texto escrito en cualquier parte de la entrada
    const desde = inicioPeriodo(periodo)
    const visibles = (entradas ?? []).filter(e => {
        if (tipo !== TODOS && e.tipo !== tipo) return false
        if (accion !== TODOS && e.accion !== accion) return false
        if (usuario !== TODOS && (e.usuario || 'Sistema') !== usuario) return false
        if (desde && diaLocal(new Date(e.created_at)) < desde) return false
        if (opcionElegida) {
            const [a, b] = opcionElegida.id.split('|')
            if (e.tipo === a && e.registro_id === b) return true
            // Un lote elegido incluye sus no conformidades
            return a === 'Lote' && e.tipo === 'No conformidad' && !!ncsDelLote?.has(e.registro_id)
        }
        if (!q) return true
        return [e.tipo, e.referencia, NOMBRE_ACCION[e.accion], e.usuario, fecha(e.created_at), ...e.cambios.flatMap(c => [etiqueta(c.campo), valor(c.antes), valor(c.despues)])]
            .join(' ').toLowerCase().includes(q)
    })

    const listo = !!entradas && (!loteElegido || !!ncsDelLote)
    const pagina = visibles.slice(0, mostrar)

    // PDF: se monta el documento con todo lo filtrado (no solo la página visible) y se abre la ventana de imprimir
    const [impreso, setImpreso] = useState<{ entradas: Entrada[]; filtros: string; momento: string } | null>(null)
    const exportarPdf = async () => {
        const nombre = (lista: { id: string; label: string }[], id: string) => lista.find(o => o.id === id)?.label ?? id
        const filtros = [
            opcionElegida ? opcionElegida.label + (loteElegido ? ' y sus no conformidades' : '') : q && `Texto «${textoVisible.trim()}»`,
            tipo !== TODOS && nombre(OPCIONES_TIPO, tipo),
            accion !== TODOS && 'Acción: ' + nombre(OPCIONES_ACCION, accion),
            usuario !== TODOS && 'Usuario: ' + usuario,
            periodo !== TODOS && nombre(OPCIONES_PERIODO, periodo),
        ].filter(Boolean).join(' · ') || 'Ninguno (historial completo)'
        const ahora = new Date().toISOString()
        // El menú bloquea el desplazamiento mientras se cierra, y así solo se imprimiría la primera hoja
        await new Promise(r => setTimeout(r, 350))
        flushSync(() => setImpreso({ entradas: visibles, filtros, momento: `${fecha(ahora)} ${hora(ahora)}` }))
        await document.querySelector<HTMLImageElement>('[data-historial-impreso] img')?.decode().catch(() => undefined)
        // El título de la página es el nombre que propone el navegador para el PDF
        const titulo = document.title
        window.addEventListener('afterprint', () => { document.title = titulo; setImpreso(null) }, { once: true })
        document.title = `alchibesa_historial_${hoy()}`
        window.print()
    }

    const colorAccion = { Creado: 'bg-[#ecfdf3] text-[#067647]', Modificado: 'bg-[#eff4ff] text-[#1d4ed8]', Eliminado: 'bg-[#fde9e8] text-[#b42318]' }

    return (
        <>
        {impreso && <HistorialImpreso {...impreso} />}
        <section className={'overflow-hidden rounded-md border border-[#e4e4e7] bg-white' + (impreso ? ' print:hidden' : '')}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4e4e7] px-5 py-3">
                <h2 className="text-[13px] font-semibold">Historial de cambios <span className="font-normal text-[#71717a]">· lotes y no conformidades</span></h2>
                <DropdownMenuTrigger>
                    <Button variant="outline" size="sm" isDisabled={!listo || !visibles.length} className="print:hidden">
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>
                        Exportar
                        <svg className="size-3.5 text-[#71717a]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                    </Button>
                    <DropdownMenuContent placement="bottom end" offset={6} crossOffset={0} aria-label="Exportar el historial" className="w-72 max-w-[calc(100vw-2rem)] rounded-xl p-1.5">
                        <OpcionExportar nombre="Excel" detalle="Tabla para filtrar y ordenar" color="bg-[#ecfdf3] text-[#067647]!" onPress={() => exportarExcel(visibles)}
                            icono={<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M3 15h18M9 4v16" /></>} />
                        <OpcionExportar nombre="PDF" detalle="Documento para imprimir o enviar" color="bg-[#fde9e8] text-[#e1251b]!" onPress={exportarPdf}
                            icono={<><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></>} />
                    </DropdownMenuContent>
                </DropdownMenuTrigger>
            </div>
            <div className="flex flex-wrap items-end gap-3 border-b border-[#e4e4e7] bg-[#fafafa] px-5 py-3">
                <AutocompleteCombobox label="Buscar" placeholder="Lote, NC, usuario, campo…" className="w-full sm:min-w-44 sm:flex-1" allowsCustomValue
                    menuTrigger="focus" filterMode="external" emptyState="Ningún lote ni no conformidad coincide."
                    items={opcionesVisibles} getItemKey={o => o.id} getItemLabel={o => o.label}
                    renderItem={o => <span className="flex items-center justify-between gap-3"><span>{o.label}</span>{o.detalle && <span className="text-xs text-[#71717a]">{o.detalle}</span>}</span>}
                    inputValue={textoVisible}
                    onInputChange={v => { if (v === textoVisible) return; setTexto(v); setMostrar(POR_PAGINA); if (elegido && v !== opcionElegida?.label) { setElegido(null); soltarLote() } }}
                    value={opcionElegida ? elegido : null}
                    onChange={(k: string | number | null) => { if (k === elegido) return; setElegido(k === null ? null : String(k)); setTexto(null); setMostrar(POR_PAGINA); soltarLote() }} />
                <SelectField label="Tipo" className="w-[calc(50%-0.375rem)] sm:w-36" items={OPCIONES_TIPO} getItemKey={o => o.id} getItemLabel={o => o.label}
                    value={tipo} onChange={(k: string | number | null) => { filtro(setTipo)(k === null ? TODOS : String(k)); setElegido(null); setTexto(''); soltarLote() }} />
                <SelectField label="Acción" className="w-[calc(50%-0.375rem)] sm:w-32" items={OPCIONES_ACCION} getItemKey={o => o.id} getItemLabel={o => o.label}
                    value={accion} onChange={(k: string | number | null) => filtro(setAccion)(k === null ? TODOS : String(k))} />
                <SelectField label="Usuario" className="w-full sm:w-40" items={[{ id: TODOS, label: 'Todos' }, ...usuarios.map(u => ({ id: u, label: u }))]} getItemKey={o => o.id} getItemLabel={o => o.label}
                    value={usuario} onChange={(k: string | number | null) => filtro(setUsuario)(k === null ? TODOS : String(k))} />
                <SelectField label="Periodo" className="w-full sm:w-40" items={OPCIONES_PERIODO} getItemKey={o => o.id} getItemLabel={o => o.label}
                    value={periodo} onChange={(k: string | number | null) => filtro(setPeriodo)(k === null ? TODOS : String(k))} />
                {hayFiltros && (
                    <button type="button" onClick={limpiar} className="h-9 cursor-pointer rounded-md px-2 text-[13px] font-medium text-[#71717a] transition hover:bg-[#f4f4f5] hover:text-[#111111]">
                        Limpiar filtros
                    </button>
                )}
            </div>
            {error && <p className="border-b border-[#f4f4f5] bg-[#fde9e8] px-5 py-2.5 text-sm text-[#b42318]">{error}</p>}
            {(!entradas || (loteElegido && !ncsDelLote)) && <div className="space-y-2 p-5" aria-label="Cargando historial">{[0, 1, 2].map(i => <div key={i} className="h-14 animate-pulse rounded-md bg-[#f4f4f5]" />)}</div>}
            {entradas && (!loteElegido || ncsDelLote) && !visibles.length && <p className="px-5 py-10 text-center text-sm text-[#71717a]">{entradas.length ? 'Ningún cambio coincide con el filtro.' : 'Todavía no hay cambios registrados.'}</p>}

            {pagina.length > 0 && (!loteElegido || ncsDelLote) && (
                    <ol>
                        {pagina.map(e => (
                            <li key={e.id} className="flex gap-4 border-b border-[#f4f4f5] px-5 py-3.5 last:border-b-0">
                                <span className="w-20 shrink-0 pt-0.5 text-xs leading-snug text-[#71717a] tabular-nums">{fecha(e.created_at)}<br />{hora(e.created_at)}</span>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                                        <span className="rounded bg-[#f4f4f5] px-1.5 py-0.5 text-[11px] font-medium text-[#52525b]">{e.tipo === 'Lote' ? 'Lote' : 'No conformidad'}</span>
                                        {e.accion === 'Eliminado'
                                            ? <span className="font-semibold">{e.referencia ?? '—'}</span>
                                            : <Link to={enlace(e)} className="font-semibold hover:text-[#e1251b] hover:underline">{e.referencia ?? '—'}</Link>}
                                        <span className={'rounded px-1.5 py-0.5 text-[11px] font-medium ' + colorAccion[e.accion]}>{NOMBRE_ACCION[e.accion]}</span>
                                        <span className="text-[#71717a]">por {e.usuario || 'Sistema'}</span>
                                    </div>
                                    {e.cambios.length > 0 && (
                                        <ul className="mt-2 space-y-1 text-[13px]">
                                            {e.cambios.map(c => (
                                                <li key={c.campo} className="flex flex-wrap gap-x-1.5">
                                                    <span className="text-[#52525b]">{etiqueta(c.campo)}:</span>
                                                    {e.accion === 'Creado' && (c.antes === null || c.antes === undefined)
                                                        ? <span className="break-words font-medium">{valor(c.despues)}</span>
                                                        : <>
                                                            <span className="break-words text-[#71717a] line-through decoration-[#d4d4d8]">{valor(c.antes)}</span>
                                                            <span className="text-[#a1a1aa]" aria-label="pasa a">→</span>
                                                            <span className="break-words font-medium">{valor(c.despues)}</span>
                                                        </>}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ol>
            )}

            {visibles.length > mostrar && (
                <div className="border-t border-[#f4f4f5] px-5 py-3 text-center">
                    <button type="button" className="cursor-pointer text-[13px] font-medium text-[#52525b] hover:text-[#111111]" onClick={() => setMostrar(m => m + POR_PAGINA)}>
                        Ver más ({visibles.length - mostrar} restantes)
                    </button>
                </div>
            )}
        </section>
        </>
    )
}
