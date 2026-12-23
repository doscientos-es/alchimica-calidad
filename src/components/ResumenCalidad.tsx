import type { ReactNode } from 'react'
import { claseEstado, fechaCorta } from '../lib/datos'

type LoteResumen = { id: string; numero: string; producto: string; fecha: string; estado: string; decision: string }
type ProductoResumen = { id: string; nombre: string; codigo: string; ensayos: number }

/** Resultados posibles de un lote, en el orden de la barra. */
const resultados = [
    { estado: 'Conforme', color: '#2f9e5b' },
    { estado: 'Revisión necesaria', color: '#3b82f6' },
    { estado: 'Incompleto', color: '#e0a33a' },
    { estado: 'No conforme', color: '#e1251b' },
    { estado: 'Sin producto', color: '#a1a1aa' },
]

// Pocas filas a propósito: en una pantalla de 1920×1080 el resumen cabe sin desplazarse
const MAX_FILAS = 3
// Mismo aspecto que el Panel: caja, franja de título y enlaces
const caja = 'rounded-md border border-[#e4e4e7] bg-white'
const franja = 'flex items-center gap-3 border-b border-[#e4e4e7] px-5 py-3'
const enlace = 'shrink-0 cursor-pointer whitespace-nowrap text-[13px] font-medium text-[#e1251b] hover:underline'
const flecha = <svg className="size-4 shrink-0 text-[#d4d4d8] transition group-hover:translate-x-1 group-hover:text-[#e1251b]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>

function Cifra({ titulo, valor, icono, pie, onPress }: { titulo: string; valor: number; icono: ReactNode; pie: string; onPress?: () => void }) {
    return (
        <div className={caja + ' p-4 sm:p-5'}>
            <div className="flex items-start justify-between gap-2">
                <p className="text-[13px] font-medium text-[#71717a]">{titulo}</p>
                <span className="hidden rounded-md bg-[#f4f4f5] p-2 text-[#111111] sm:block">
                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icono}</svg>
                </span>
            </div>
            <p className="mt-2 text-2xl leading-none font-semibold sm:mt-4">{valor}</p>
            {onPress
                ? <button type="button" onClick={onPress} className="mt-2 block cursor-pointer text-xs font-medium text-[#e1251b] hover:underline">{pie}</button>
                : <p className="mt-2 text-xs text-[#71717a]">{pie}</p>}
        </div>
    )
}

// Forma de flecha de cada paso (en ordenador): el primero empieza recto y el último acaba recto
const formaPaso = (numero: number) => numero === 1 ? 'lg:[clip-path:polygon(0_0,calc(100%-14px)_0,100%_50%,calc(100%-14px)_100%,0_100%)]'
    : numero === 5 ? 'lg:[clip-path:polygon(0_0,100%_0,100%_100%,0_100%,14px_50%)]'
        : 'lg:[clip-path:polygon(0_0,calc(100%-14px)_0,100%_50%,calc(100%-14px)_100%,0_100%,14px_50%)]'

/** Paso del flujo de trabajo: un botón que lleva directamente a hacerlo. */
function Paso({ numero, nombre, detalle, avisos = 0, icono, onPress, disabled }: { numero: number; nombre: string; detalle: string; avisos?: number; icono: ReactNode; onPress: () => void; disabled?: boolean }) {
    return (
        <li className={numero > 1 ? 'lg:-ml-2.5' : ''}>
            <button type="button" onClick={onPress} disabled={disabled}
                className={'group flex h-full w-full cursor-pointer items-center gap-3 rounded-md bg-[#f4f4f5] px-4 py-2.5 text-left transition-colors outline-none hover:bg-[#111111] hover:text-white focus-visible:bg-[#111111] focus-visible:text-white disabled:pointer-events-none disabled:opacity-50 lg:pr-6 '
                    + (numero > 1 ? 'lg:rounded-l-none lg:pl-7 ' : '') + (numero < 5 ? 'lg:rounded-r-none ' : '') + formaPaso(numero)}>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white text-[#111111] transition-colors group-hover:bg-[#e1251b] group-hover:text-white group-focus-visible:bg-[#e1251b] group-focus-visible:text-white lg:max-xl:hidden">
                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icono}</svg>
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">{numero}. {nombre}</span>
                    <span className="block truncate text-xs text-[#71717a] transition-colors group-hover:text-[#d4d4d8] group-focus-visible:text-[#d4d4d8]">{detalle}</span>
                </span>
                {avisos > 0 && <span className="shrink-0 lg:max-xl:hidden rounded-full bg-[#fdf3e1] px-2 py-0.5 text-xs font-medium text-[#8a4b0f] tabular-nums">{avisos}</span>}
            </button>
        </li>
    )
}

/** Lista corta de cosas por hacer; si no hay ninguna, lo dice. */
function Pendientes({ titulo, total, vacio, onVerTodos, children }: { titulo: string; total: number; vacio: string; onVerTodos: () => void; children: ReactNode }) {
    return (
        <section className={caja + ' flex flex-col overflow-hidden'}>
            <div className={franja}>
                <h2 className="text-[13px] font-semibold">{titulo}</h2>
                <span className={'rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ' + (total ? 'bg-[#fdf3e1] text-[#8a4b0f]' : 'bg-[#e8f5ec] text-[#166534]')}>{total}</span>
                <button type="button" onClick={onVerTodos} className={enlace + ' ml-auto'}>Ver todos</button>
            </div>
            {total ? <ul className="divide-y divide-[#f4f4f5]">{children}</ul> : (
                <p className="flex flex-1 items-center justify-center gap-2 px-4 py-8 text-[13px] text-[#71717a]">
                    <svg className="size-4 shrink-0 text-[#2f9e5b]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7" /></svg>
                    {vacio}
                </p>
            )}
        </section>
    )
}

