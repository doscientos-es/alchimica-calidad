import type { ReactNode } from 'react'
import { claseEstado, fechaCorta } from '../lib/datos'

type LoteResumen = { id: string; numero: string; producto: string; fecha: string; estado: string; decision: string }
type ProductoResumen = { id: string; nombre: string; codigo: string; ensayos: number }

/** Resultados posibles de un lote, en el orden de la barra. */
const resultados = [
    { estado: 'Conforme', color: '#2f9e5b' },
    { estado: 'Revisión necesaria', color: '#3b82f6' },
    { estado: 'Incompleto', color: '#f0a92e' },
    { estado: 'No conforme', color: '#e1251b' },
    { estado: 'Sin producto', color: '#a1a1aa' },
]

const pasos = [
    ['Producto', 'Créalo con sus especificaciones'],
    ['Lote', 'Regístralo con su número'],
    ['Ensayos', 'Introduce los resultados'],
    ['Liberación', 'Revisa y decide'],
    ['Informe', 'Imprime o exporta'],
]

const MAX_FILAS = 5
const caja = 'rounded-md border border-[#e4e4e7] bg-white'
const flecha = <svg className="size-4 shrink-0 text-[#d4d4d8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>

function Cifra({ titulo, valor, color, icono, pie, onPress }: { titulo: string; valor: number; color: string; icono: ReactNode; pie: string; onPress?: () => void }) {
    return (
        <div className={caja + ' p-4 sm:p-5'}>
            <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] leading-tight font-medium text-[#71717a]">{titulo}</p>
                <span className={'flex size-8 shrink-0 items-center justify-center rounded-lg ' + color}>
                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icono}</svg>
                </span>
            </div>
            <p className="mt-2 text-[28px] leading-none font-semibold tabular-nums">{valor}</p>
            {onPress
                ? <button type="button" onClick={onPress} className="mt-3 cursor-pointer text-xs font-medium text-[#111111] underline-offset-2 transition hover:text-[#e1251b] hover:underline">{pie} →</button>
                : <p className="mt-3 text-xs text-[#71717a]">{pie}</p>}
        </div>
    )
}

/** Lista corta de cosas por hacer; si no hay ninguna, lo dice. */
function Pendientes({ titulo, detalle, total, vacio, onVerTodos, children }: { titulo: string; detalle: string; total: number; vacio: string; onVerTodos: () => void; children: ReactNode }) {
    return (
        <section className={caja + ' flex flex-col overflow-hidden'}>
            <div className="flex items-start justify-between gap-3 border-b border-[#f4f4f5] px-4 py-4 sm:px-5">
                <div>
                    <h2 className="text-[13px] font-semibold">{titulo}</h2>
                    <p className="mt-0.5 text-xs text-[#71717a]">{detalle}</p>
                </div>
                <span className={'rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ' + (total ? 'bg-[#fdf3e1] text-[#8a4b0f]' : 'bg-[#e8f5ec] text-[#166534]')}>{total}</span>
            </div>
            {total ? <ul className="divide-y divide-[#f4f4f5]">{children}</ul> : (
                <p className="flex flex-1 items-center justify-center gap-2 px-4 py-8 text-[13px] text-[#71717a]">
                    <svg className="size-4 shrink-0 text-[#2f9e5b]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7" /></svg>
                    {vacio}
                </p>
            )}
            {total > MAX_FILAS && <button type="button" onClick={onVerTodos} className="mt-auto cursor-pointer border-t border-[#f4f4f5] px-4 py-2.5 text-xs font-medium text-[#71717a] transition hover:bg-[#fafafa] hover:text-[#111111]">Hay {total - MAX_FILAS} más · Ir a la lista</button>}
        </section>
    )
}

const fila = 'flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition hover:bg-[#fafafa] sm:px-5'

