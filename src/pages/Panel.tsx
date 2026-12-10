import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SearchField } from '@doscientos/ui'
import { supabase } from '../lib/auth'
import { claseEstado, fechaCorta } from '../lib/datos'

type Lote = { id: string; productId: string; number: string; date: string; decision: string }
type Producto = { id: string; name: string }

export function Panel() {
    const [busqueda, setBusqueda] = useState('')

    // Datos de Control de Calidad guardados en Supabase
    const [datos, setDatos] = useState<{ products: Producto[]; batches: Lote[] }>({ products: [], batches: [] })

    useEffect(() => {
        if (!supabase) return
        Promise.all([
            supabase.from('productos').select('id, nombre'),
            supabase.from('lotes').select('id, producto_id, numero, fecha_fabricacion, decision').order('created_at', { ascending: true }),
        ]).then(([p, l]) => setDatos({
            products: (p.data ?? []).map(x => ({ id: x.id, name: x.nombre })),
            batches: (l.data ?? []).map(x => ({ id: x.id, productId: x.producto_id, number: x.numero, date: x.fecha_fabricacion ?? '', decision: x.decision })),
        }))
    }, [])

    const nombreProducto = (id: string) => datos.products.find(p => p.id === id)?.name ?? 'Producto eliminado'
    const total = datos.batches.length
    const aprobados = datos.batches.filter(b => b.decision === 'Aprobado').length
    const rechazados = datos.batches.filter(b => b.decision === 'Rechazado' || b.decision === 'Bloqueado').length
    const pendientes = total - aprobados - rechazados
    const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0)
    const ultimos = datos.batches
        .slice()
        .reverse()
        .filter(b => (b.number + nombreProducto(b.productId) + b.date + (b.decision || 'Pendiente')).toLowerCase().includes(busqueda.toLowerCase()))
        .slice(0, 10)

    return (
        <div className="flex flex-col gap-4 sm:gap-6 lg:min-h-[calc(100vh-8.6rem)]">
            {/* Título y accesos rápidos */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-lg font-semibold tracking-tight">Panel de control</h1>
                <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
                    <Link to="/reclamaciones" className="text-center rounded-md border border-[#e4e4e7] bg-white px-3 py-2.5 sm:py-1.5 text-[13px] font-medium transition hover:border-[#111111]">Nueva reclamación</Link>
                    <Link to="/no-conformidad" className="text-center rounded-md border border-[#e4e4e7] bg-white px-3 py-2.5 sm:py-1.5 text-[13px] font-medium transition hover:border-[#111111]">Nueva no conformidad</Link>
                </div>
            </div>

            {/* Indicadores */}
            <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
                <div className="rounded-md border border-[#e4e4e7] bg-white p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-2">
                        <p className="text-[13px] font-medium text-[#71717a]">Productos</p>
                        <span className="hidden rounded-md bg-[#f4f4f5] p-2 text-[#111111] sm:block"><svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" /></svg></span>
                    </div>
                    <p className="mt-2 sm:mt-4 text-2xl leading-none font-semibold">{datos.products.length}</p>
                    <p className="mt-2 text-xs text-[#71717a]">con especificaciones definidas</p>
                </div>
                <div className="rounded-md border border-[#e4e4e7] bg-white p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-2">
                        <p className="text-[13px] font-medium text-[#71717a]">Lotes registrados</p>
                        <span className="hidden rounded-md bg-[#f4f4f5] p-2 text-[#111111] sm:block"><svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg></span>
                    </div>
                    <p className="mt-2 sm:mt-4 text-2xl leading-none font-semibold">{total}</p>
                    <p className="mt-2 text-xs text-[#71717a]">en el laboratorio</p>
                </div>
                <div className="rounded-md border border-[#e4e4e7] bg-white p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-2">
                        <p className="text-[13px] font-medium text-[#71717a]">Pendientes de liberar</p>
                        <span className="hidden rounded-md bg-[#f4f4f5] p-2 text-[#111111] sm:block"><svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></span>
                    </div>
                    <p className="mt-2 sm:mt-4 text-2xl leading-none font-semibold">{pendientes}</p>
                    <p className="mt-2 text-xs text-[#71717a]">esperando decisión</p>
                </div>
                <div className="rounded-md border border-[#e4e4e7] bg-white p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-2">
                        <p className="text-[13px] font-medium text-[#71717a]">Tasa de aprobación</p>
                        <span className="hidden rounded-md bg-[#f4f4f5] p-2 text-[#111111] sm:block"><svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg></span>
                    </div>
                    <p className="mt-2 sm:mt-4 text-2xl leading-none font-semibold">{pct(aprobados)}<span className="text-lg text-[#71717a]">%</span></p>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#f4f4f5]">
                        <div className="h-full rounded-full bg-[#111111] transition-all" style={{ width: `${pct(aprobados)}%` }}></div>
                    </div>
                </div>
            </div>

            {/* Contenido principal: ocupa el resto de la pantalla */}
            <div className="grid flex-1 gap-4 sm:gap-6 lg:grid-cols-3">
                {/* Últimos lotes */}
                <section className="flex flex-col sm:min-h-[320px] overflow-hidden rounded-md border border-[#e4e4e7] bg-white lg:col-span-2">
                    <div className="flex flex-wrap items-center gap-3 border-b border-[#e4e4e7] px-5 py-3">
                        <h2 className="text-[13px] font-semibold">Últimos lotes</h2>
                        <SearchField aria-label="Buscar lote" placeholder="Buscar lote o producto…" value={busqueda} onChange={setBusqueda} className="order-last w-full sm:order-none sm:ml-auto sm:w-64" />
                        <Link to="/control-calidad" className="ml-auto sm:ml-0 text-[13px] font-medium text-[#e1251b] hover:underline">Ver todos</Link>
                    </div>
                    {ultimos.length ? (
                        <>
                        <ul className="divide-y divide-[#f4f4f5] sm:hidden">
                            {ultimos.map(b => (
                                <li key={b.id} className="flex items-center gap-3 px-4 py-3">
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-[14px] font-semibold">{b.number}</p>
                                        <p className="truncate text-[12px] text-[#71717a]">{nombreProducto(b.productId)} · {fechaCorta(b.date)}</p>
                                    </div>
                                    <span className={claseEstado(b.decision || 'Pendiente')}>{b.decision || 'Pendiente'}</span>
                                </li>
                            ))}
                        </ul>
                        <div className="hidden flex-1 overflow-x-auto sm:block">
                            <table className="w-full text-left text-[13px]">
                                <thead className="bg-[#fafafa] text-xs font-semibold tracking-wide text-[#71717a] uppercase">
                                    <tr>
                                        <th className="px-5 py-2.5">Lote</th>
                                        <th className="px-5 py-2.5">Producto</th>
                                        <th className="px-5 py-2.5">Fabricación</th>
                                        <th className="px-5 py-2.5">Liberación</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#f4f4f5]">
                                    {ultimos.map(b => (
                                        <tr key={b.id} className="transition hover:bg-[#fafafa]">
                                            <td className="px-5 py-2.5 font-semibold">{b.number}</td>
                                            <td className="px-5 py-2.5">{nombreProducto(b.productId)}</td>
                                            <td className="px-5 py-2.5 text-[#71717a] tabular-nums">{fechaCorta(b.date)}</td>
                                            <td className="px-5 py-2.5">
                                                <span className={claseEstado(b.decision || 'Pendiente')}>
                                                    {b.decision || 'Pendiente'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        </>
                    ) : (
                        <div className="flex flex-1 flex-col items-center justify-center px-5 py-14 text-center">
                            <span className="flex size-12 items-center justify-center rounded-full bg-[#f4f4f5] text-[#71717a]">
                                <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3" /><path d="M7 15h10" /></svg>
                            </span>
                            {busqueda ? (
                                <>
                                    <p className="mt-4 font-medium">Ningún lote coincide con la búsqueda.</p>
                                    <button type="button" onClick={() => setBusqueda('')} className="mt-2 cursor-pointer text-[13px] text-[#e1251b] hover:underline">Limpiar búsqueda</button>
                                </>
                            ) : (
                                <>
                                    <p className="mt-4 font-medium">Aún no hay lotes.</p>
                                    <p className="mt-1 text-[13px] text-[#71717a]">Los lotes aparecen aquí cuando se registran en Control de Calidad.</p>
                                    <Link to="/control-calidad?nuevo=lote" className="mt-4 inline-block rounded-md bg-[#111111] px-3 py-1.5 text-[13px] font-medium text-white transition hover:bg-[#e1251b]">Nuevo lote</Link>
                                </>
                            )}
                        </div>
                    )}
                </section>

                {/* Columna derecha */}
                <div className="flex flex-col gap-4 sm:gap-6">
                    {/* Estado de liberación */}
                    <section className="rounded-md border border-[#e4e4e7] bg-white">
                        <div className="border-b border-[#e4e4e7] px-5 py-3">
                            <h2 className="text-[13px] font-semibold">Estado de liberación</h2>
                        </div>
                        <div className="p-5">
                            <div className="flex h-2.5 overflow-hidden rounded-full bg-[#f4f4f5]">
                                <div className="h-full bg-[#2f9e5b]" style={{ width: `${pct(aprobados)}%` }}></div>
                                <div className="h-full bg-[#e0a33a]" style={{ width: `${pct(pendientes)}%` }}></div>
                                <div className="h-full bg-[#e1251b]" style={{ width: `${pct(rechazados)}%` }}></div>
                            </div>
                            <dl className="mt-5 space-y-3 text-[13px]">
                                <div className="flex items-center gap-3">
                                    <span className="size-2.5 rounded-full bg-[#2f9e5b]"></span>
                                    <dt className="flex-1 text-[#71717a]">Aprobados</dt>
                                    <dd className="font-semibold tabular-nums">{aprobados} <span className="font-normal text-[#71717a]">· {pct(aprobados)}%</span></dd>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="size-2.5 rounded-full bg-[#e0a33a]"></span>
                                    <dt className="flex-1 text-[#71717a]">Pendientes</dt>
                                    <dd className="font-semibold tabular-nums">{pendientes} <span className="font-normal text-[#71717a]">· {pct(pendientes)}%</span></dd>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="size-2.5 rounded-full bg-[#e1251b]"></span>
                                    <dt className="flex-1 text-[#71717a]">Rechazados / bloqueados</dt>
                                    <dd className="font-semibold tabular-nums">{rechazados} <span className="font-normal text-[#71717a]">· {pct(rechazados)}%</span></dd>
                                </div>
                            </dl>
                        </div>
                    </section>

                    {/* Formularios */}
                    <section className="flex-1 rounded-md border border-[#e4e4e7] bg-white">
                        <div className="border-b border-[#e4e4e7] px-5 py-3">
                            <h2 className="text-[13px] font-semibold">Formularios</h2>
                        </div>
                        <div className="divide-y divide-[#f4f4f5]">
                            <Link to="/reclamaciones" className="group flex items-center gap-4 px-5 py-3 transition hover:bg-[#fafafa]">
                                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f4f4f5] text-[#111111]"><svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /><path d="M12 8v4M12 16h.01" /></svg></span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-[13px] font-semibold">Reclamaciones</span>
                                    <span className="block text-xs text-[#71717a]">F-COM-01 · Ficha operativa</span>
                                </span>
                                <svg className="size-4 text-[#d4d4d8] transition group-hover:translate-x-1 group-hover:text-[#e1251b]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
                            </Link>
                            <Link to="/proveedores" className="group flex items-center gap-4 px-5 py-3 transition hover:bg-[#fafafa]">
                                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f4f4f5] text-[#111111]"><svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M1 4h13v11H1zM14 8h4l4 4v3h-8z" /><circle cx="5.5" cy="18" r="2" /><circle cx="17.5" cy="18" r="2" /></svg></span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-[13px] font-semibold">Proveedores</span>
                                    <span className="block text-xs text-[#71717a]">F-COM-02 · Recepción y evaluación</span>
                                </span>
                                <svg className="size-4 text-[#d4d4d8] transition group-hover:translate-x-1 group-hover:text-[#e1251b]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
                            </Link>
                            <Link to="/no-conformidad" className="group flex items-center gap-4 px-5 py-3 transition hover:bg-[#fafafa]">
                                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f4f4f5] text-[#111111]"><svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></svg></span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-[13px] font-semibold">No conformidad</span>
                                    <span className="block text-xs text-[#71717a]">F-CAL-01 · Acción correctora</span>
                                </span>
                                <svg className="size-4 text-[#d4d4d8] transition group-hover:translate-x-1 group-hover:text-[#e1251b]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
                            </Link>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    )
}