const fila = 'group flex w-full cursor-pointer items-center gap-4 px-5 py-3 text-left transition hover:bg-[#fafafa]'

/** Pestaña Resumen de Control de Calidad: cifras, resultado de los lotes y lo que queda por hacer. */
export function ResumenCalidad({ lotes, productos, onLote, onProducto, onIr, onExportar }: {
    lotes: LoteResumen[]
    productos: ProductoResumen[]
    /** Abre un lote (null = nuevo), opcionalmente en uno de sus apartados. */
    onLote: (id: string | null, apartado?: 'ensayos' | 'liberacion') => void
    onProducto: (id: string | null) => void
    onIr: (tab: 'productos' | 'lotes') => void
    onExportar: () => void
}) {
    const total = lotes.length
    const cuantos = (estado: string) => lotes.filter(l => l.estado === estado).length
    const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0)
    const partes = resultados.map(r => ({ ...r, n: cuantos(r.estado) })).filter(r => r.n > 0)
    const sinDecidir = lotes.filter(l => l.decision === 'Pendiente')
    const sinEnsayos = sinDecidir.filter(l => l.estado === 'Incompleto')
    // Para decidir, primero un lote con los ensayos ya hechos
    const porDecidir = sinDecidir.find(l => l.estado !== 'Incompleto') ?? sinDecidir[0]
    const sinEspecificar = productos.filter(p => !p.ensayos)

    return (
        <div className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
                <Cifra titulo="Productos" valor={productos.length} pie="Ver productos" onPress={() => onIr('productos')}
                    icono={<><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" /></>} />
                <Cifra titulo="Lotes registrados" valor={total} pie="Ver lotes" onPress={() => onIr('lotes')}
                    icono={<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />} />
                <Cifra titulo="Lotes conformes" valor={cuantos('Conforme')} pie={pct(cuantos('Conforme')) + '% de los lotes'}
                    icono={<path d="m5 12 5 5L20 7" />} />
                <Cifra titulo="Lotes no conformes" valor={cuantos('No conforme')} pie={pct(cuantos('No conforme')) + '% de los lotes'}
                    icono={<path d="M18 6 6 18M6 6l12 12" />} />
            </div>

            <section className={caja}>
                <div className={franja}><h2 className="text-[13px] font-semibold">Resultado de los ensayos</h2></div>
                {total ? (
                    <div className="p-5">
                        <div className="flex h-2.5 overflow-hidden rounded-full bg-[#f4f4f5]" aria-hidden="true">
                            {partes.map(p => <div key={p.estado} style={{ flexGrow: p.n, background: p.color }} />)}
                        </div>
                        <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-[13px]">
                            {partes.map(p => (
                                <li key={p.estado} className="flex items-center gap-2">
                                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden="true" />
                                    <span className="text-[#71717a]">{p.estado}</span>
                                    <span className="font-semibold tabular-nums">{p.n} <span className="font-normal text-[#71717a]">· {pct(p.n)}%</span></span>
                                </li>
                            ))}
                        </ul>
                    </div>
                ) : <p className="p-5 text-[13px] text-[#71717a]">Todavía no hay lotes registrados.</p>}
            </section>

            <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
                <Pendientes titulo="Lotes por decidir" total={sinDecidir.length} vacio="No queda ningún lote por decidir." onVerTodos={() => onIr('lotes')}>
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
                <Pendientes titulo="Productos sin especificaciones" total={sinEspecificar.length} vacio="Todos los productos tienen especificaciones." onVerTodos={() => onIr('productos')}>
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

            <section className={caja + ' overflow-hidden'}>
                <div className={franja}><h2 className="text-[13px] font-semibold">Flujo de trabajo</h2></div>
                <ol className="grid gap-2 px-5 pt-4 lg:grid-cols-5 lg:gap-0">
                    <Paso numero={1} nombre="Producto" detalle="Crear uno nuevo" onPress={() => onProducto(null)} icono={<path d="M12 5v14M5 12h14" />} />
                    <Paso numero={2} nombre="Lote" detalle="Registrar un lote" onPress={() => onLote(null)} disabled={!productos.length} icono={<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />} />
                    <Paso numero={3} nombre="Ensayos" detalle={sinEnsayos.length ? 'Rellenar' : 'Todo completo'} avisos={sinEnsayos.length}
                        onPress={() => sinEnsayos.length ? onLote(sinEnsayos[0].id, 'ensayos') : onIr('lotes')}
                        icono={<path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3M7 15h10" />} />
                    <Paso numero={4} nombre="Liberación" detalle={porDecidir ? 'Revisar y decidir' : 'Todo decidido'} avisos={sinDecidir.length}
                        onPress={() => porDecidir ? onLote(porDecidir.id, 'liberacion') : onIr('lotes')} icono={<path d="m5 12 5 5L20 7" />} />
                    <Paso numero={5} nombre="Informe" detalle="Descargar Excel" onPress={onExportar} disabled={!total} icono={<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />} />
                </ol>
                <p className="px-5 py-3 text-xs text-[#71717a]">La evaluación de ensayos es automática, pero la liberación del lote requiere decisión humana y queda registrada a nombre de quien la toma. Las especificaciones deben introducirse desde fichas y procedimientos validados.</p>
            </section>
        </div>
    )
}
