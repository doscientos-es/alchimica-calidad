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
const cuerpo = 'divide-y divide-[#f4f4f5] [&_td]:px-5 [&_td]:py-2.5 [&_td]:align-middle'

const Nota = ({ valor }: { valor: number }) => <>{valor.toLocaleString('es-ES', { maximumFractionDigits: 1 })} <span className="text-[#71717a]">/ 40</span></>
const buscable = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Una fila por proveedor, tenga o no recepciones. */
export function ListaProveedores({ proveedores, onAbrir }: { proveedores: Proveedor[] | null; onAbrir: (id: string) => void }) {
    const [busqueda, setBusqueda] = useState('')
    const visibles = (proveedores ?? []).filter(p => buscable([p.nombre, p.referencia, p.contacto].join(' ')).includes(buscable(busqueda.trim())))
    return (
        <section className={'mt-6 lg:mt-0 ' + tarjeta}>
            <div className={franja}>
                <h2 className="text-[13px] font-semibold">Listado de proveedores</h2>
                <SearchField aria-label="Buscar proveedor" placeholder="Buscar nombre, referencia, contacto…" value={busqueda} onChange={setBusqueda} className="w-full sm:w-72" />
            </div>
            <div className="overflow-x-auto">
                <table className="tabla-movil w-full min-w-[760px] text-left text-[13px]">
                    <thead className={cabeza}>
                        <tr><th>Proveedor</th><th>Referencia</th><th className="text-right">Envíos</th><th className="text-right">Rechazados</th><th className="text-right">Puntuación media</th><th>Último envío</th><th></th></tr>
                    </thead>
                    <tbody className={cuerpo}>
                        {proveedores === null ? (
                            [0, 1, 2, 3].map(i => (
                                <tr key={i} aria-hidden="true">{[32, 16, 10, 10, 16, 16, 4].map((w, j) => <td key={j}><span className="block h-3.5 animate-pulse rounded bg-[#f4f4f5]" style={{ width: w * 4 }} /></td>)}</tr>
                            ))
                        ) : visibles.length ? visibles.map(p => (
                            <tr key={p.id} onClick={() => onAbrir(p.id)} className="cursor-pointer transition hover:bg-[#fafafa]">
                                <td data-m="titulo" className="font-semibold">
                                    <button type="button" className="cursor-pointer text-left">{p.nombre}</button>
                                </td>
                                <td data-m={p.referencia ? 'meta' : 'oculto'} className={p.referencia ? '' : 'text-[#71717a]'}>{p.referencia || '—'}</td>
                                <td data-m="meta" className="text-right tabular-nums">{p.recepciones}<span className="sm:hidden"> {p.recepciones === 1 ? 'envío' : 'envíos'}</span></td>
                                <td data-m={p.rechazadas ? 'meta' : 'oculto'} className={'text-right tabular-nums ' + (p.rechazadas ? 'font-medium text-[#b4231a]' : 'text-[#71717a]')}>{p.rechazadas}<span className="sm:hidden"> {p.rechazadas === 1 ? 'rechazado' : 'rechazados'}</span></td>
                                <td data-m="meta" className="text-right font-medium tabular-nums">{p.media === null ? <span className="font-normal text-[#71717a]">Sin valoraciones</span> : <Nota valor={p.media} />}</td>
                                <td data-m={p.ultima ? 'meta' : 'oculto'}>{fechaCorta(p.ultima)}</td>
                                <td data-m="oculto" className="text-right text-[#71717a]" aria-hidden="true">›</td>
                            </tr>
                        )) : (
                            <tr><td colSpan={7} className="py-12! text-center">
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
                            <h2 className="text-[13px] font-semibold">Historial de envíos</h2>
                            {envios && (
                                <p className="text-[13px] text-[#71717a]">
                                    Puntuación media: <strong className="font-semibold text-[#111111] tabular-nums">{media === null ? 'Sin valoraciones' : <Nota valor={media} />}</strong>
                                    {media !== null && <> · {notas.length} de {envios.length} {envios.length === 1 ? 'envío valorado' : 'envíos valorados'}</>}
                                </p>
                            )}
                        </div>
                        <div className="overflow-x-auto">
                            <table className="tabla-movil w-full min-w-[640px] text-left text-[13px]">
                                <thead className={cabeza}>
                                    <tr><th>Entrada</th><th>Fecha</th><th>Material</th><th className="text-right">Puntuación</th><th>Dictamen</th><th></th></tr>
                                </thead>
                                <tbody className={cuerpo}>
                                    {envios === null ? (
                                        <tr><td colSpan={6} className="text-[#71717a]">Cargando envíos…</td></tr>
                                    ) : envios.length ? envios.map(e => (
                                        <tr key={e.id} onClick={() => onEnvio(e.id)} className="cursor-pointer transition hover:bg-[#fafafa]">
                                            <td data-m="titulo" className="font-semibold"><button type="button" className="cursor-pointer text-left">{e.numero_entrada}</button></td>
                                            <td data-m="meta">{fechaCorta(e.fecha_recepcion)}</td>
                                            <td data-m="meta">{e.materia_prima || '—'}</td>
                                            <td data-m="meta" className="text-right font-medium tabular-nums">{e.puntuacion_total === null ? <span className="font-normal text-[#71717a]">Sin puntuar</span> : <Nota valor={e.puntuacion_total} />}</td>
                                            <td data-m="estado"><span className={claseEstado(e.dictamen)}>{e.dictamen ?? 'Sin dictamen'}</span></td>
                                            <td data-m="oculto" className="text-right text-[#71717a]" aria-hidden="true">›</td>
                                        </tr>
                                    )) : <tr><td colSpan={6} className="py-10! text-center text-[#71717a]">Este proveedor todavía no tiene envíos.</td></tr>}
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
