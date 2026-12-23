import { useEffect, useState } from 'react'
import { SearchField, TextField } from '@doscientos/ui'
import { supabase } from '../lib/auth'
import { claseEstado, fechaCorta, mensajeError, vacioANull } from '../lib/datos'
import { leerEnvios, type Envio, type Proveedor } from '../lib/proveedores'

const btnPrimario = 'inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#111111] px-3 py-1.5 text-[13px] font-medium text-white transition hover:bg-[#e1251b] disabled:cursor-default disabled:opacity-50'
const btnSecundario = 'inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#e4e4e7] bg-white px-3 py-1.5 text-[13px] font-medium text-[#111111] transition hover:border-[#111111]'
const tarjeta = 'overflow-hidden rounded-md border border-[#e4e4e7] bg-white'
const franja = 'flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-[#e4e4e7] px-5 py-3'
const cabeza = 'bg-[#fafafa] text-xs font-semibold tracking-wide text-[#71717a] uppercase [&_th]:px-5 [&_th]:py-2.5'
const cuerpo = 'divide-y divide-[#f4f4f5] [&_td]:px-5 [&_td]:py-3 [&_td]:align-middle'

const Nota = ({ valor }: { valor: number }) => <>{valor.toLocaleString('es-ES', { maximumFractionDigits: 1 })} <span className="font-normal text-[#71717a]">/ 40</span></>
/** Barra y nota sobre 40, con los mismos colores que la ficha de recepción. En móvil, solo la nota. */
const Puntuacion = ({ valor, vacio }: { valor: number | null; vacio: string }) => valor === null ? <span className="text-[#71717a]">{vacio}</span> : (
    <span className="inline-flex items-center gap-3">
        <span className="h-1.5 w-24 overflow-hidden rounded-full bg-[#f4f4f5] max-sm:hidden" aria-hidden="true">
            <span className={'block h-full rounded-full ' + (valor >= 32 ? 'bg-[#2f9e5b]' : valor >= 24 ? 'bg-[#e0a33a]' : 'bg-[#e1251b]')} style={{ width: `${(valor / 40) * 100}%` }} />
        </span>
        <span className="font-semibold whitespace-nowrap tabular-nums"><Nota valor={valor} /></span>
    </span>
)
const Flecha = () => (
    <svg className="ml-auto size-4 text-[#a1a1aa] transition group-hover:translate-x-0.5 group-hover:text-[#e1251b]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
)
const iniciales = (nombre: string) => nombre.split(/[\s.,]+/).filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('')
const buscable = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Una fila por proveedor, tenga o no recepciones. */
export function ListaProveedores({ proveedores, onAbrir }: { proveedores: Proveedor[] | null; onAbrir: (id: string) => void }) {
    const [busqueda, setBusqueda] = useState('')
    const visibles = (proveedores ?? []).filter(p => buscable([p.nombre, p.referencia, p.contacto].join(' ')).includes(buscable(busqueda.trim())))
    return (
        <section className={'mt-6 lg:mt-0 ' + tarjeta}>
            <div className={franja}>
                <h2 className="flex items-center gap-2 text-[13px] font-semibold">
                    Listado de proveedores
                    {proveedores && <span className="rounded-full bg-[#f4f4f5] px-2 py-0.5 text-xs font-medium text-[#52525b] tabular-nums">{visibles.length}</span>}
                </h2>
                <SearchField aria-label="Buscar proveedor" placeholder="Buscar nombre, referencia, contacto…" value={busqueda} onChange={setBusqueda} className="w-full sm:w-72" />
            </div>
            <div className="overflow-x-auto">
                <table className="tabla-movil w-full min-w-[760px] text-left text-[13px]">
                    <thead className={cabeza}>
                        <tr><th className="w-[36%]">Proveedor</th><th className="w-[22%]">Envíos</th><th className="w-[24%]">Puntuación media</th><th>Último envío</th><th></th></tr>
                    </thead>
                    <tbody className={cuerpo}>
                        {proveedores === null ? (
                            [0, 1, 2, 3].map(i => (
                                <tr key={i} aria-hidden="true">{[40, 16, 36, 20, 4].map((w, j) => <td key={j}><span className="block h-3.5 animate-pulse rounded bg-[#f4f4f5]" style={{ width: w * 4 }} /></td>)}</tr>
                            ))
                        ) : visibles.length ? visibles.map(p => (
                            <tr key={p.id} onClick={() => onAbrir(p.id)} className="group cursor-pointer transition hover:bg-[#fafafa]">
                                <td data-m="titulo">
                                    <button type="button" className="flex cursor-pointer items-center gap-3 text-left">
                                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f4f4f5] text-[11px] font-bold text-[#52525b] transition-colors group-hover:bg-[#111111] group-hover:text-white" aria-hidden="true">{iniciales(p.nombre)}</span>
                                        <span className="min-w-0">
                                            <span className="block font-semibold">{p.nombre}</span>
                                            {(p.referencia || p.contacto) && <span className="block text-xs text-[#71717a]">{[p.referencia, p.contacto].filter(Boolean).join(' · ')}</span>}
                                        </span>
                                    </button>
                                </td>
                                <td data-m="meta">
                                    <span className={'tabular-nums ' + (p.recepciones ? '' : 'text-[#71717a]')}>{p.recepciones ? `${p.recepciones} ${p.recepciones === 1 ? 'envío' : 'envíos'}` : 'Sin envíos'}</span>
                                    {p.rechazadas > 0 && <span className="ml-2 rounded-full bg-[#fde9e8] px-2 py-0.5 text-xs font-medium whitespace-nowrap text-[#b4231a] tabular-nums">{p.rechazadas} {p.rechazadas === 1 ? 'rechazado' : 'rechazados'}</span>}
                                </td>
                                <td data-m="meta"><Puntuacion valor={p.media} vacio="Sin valoraciones" /></td>
                                <td data-m={p.ultima ? 'meta' : 'oculto'} className="text-[#52525b] tabular-nums">{fechaCorta(p.ultima)}</td>
                                <td data-m="oculto"><Flecha /></td>
                            </tr>
                        )) : (
                            <tr><td colSpan={5} className="py-12! text-center">
                                <p className="font-medium">{proveedores.length ? 'Ningún proveedor coincide con la búsqueda.' : 'Aún no hay proveedores.'}</p>
                                {!proveedores.length && <p className="mt-1 text-xs text-[#71717a]">Créalos con «Nuevo proveedor» o al registrar una recepción.</p>}
                            </td></tr>
                        )}
                    </tbody>
                </table>
            </div>
        </section>
    )
}