/** Pestaña Resumen de Control de Calidad: cifras, resultado de los lotes y lo que queda por hacer. */
export function ResumenCalidad({ lotes, productos, onLote, onProducto, onIr }: {
    lotes: LoteResumen[]
    productos: ProductoResumen[]
    onLote: (id: string) => void
    onProducto: (id: string) => void
    onIr: (tab: 'productos' | 'lotes') => void
}) {
    const total = lotes.length
    const cuantos = (estado: string) => lotes.filter(l => l.estado === estado).length
    const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0)
    const partes = resultados.map(r => ({ ...r, n: cuantos(r.estado) })).filter(r => r.n > 0)
    const sinDecidir = lotes.filter(l => l.decision === 'Pendiente')
    const sinEspecificar = productos.filter(p => !p.ensayos)

    return (
        <div className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-4">
                <Cifra titulo="Productos" valor={productos.length} color="bg-[#f4f4f5] text-[#111111]" pie="Ver productos" onPress={() => onIr('productos')}
                    icono={<><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" /></>} />
                <Cifra titulo="Lotes registrados" valor={total} color="bg-[#f4f4f5] text-[#111111]" pie="Ver lotes" onPress={() => onIr('lotes')}
                    icono={<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />} />
                <Cifra titulo="Lotes conformes" valor={cuantos('Conforme')} color="bg-[#e8f5ec] text-[#166534]" pie={pct(cuantos('Conforme')) + ' % de los lotes'}
                    icono={<path d="m5 12 5 5L20 7" />} />
                <Cifra titulo="Lotes no conformes" valor={cuantos('No conforme')} color="bg-[#fde9e8] text-[#b4231a]" pie={pct(cuantos('No conforme')) + ' % de los lotes'}
                    icono={<path d="M18 6 6 18M6 6l12 12" />} />
            </div>

            <section className={caja + ' p-4 sm:p-5'}>
                <h2 className="text-[13px] font-semibold">Resultado de los ensayos</h2>
                {total ? (
                    <>
                        <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                            {partes.map(p => <div key={p.estado} style={{ flexGrow: p.n, background: p.color }} />)}
                        </div>
                        <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
                            {partes.map(p => (
                                <li key={p.estado} className="flex items-center gap-2 text-[13px]">
                                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden="true" />
                                    <span className="text-[#52525b]">{p.estado}</span>
                                    <strong className="font-semibold tabular-nums">{p.n}</strong>
                                </li>
                            ))}
                        </ul>
                    </>
                ) : <p className="mt-3 text-[13px] text-[#71717a]">Todavía no hay lotes registrados.</p>}
            </section>

            <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
                <Pendientes titulo="Lotes por decidir" detalle="Falta aprobarlos, rechazarlos o bloquearlos" total={sinDecidir.length} vacio="No queda ningún lote por decidir." onVerTodos={() => onIr('lotes')}>
                    {sinDecidir.slice(0, MAX_FILAS).map(l => (
                        <li key={l.id}>
                            <button type="button" onClick={() => onLote(l.id)} className={fila}>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[13px] font-semibold">{l.numero}</span>
                                    <span className="block truncate text-xs text-[#71717a]">{l.producto} · {fechaCorta(l.fecha)}</span>
                                </span>
                                <span className={claseEstado(l.estado)}>{l.estado}</span>
                                {flecha}
                            </button>
                        </li>
                    ))}
                </Pendientes>
                <Pendientes titulo="Productos sin especificaciones" detalle="Sin ellas, sus lotes no se pueden evaluar" total={sinEspecificar.length} vacio="Todos los productos tienen especificaciones." onVerTodos={() => onIr('productos')}>
                    {sinEspecificar.slice(0, MAX_FILAS).map(p => (
                        <li key={p.id}>
                            <button type="button" onClick={() => onProducto(p.id)} className={fila}>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[13px] font-semibold">{p.nombre}</span>
                                    <span className="block truncate text-xs text-[#71717a]">{p.codigo || 'Sin código'}</span>
                                </span>
                                {flecha}
                            </button>
                        </li>
                    ))}
                </Pendientes>
            </div>

            <section className={caja + ' p-4 sm:p-5'}>
                <h2 className="text-[13px] font-semibold">Flujo de trabajo</h2>
                <ol className="mt-4 grid gap-4 md:grid-cols-5">
                    {pasos.map(([nombre, detalle], i) => (
                        <li key={nombre} className="flex items-start gap-3">
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#111111] text-xs font-semibold text-white">{i + 1}</span>
                            <span>
                                <span className="block text-[13px] font-semibold">{nombre}</span>
                                <span className="block text-xs leading-snug text-[#71717a]">{detalle}</span>
                            </span>
                        </li>
                    ))}
                </ol>
                <p className="mt-5 border-t border-[#f4f4f5] pt-4 text-xs leading-relaxed text-[#71717a]">La evaluación de ensayos es automática, pero la liberación del lote requiere decisión humana y queda registrada a nombre de quien la toma. Las especificaciones deben introducirse desde fichas y procedimientos validados.</p>
            </section>
        </div>
    )
}