const CAMPOS = [
    { clave: 'referencia', label: 'Referencia', placeholder: 'Ej.: PROV-001' },
    { clave: 'contacto', label: 'Persona de contacto', placeholder: 'Nombre y apellidos' },
    { clave: 'telefono', label: 'Teléfono', placeholder: 'Ej.: 930 000 000' },
    { clave: 'email', label: 'Correo electrónico', placeholder: 'nombre@empresa.com' },
    { clave: 'direccion', label: 'Dirección', placeholder: 'Calle, número, población' },
] as const

/** Ficha de un proveedor: sus datos, la media de sus valoraciones y todos sus envíos. Sin proveedor, es una ficha nueva. */
export function FichaProveedor({ proveedor, onCerrar, onGuardado, onEnvio, onError }: {
    proveedor: Proveedor | null
    onCerrar: () => void
    onGuardado: (nombre: string) => void
    onEnvio: (id: string) => void
    onError: (mensaje: string) => void
}) {
    const [datos, setDatos] = useState({
        nombre: proveedor?.nombre ?? '', referencia: proveedor?.referencia ?? '', contacto: proveedor?.contacto ?? '',
        telefono: proveedor?.telefono ?? '', email: proveedor?.email ?? '', direccion: proveedor?.direccion ?? '',
    })
    const [errorNombre, setErrorNombre] = useState('')
    const [guardando, setGuardando] = useState(false)
    const [envios, setEnvios] = useState<Envio[] | null>(null)
    const id = proveedor?.id

    useEffect(() => {
        if (!id) return
        let vivo = true
        leerEnvios(id).then(r => {
            if (!vivo) return
            setEnvios(r.envios)
            if (r.error) onError(r.error)
        })
        return () => { vivo = false }
    }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

    // Media de todo el historial: los envíos sin puntuar no cuentan (tampoco como cero)
    const notas = (envios ?? []).flatMap(e => (e.puntuacion_total === null ? [] : [e.puntuacion_total]))
    const media = notas.length ? notas.reduce((a, n) => a + n, 0) / notas.length : null

    const guardar = async () => {
        const nombre = datos.nombre.trim()
        if (!nombre) { setErrorNombre('Indica el nombre o razón social.'); onError('Revisa los campos marcados.'); return }
        setGuardando(true)
        const fila = {
            nombre, referencia: vacioANull(datos.referencia), contacto: vacioANull(datos.contacto),
            telefono: vacioANull(datos.telefono), email: vacioANull(datos.email), direccion: vacioANull(datos.direccion),
        }
        const { error } = id
            ? await supabase!.from('proveedores').update(fila).eq('id', id).select('id').single()
            : await supabase!.from('proveedores').insert(fila).select('id').single()
        setGuardando(false)
        if (error?.code === '23505') { setErrorNombre('Ya existe un proveedor con ese nombre.'); onError('Ya existe un proveedor con ese nombre.'); return }
        if (error) { onError(mensajeError(error)); return }
        onGuardado(nombre)
    }

    return (
        <>
            <h1 className="text-lg font-semibold tracking-tight">{proveedor?.nombre ?? 'Nuevo proveedor'}</h1>
            <div className="mt-6 space-y-6">
                <section className={tarjeta}>
                    <div className={franja}><h2 className="text-[13px] font-semibold">Datos del proveedor</h2></div>
                    <div className="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2 xl:grid-cols-3">
                        <TextField label="Nombre o razón social" placeholder="Ej.: Química del Vallès, S.A." required value={datos.nombre} errorMessage={errorNombre}
                            onChange={v => { setErrorNombre(''); setDatos(d => ({ ...d, nombre: v })) }} />
                        {CAMPOS.map(c => (
                            <TextField key={c.clave} label={c.label} placeholder={c.placeholder} type={c.clave === 'email' ? 'email' : c.clave === 'telefono' ? 'tel' : 'text'}
                                value={datos[c.clave]} onChange={v => setDatos(d => ({ ...d, [c.clave]: v }))} />
                        ))}
                    </div>
                </section>

                {proveedor && (
                    <section className={tarjeta}>
                        <div className={franja}>
                            <div>
                                <h2 className="text-[13px] font-semibold">Historial de envíos</h2>
                                {envios && envios.length > 0 && <p className="mt-0.5 text-xs text-[#71717a]">{notas.length} de {envios.length} {envios.length === 1 ? 'envío valorado' : 'envíos valorados'}</p>}
                            </div>
                            {envios && <p className="flex items-center gap-3 text-[13px]"><span className="text-[#71717a]">Puntuación media</span><Puntuacion valor={media} vacio="Sin valoraciones" /></p>}
                        </div>
                        <div className="overflow-x-auto">
                            <table className="tabla-movil w-full min-w-[640px] text-left text-[13px]">
                                <thead className={cabeza}>
                                    <tr><th className="w-[36%]">Entrada</th><th className="w-[22%]">Fecha</th><th className="w-[24%]">Puntuación</th><th>Dictamen</th><th></th></tr>
                                </thead>
                                <tbody className={cuerpo}>
                                    {envios === null ? (
                                        <tr><td colSpan={5} className="text-[#71717a]">Cargando envíos…</td></tr>
                                    ) : envios.length ? envios.map(e => (
                                        <tr key={e.id} onClick={() => onEnvio(e.id)} className="group cursor-pointer transition hover:bg-[#fafafa]">
                                            <td data-m="titulo">
                                                <button type="button" className="cursor-pointer text-left">
                                                    <span className="block font-semibold">{e.numero_entrada}</span>
                                                    <span className="block text-xs text-[#71717a]">{e.materia_prima || 'Sin material indicado'}</span>
                                                </button>
                                            </td>
                                            <td data-m="meta" className="text-[#52525b] tabular-nums">{fechaCorta(e.fecha_recepcion)}</td>
                                            <td data-m="meta"><Puntuacion valor={e.puntuacion_total} vacio="Sin puntuar" /></td>
                                            <td data-m="estado"><span className={claseEstado(e.dictamen)}>{e.dictamen ?? 'Sin dictamen'}</span></td>
                                            <td data-m="oculto"><Flecha /></td>
                                        </tr>
                                    )) : <tr><td colSpan={5} className="py-10! text-center text-[#71717a]">Este proveedor todavía no tiene envíos.</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}
            </div>

            <div className="barra-acciones sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 mt-6 flex items-center gap-3 rounded-md border border-[#e4e4e7] bg-white/95 px-5 py-3 backdrop-blur max-sm:[&>button]:min-h-11 max-sm:[&>button]:grow max-sm:[&>button]:justify-center lg:bottom-0 print:hidden">
                <p className="mr-auto text-xs text-[#71717a] max-sm:hidden">Solo es obligatorio el nombre.{proveedor && ' Si lo cambias, se cambia también en sus envíos.'}</p>
                <button type="button" onClick={onCerrar} className={btnSecundario}>Cancelar</button>
                <button type="button" onClick={guardar} disabled={guardando} className={btnPrimario}>{guardando ? 'Guardando…' : 'Guardar'}</button>
            </div>
        </>
    )
}
