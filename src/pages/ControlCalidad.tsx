import { useEffect, useState } from 'react'
import Toast from '../components/Toast'
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { AutocompleteCombobox, ConfirmDialog, Input, SearchField, SelectField, TextareaField, TextField } from '@doscientos/ui'
import { supabase } from '../lib/auth'
import { claseEstado, fechaCorta, hoy, mensajeError, vacioANull, type ContextoApp } from '../lib/datos'
import { Segmentado } from '../components/Segmentado'
import { HistorialCalidad } from '../components/HistorialCalidad'

type Test = { id: string; name: string; unit: string; min: string; max: string; method: string }
type Product = { id: string; name: string; code: string; family: string; version: string; tests: Test[] }
type Batch = {
    id: string
    productId: string
    number: string
    date: string
    manufacturer: string
    operator: string
    results: Record<string, string>
    rechecks: Record<string, string>
    decision: string
    reviewer: string
    reviewDate: string
    notes: string
}
// No conformidad abierta a partir de un lote rechazado o bloqueado
// conforme: la NC tiene al menos una conformidad (área o Calidad).
// foto: resultados del lote cuando se dio la conformidad ({ especificación: [inicial, comprobación] }).
// La conformidad solo cubre esos resultados: si luego cambia o aparece uno que falla, ya no vale.
type NcLote = { id: string; numero: string; loteId: string; conforme: boolean; foto: Record<string, [number | null, number | null]> | null }
type Db = { products: Product[]; batches: Batch[]; ncs: NcLote[] }
type Tab = 'inicio' | 'productos' | 'lotes' | 'historial'
type Borrado = { tipo: 'producto' | 'lote'; id: string; nombre: string } | null

const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v))
/** Para buscar sin tener en cuenta mayúsculas ni acentos. */
const simple = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
const numeroONull = (v: string) => (v.trim() === '' ? null : Number(v))

/** Lee de Supabase productos, especificaciones, lotes y resultados, y los junta en una estructura cómoda. */
async function leerDb(): Promise<{ db: Db; error: string }> {
    if (!supabase) return { db: { products: [], batches: [], ncs: [] }, error: 'Falta la configuración de Supabase.' }
    const [p, e, l, r, nc] = await Promise.all([
        supabase.from('productos').select('*').order('nombre'),
        supabase.from('especificaciones').select('*').order('orden'),
        supabase.from('lotes').select('*').order('created_at', { ascending: false }),
        supabase.from('resultados_ensayo').select('*'),
        supabase.from('no_conformidades').select('id, numero, lote_id, area_fecha, calidad_fecha, resultados_conformidad').not('lote_id', 'is', null).order('created_at'),
    ])
    const fallo = p.error ?? e.error ?? l.error ?? r.error
    const products: Product[] = (p.data ?? []).map(x => ({
        id: x.id, name: x.nombre, code: texto(x.codigo), family: texto(x.familia), version: texto(x.version),
        tests: (e.data ?? []).filter(t => t.producto_id === x.id).map(t => ({
            id: t.id, name: t.nombre, unit: texto(t.unidad), min: texto(t.minimo), max: texto(t.maximo), method: texto(t.metodo),
        })),
    }))
    const batches: Batch[] = (l.data ?? []).map(x => {
        const results: Record<string, string> = {}
        const rechecks: Record<string, string> = {}
        for (const res of (r.data ?? []).filter(res => res.lote_id === x.id)) {
            if (res.valor_inicial !== null) results[res.especificacion_id] = String(res.valor_inicial)
            if (res.valor_comprobacion !== null) rechecks[res.especificacion_id] = String(res.valor_comprobacion)
        }
        return {
            id: x.id, productId: x.producto_id, number: x.numero, date: texto(x.fecha_fabricacion), manufacturer: texto(x.fabricante),
            operator: texto(x.tecnico), results, rechecks, decision: x.decision, reviewer: texto(x.responsable), reviewDate: texto(x.fecha_revision),
            notes: texto(x.observaciones),
        }
    })
    const ncs: NcLote[] = (nc.data ?? []).map(x => ({ id: x.id, numero: x.numero, loteId: x.lote_id, conforme: !!(x.area_fecha || x.calidad_fecha), foto: x.resultados_conformidad ?? null }))
    return { db: { products, batches, ncs }, error: fallo ? mensajeError(fallo) : '' }
}

export function ControlCalidad() {
    const { perfil } = useOutletContext<ContextoApp>()
    const esAdmin = perfil?.rol === 'admin'

    // Correo del usuario: responsable por defecto de la liberación
    const [miEmail, setMiEmail] = useState('')
    useEffect(() => {
        supabase?.auth.getUser().then(({ data }) => setMiEmail(data.user?.email ?? ''))
    }, [])
    const [params, setParams] = useSearchParams()
    const navigate = useNavigate()
    const [db, setDb] = useState<Db | null>(null)
    // La pestaña y la ficha abierta viven en la URL (?tab=lotes&lote=…), así
    // sobreviven a recargar la página y la cabecera puede mostrarlas.
    const tabUrl = params.get('tab')
    const tab: Tab = tabUrl === 'productos' || tabUrl === 'lotes' || tabUrl === 'historial' ? tabUrl : 'inicio'
    const setTab = (t: Tab) => setParams(t === 'inicio' ? {} : { tab: t })
    const [editProduct, setEditProduct] = useState<string | null>(null)
    const [productDraft, setProductDraft] = useState<Product | null>(null)
    const [editBatch, setEditBatch] = useState<string | null>(null)
    const [batchDraft, setBatchDraft] = useState<Batch | null>(null)
    const [search, setSearch] = useState('')
    const [error, setError] = useState('')
    const [aviso, setAviso] = useState('')
    // Errores junto al campo (borde rojo + mensaje)
    const [errorCampo, setErrorCampo] = useState<{ nombre?: string; numero?: string; producto?: string }>({})
    const [guardando, setGuardando] = useState(false)
    // Lo que se está escribiendo en el buscador de producto del lote (null = se ve el producto elegido)
    const [textoProducto, setTextoProducto] = useState<string | null>(null)
    const [borrado, setBorrado] = useState<Borrado>(null)
    const [confirmarSpecs, setConfirmarSpecs] = useState(false)

    const recargar = async () => {
        const r = await leerDb()
        setDb(r.db)
        if (r.error) setError(r.error)
        return r.db
    }

    useEffect(() => {
        leerDb().then(r => {
            setDb(r.db)
            if (r.error) setError(r.error)
        })
    }, [])

    // ---------- utilidades ----------
    const product = (id: string) => db?.products.find(p => p.id === id)

    const testState = (t: Test, v: string | undefined | null) =>
        v === undefined || v === null || v === ''
            ? 'Pendiente'
            : !Number.isFinite(Number(v)) || (t.min !== '' && Number(v) < Number(t.min)) || (t.max !== '' && Number(v) > Number(t.max))
                ? 'No conforme'
                : 'Conforme'

    const batchStatus = (b: Pick<Batch, 'productId' | 'results' | 'rechecks'> & { id?: string }) => {
        const p = product(b.productId)
        if (!p) return 'Sin producto'
        // Ensayos que impiden aprobar (sin rellenar, o fuera de rango sin comprobación buena)
        const problemas: Test[] = []
        let pending = false, nonconform = false, review = false
        for (const t of p.tests) {
            const initial = testState(t, b.results?.[t.id])
            if (initial === 'Pendiente') { pending = true; problemas.push(t); continue }
            if (initial === 'No conforme') {
                const check = testState(t, b.rechecks?.[t.id])
                if (check === 'Pendiente' || check === 'No conforme') { nonconform = true; problemas.push(t) }
                else review = true
            }
        }
        // Lote con una NC a la que ya se ha dado conformidad: se da por conforme, pero solo
        // si los ensayos con problemas siguen igual que cuando se dio (la foto de la NC).
        // Un resultado cambiado o nuevo que falla después ya no queda cubierto.
        const num = (v: string | number | null | undefined) => (v === undefined || v === null || v === '' ? null : Number(v))
        const cubierto = (n: NcLote) => !!n.foto && problemas.every(t => {
            const [fi, fc] = n.foto![t.id] ?? [null, null]
            return num(b.results?.[t.id]) === num(fi) && num(b.rechecks?.[t.id]) === num(fc)
        })
        if (b.id && db?.ncs.some(n => n.loteId === b.id && n.conforme && cubierto(n))) return 'Conforme'
        // Producto sin especificaciones: no hay ensayos con los que dar el lote por bueno
        if (!p.tests.length) return 'No conforme'
        return pending ? 'Incompleto' : nonconform ? 'No conforme' : review ? 'Revisión necesaria' : 'Conforme'
    }

    const pillClass = claseEstado

    const limpiarMensajes = () => { setError(''); setAviso(''); setErrorCampo({}) }

    // ---------- productos ----------
    const openProduct = (id: string | null, datos: Db | null = db) => {
        limpiarMensajes()
        const old = id ? datos?.products.find(p => p.id === id) : undefined
        setParams({ tab: 'productos', producto: old?.id ?? 'nuevo' }, { replace: params.has('producto') })
        setEditProduct(id ?? 'new')
        setProductDraft(old ? structuredClone(old) : { id: '', name: '', code: '', family: '', version: '', tests: [] })
    }

    const closeProduct = () => { limpiarMensajes(); setEditProduct(null); setProductDraft(null); setParams({ tab: 'productos' }) }

    const setTest = (i: number, k: keyof Test, v: string) =>
        setProductDraft(d => d && { ...d, tests: d.tests.map((t, j) => (j === i ? { ...t, [k]: v } : t)) })

    /** Valida el borrador; devuelve los ensayos limpios o null si hay un error. */
    const validarProducto = () => {
        if (!productDraft) return null
        if (!productDraft.name.trim()) { setError('Revisa los campos marcados.'); setErrorCampo({ nombre: 'Introduce el nombre del producto.' }); return null }
        const tests: Test[] = []
        for (const raw of productDraft.tests) {
            const t: Test = { id: raw.id, name: raw.name.trim(), unit: raw.unit.trim(), min: raw.min.trim(), max: raw.max.trim(), method: raw.method.trim() }
            if (!t.name) continue
            if (t.min === '' && t.max === '') { setError('En «' + t.name + '» indica al menos un valor mínimo o máximo de aceptación.'); return null }
            if (t.min !== '' && t.max !== '' && Number(t.min) > Number(t.max)) { setError('En «' + t.name + '» el mínimo (' + t.min + ') es mayor que el máximo (' + t.max + '). El mínimo debe ser menor o igual que el máximo.'); return null }
            tests.push(t)
        }
        return tests
    }

    const intentarGuardarProducto = () => {
        limpiarMensajes()
        const tests = validarProducto()
        if (!tests || !productDraft) return
        const old = editProduct && editProduct !== 'new' ? product(editProduct) : undefined
        const cambianLimites = old && db?.batches.some(b => b.productId === old.id) &&
            JSON.stringify(old.tests.map(t => [t.name, t.min, t.max, t.unit])) !== JSON.stringify(tests.map(t => [t.name, t.min, t.max, t.unit]))
        if (cambianLimites) setConfirmarSpecs(true)
        else guardarProducto()
    }

    const guardarProducto = async () => {
        setConfirmarSpecs(false)
        const tests = validarProducto()
        if (!supabase || !tests || !productDraft) return
        setGuardando(true)
        const fila = { nombre: productDraft.name.trim(), codigo: vacioANull(productDraft.code), familia: vacioANull(productDraft.family), version: vacioANull(productDraft.version) }
        const res = editProduct && editProduct !== 'new'
            ? await supabase.from('productos').update(fila).eq('id', editProduct).select('id').single()
            : await supabase.from('productos').insert(fila).select('id').single()
        if (res.error || !res.data) { setGuardando(false); setError(mensajeError(res.error)); return }
        const productoId = res.data.id as string

        // Especificaciones: se borran las quitadas y se guardan las demás en su orden
        const conId = tests.map(t => ({ ...t, id: t.id || crypto.randomUUID() }))
        let borrar = supabase.from('especificaciones').delete().eq('producto_id', productoId)
        if (conId.length) borrar = borrar.not('id', 'in', `(${conId.map(t => t.id).join(',')})`)
        const b = await borrar
        if (b.error) { setGuardando(false); setError(mensajeError(b.error)); return }
        if (conId.length) {
            const { error } = await supabase.from('especificaciones').upsert(conId.map((t, orden) => ({
                id: t.id, producto_id: productoId, nombre: t.name, unidad: vacioANull(t.unit), minimo: numeroONull(t.min), maximo: numeroONull(t.max), metodo: vacioANull(t.method), orden,
            })))
            if (error) { setGuardando(false); setError(mensajeError(error)); return }
        }
        setGuardando(false)
        await recargar()
        closeProduct()
        setAviso('Producto guardado correctamente.')
    }

    // ---------- lotes ----------
    const openBatch = (id: string | null, datos: Db | null = db) => {
        limpiarMensajes()
        if (!datos?.products.length) {
            setError('Primero crea un producto con sus especificaciones.')
            setTab('productos')
            return
        }
        const old = id ? datos.batches.find(x => x.id === id) : undefined
        setParams({ tab: 'lotes', lote: old?.id ?? 'nuevo' }, { replace: params.has('lote') })
        setEditBatch(id ?? 'new')
        setTextoProducto(null)
        setBatchDraft(
            old
                ? structuredClone(old)
                : {
                    id: '', productId: '', number: '', date: hoy(), manufacturer: '',
                    operator: '', results: {}, rechecks: {}, decision: 'Pendiente', reviewer: '', reviewDate: '', notes: '',
                },
        )
    }

    // «Nuevo lote» desde la cabecera de la app: /control-calidad?nuevo=lote
    // (Se sincroniza con la URL, que cambia aunque la página ya esté abierta)
    useEffect(() => {
        if (db && params.get('nuevo') === 'lote') {
            // oxlint-disable-next-line react/set-state-in-effect
            openBatch(null, db)
        }
    }, [db, params]) // eslint-disable-line react-hooks/exhaustive-deps

    // Al recargar (o con atrás/adelante) se vuelve a abrir la ficha que indica la URL
    const productoUrl = params.get('producto'), loteUrl = params.get('lote')
    useEffect(() => {
        if (!db) return
        const abierto = (actual: string | null, url: string) => actual === (url === 'nuevo' ? 'new' : url)
        // oxlint-disable-next-line react/set-state-in-effect
        if (tab === 'productos' && productoUrl && !abierto(editProduct, productoUrl)) openProduct(productoUrl === 'nuevo' ? null : productoUrl, db)
        else if (tab === 'productos' && !productoUrl && editProduct) { setEditProduct(null); setProductDraft(null) }
        if (tab === 'lotes' && loteUrl && !abierto(editBatch, loteUrl)) openBatch(loteUrl === 'nuevo' ? null : loteUrl, db)
        else if (tab === 'lotes' && !loteUrl && editBatch) { setEditBatch(null); setBatchDraft(null) }
    // Solo reacciona a cambios de la URL (y a la primera carga), no a recargas de datos:
    // si reaccionara a «db», al guardar se volvía a abrir la ficha antes de que la URL cambiase.
    }, [!!db, tab, productoUrl, loteUrl]) // eslint-disable-line react-hooks/exhaustive-deps

    const closeBatch = () => { limpiarMensajes(); setEditBatch(null); setBatchDraft(null); setParams({ tab: 'lotes' }) }

    const setBatchField = (k: keyof Batch) => (v: string) => setBatchDraft(b => b && { ...b, [k]: v })
    // Al elegir una decisión se rellena responsable (tu correo) y fecha (hoy), editables
    const cambiarDecision = (d: string) => setBatchDraft(b => b && (d === 'Pendiente'
        ? { ...b, decision: d, reviewer: '', reviewDate: '' }
        : { ...b, decision: d, reviewer: b.reviewer || miEmail, reviewDate: b.reviewDate || hoy() }))

    const guardarLote = async () => {
        if (!supabase || !batchDraft || !db) return
        limpiarMensajes()
        const number = batchDraft.number.trim()
        if (!number || !batchDraft.productId) {
            setError('Revisa los campos marcados.')
            setErrorCampo({
                producto: batchDraft.productId ? undefined : 'Elige un producto de la lista.',
                numero: number ? undefined : 'Introduce el número de lote.',
            })
            return
        }
        if (db.batches.some(x => x.number.toLowerCase() === number.toLowerCase() && x.productId === batchDraft.productId && x.id !== batchDraft.id)) {
            setError('Ya existe ese número de lote para el producto.')
            return
        }
        const status = batchStatus(batchDraft)
        if (batchDraft.decision === 'Aprobado' && status !== 'Conforme' && status !== 'Revisión necesaria') {
            setError('No se puede aprobar: existen ensayos incompletos o sin comprobación conforme.')
            return
        }
        if (batchDraft.decision === 'Aprobado' && status === 'Revisión necesaria' && !batchDraft.notes.trim()) {
            setError('Indica en observaciones la justificación de aceptación tras el ensayo de comprobación.')
            return
        }
        setGuardando(true)
        const fila = {
            producto_id: batchDraft.productId, numero: number, fecha_fabricacion: vacioANull(batchDraft.date), fabricante: vacioANull(batchDraft.manufacturer),
            tecnico: vacioANull(batchDraft.operator), decision: batchDraft.decision, observaciones: vacioANull(batchDraft.notes),
            // Si se deja vacío, se pone tu correo y la fecha de hoy
            responsable: batchDraft.decision === 'Pendiente' ? null : (batchDraft.reviewer.trim() || miEmail || null),
            fecha_revision: batchDraft.decision === 'Pendiente' ? null : (batchDraft.reviewDate || hoy()),
        }
        const res = batchDraft.id
            ? await supabase.from('lotes').update(fila).eq('id', batchDraft.id).select('id').single()
            : await supabase.from('lotes').insert(fila).select('id').single()
        if (res.error || !res.data) { setGuardando(false); setError(mensajeError(res.error)); return }
        const loteId = res.data.id as string

        // Resultados: uno por ensayo con algún valor; los vacíos se borran
        const tests = product(batchDraft.productId)?.tests ?? []
        const conValor = tests.filter(t => (batchDraft.results[t.id] ?? '') !== '' || (batchDraft.rechecks[t.id] ?? '') !== '')
        const vacios = tests.filter(t => !conValor.includes(t)).map(t => t.id)
        if (conValor.length) {
            const { error } = await supabase.from('resultados_ensayo').upsert(conValor.map(t => {
                const v = batchDraft.results[t.id] ?? ''
                const c = batchDraft.rechecks[t.id] ?? ''
                return { lote_id: loteId, especificacion_id: t.id, valor_inicial: numeroONull(v), valor_comprobacion: testState(t, v) === 'No conforme' ? numeroONull(c) : null }
            }), { onConflict: 'lote_id,especificacion_id' })
            if (error) { setGuardando(false); setError(mensajeError(error)); return }
        }
        if (vacios.length) await supabase.from('resultados_ensayo').delete().eq('lote_id', loteId).in('especificacion_id', vacios)

        // Rechazado o Bloqueado sin NC todavía: se abre una ficha de no conformidad nueva, ligada al lote y su producto
        if (batchDraft.decision === 'Rechazado' || batchDraft.decision === 'Bloqueado') {
            const { data: existentes } = await supabase.from('no_conformidades').select('id').eq('lote_id', loteId).limit(1)
            if (existentes?.length) {
                // Si se ha cambiado el producto del lote, la NC sigue al producto correcto
                await supabase.from('no_conformidades').update({ producto_id: batchDraft.productId }).eq('lote_id', loteId)
            } else {
                const prod = product(batchDraft.productId)
                const fallidos = tests.filter(t => testState(t, batchDraft.results[t.id] ?? '') === 'No conforme' && testState(t, batchDraft.rechecks[t.id] ?? '') !== 'Conforme')
                    .map(t => `${t.name}: ${batchDraft.results[t.id]}${t.unit ? ' ' + t.unit : ''} (límites ${t.min || '—'} – ${t.max || '—'})`)
                const descripcion = [
                    `Lote ${number} de ${prod?.name ?? 'producto'}${prod?.code ? ' (' + prod.code + ')' : ''} ${batchDraft.decision.toLowerCase()} en control de calidad.`,
                    fallidos.length ? 'Ensayos no conformes:\n- ' + fallidos.join('\n- ') : '',
                    batchDraft.notes.trim() ? 'Observaciones del lote: ' + batchDraft.notes.trim() : '',
                ].filter(Boolean).join('\n\n')
                setGuardando(false)
                navigate(`/no-conformidad?lote=${loteId}`, { state: { descripcion } })
                return
            }
        }

        setGuardando(false)
        const num = batchDraft.number.trim()
        closeBatch()
        await recargar()
        setAviso(`Lote ${num} guardado correctamente.`)
    }

    const eliminar = async () => {
        if (!supabase || !borrado) return
        const { error } = await supabase.from(borrado.tipo === 'producto' ? 'productos' : 'lotes').delete().eq('id', borrado.id)
        const tipo = borrado.tipo
        setBorrado(null)
        if (error) { setError(mensajeError(error)); return }
        if (tipo === 'producto') closeProduct(); else closeBatch()
        await recargar()
    }

    const printBatch = () => {
        const saved = db?.batches.find(x => x.id === editBatch)
        const sp = saved && product(saved.productId)
        if (!saved || !sp) return
        const esc = (x: unknown) => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
        const rows = sp.tests.map(t => {
            const v = saved.results[t.id] ?? '', c = saved.rechecks[t.id] ?? ''
            return '<tr><td>' + esc(t.name) + '</td><td>' + esc(t.min || '—') + '</td><td>' + esc(t.max || '—') + '</td><td>' + esc(v === '' ? '—' : v) + '</td><td>' + esc(testState(t, v)) + '</td><td>' + esc(c === '' ? '—' : c) + '</td><td>' + esc(c === '' ? '—' : testState(t, c)) + '</td><td>' + esc(t.unit) + '</td></tr>'
        }).join('')
        const w = window.open('', '_blank')
        if (!w) { setError('Permite ventanas emergentes para imprimir.'); return }
        // La ficha se abre en una ventana aparte sin Tailwind, por eso lleva su propio CSS.
        w.document.write('<html><head><title>Control lote ' + esc(saved.number) + '</title><style>body{font:14px Arial;padding:30px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #999;padding:8px;text-align:left}h1{color:#111111}</style></head><body><h1>ALCHIBESA · Control de calidad</h1><h2>' + esc(sp.name) + ' · Lote ' + esc(saved.number) + '</h2><p>Fabricación: ' + esc(fechaCorta(saved.date)) + ' | Fabricante: ' + esc(saved.manufacturer) + ' | Técnico: ' + esc(saved.operator) + '</p><p>Versión de especificación: ' + esc(sp.version || '—') + '</p><table><tr><th>Ensayo</th><th>Mín.</th><th>Máx.</th><th>Inicial</th><th>Estado inicial</th><th>Comprobación</th><th>Estado comprobación</th><th>Unidad</th></tr>' + rows + '</table><p><b>Evaluación:</b> ' + esc(batchStatus(saved)) + ' | <b>Decisión:</b> ' + esc(saved.decision) + '</p><p><b>Responsable:</b> ' + esc(saved.reviewer || '—') + ' | <b>Fecha:</b> ' + esc(fechaCorta(saved.reviewDate)) + '</p><p><b>Observaciones:</b> ' + esc(saved.notes) + '</p></body></html>')
        w.document.close()
        w.focus()
        setTimeout(() => w.print(), 250)
    }

    // ---------- informes ----------
    const exportCSV = () => {
        if (!db) return
        const lines: unknown[][] = [['Lote', 'Producto', 'Fecha', 'Fabricante', 'Técnico', 'Ensayo', 'Unidad', 'Mínimo', 'Máximo', 'Método', 'Resultado inicial', 'Evaluación inicial', 'Ensayo de comprobación', 'Evaluación comprobación', 'Evaluación lote', 'Decisión liberación', 'Responsable', 'Fecha revisión', 'Observaciones']]
        db.batches.forEach(b => {
            const p = product(b.productId)
            ;(p?.tests || []).forEach(t => {
                const v = b.results[t.id] ?? '', c = b.rechecks[t.id] ?? ''
                lines.push([b.number, p!.name, b.date, b.manufacturer, b.operator, t.name, t.unit, t.min, t.max, t.method, v, testState(t, v), c, c === '' ? '—' : testState(t, c), batchStatus(b), b.decision, b.reviewer, b.reviewDate, b.notes])
            })
        })
        const csv = '﻿' + lines.map(a => a.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n')
        const a = document.createElement('a')
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
        a.href = url
        a.download = 'alchibesa_ensayos_' + hoy() + '.csv'
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    // ---------- datos para pintar ----------
    const counts: Record<string, number> = {}
    db?.batches.forEach(b => {
        const s = batchStatus(b)
        counts[s] = (counts[s] || 0) + 1
    })
    const batchProduct = batchDraft ? product(batchDraft.productId) : undefined
    const buscado = simple(textoProducto ?? '')
    // Con el producto ya elegido se ven todos, para poder cambiarlo; se filtra al escribir otra cosa
    const productosVisibles = (db?.products ?? []).filter(p => !buscado || buscado === simple(batchProduct?.name ?? '') || simple(p.name).includes(buscado))
    const savedBatch = db?.batches.find(x => x.id === batchDraft?.id)
    const btnPrimario = 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-[#111111] px-3 py-1.5 text-[13px] font-medium text-white transition hover:bg-[#e1251b] disabled:cursor-default disabled:opacity-50 print:hidden'
    const btnSecundario = 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-[#e4e4e7] bg-white px-3 py-1.5 text-[13px] font-medium text-[#111111] transition hover:border-[#111111] print:hidden'
    const btnMini = 'inline-flex cursor-pointer items-center rounded-md border border-[#e4e4e7] bg-white px-3 py-1.5 text-xs font-medium text-[#111111] transition hover:border-[#111111]'
    const btnMiniPeligro = 'inline-flex cursor-pointer items-center rounded-md border border-[#e4e4e7] bg-white px-3 py-1.5 text-xs font-medium text-[#e1251b] transition hover:border-[#e1251b] hover:bg-[#fde9e8]'
    const tarjeta = 'mb-6 rounded-md border border-[#e4e4e7] bg-white p-5 print:border-0'
    const tabla = 'w-full border-collapse text-left text-[13px] [&_:is(th,td)]:border-b [&_:is(th,td)]:border-[#f4f4f5] [&_:is(th,td)]:px-4 [&_:is(th,td)]:py-3 [&_:is(th,td)]:align-middle [&_th]:bg-[#fafafa] [&_th]:text-xs [&_th]:font-semibold [&_th]:tracking-wide [&_th]:text-[#71717a] [&_th]:uppercase'
    const fichaProducto = tab === 'productos' && !!editProduct && !!productDraft
    const fichaLote = tab === 'lotes' && !!editBatch && !!batchDraft
    const pestaña = (t: Tab) => 'cursor-pointer rounded-md px-2 py-2 text-[13px] font-medium transition max-sm:whitespace-nowrap sm:rounded-none sm:border-b-2 sm:px-3 sm:pt-0 sm:pb-2.5 ' + (tab === t ? 'bg-white text-[#111111] shadow-sm sm:border-[#e1251b] sm:bg-transparent sm:text-[#e1251b] sm:shadow-none' : 'text-[#71717a] sm:border-transparent hover:text-[#111111]')
    const mas = <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>

    return (
        <div className="w-full">
            {fichaProducto || fichaLote ? (
                <div className="print:hidden">
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="text-lg font-semibold tracking-tight">{fichaProducto ? (editProduct === 'new' ? 'Nuevo producto' : productDraft?.name || 'Producto') : (editBatch === 'new' ? 'Nuevo lote' : 'Lote ' + (savedBatch?.number ?? ''))}</h1>
                        {fichaLote && batchDraft && <span className={claseEstado(batchDraft.decision || 'Pendiente')}>{batchDraft.decision || 'Pendiente'}</span>}
                    </div>
                </div>
            ) : (
                <h1 className="sr-only">Control de Calidad</h1>
            )}

            <div className={(fichaProducto || fichaLote ? 'mt-6 ' : '') + 'print:m-0'}>
                <nav className={(fichaProducto || fichaLote ? 'hidden ' : '') + 'mb-5 grid grid-cols-4 gap-1 rounded-lg bg-[#e9e9ec] p-1 sm:mb-8 sm:flex sm:gap-2 sm:rounded-none sm:border-b sm:border-[#e4e4e7] sm:bg-transparent sm:p-0 print:hidden'}>
                    <button type="button" className={pestaña('inicio')} onClick={() => setTab('inicio')}>Resumen</button>
                    <button type="button" className={pestaña('productos')} onClick={() => setTab('productos')}><span className="sm:hidden">Productos</span><span className="hidden sm:inline">Productos y especificaciones</span></button>
                    <button type="button" className={pestaña('lotes')} onClick={() => setTab('lotes')}><span className="sm:hidden">Lotes</span><span className="hidden sm:inline">Lotes y ensayos</span></button>
                    <button type="button" className={pestaña('historial')} onClick={() => setTab('historial')}>Historial</button>
                    {fichaLote && editBatch && editBatch !== 'new' && (
                        <button type="button" className={btnSecundario + ' mb-2 ml-auto self-center max-sm:hidden'}
                            onClick={() => { limpiarMensajes(); setEditBatch(null); setBatchDraft(null); setParams({ tab: 'historial', lote: editBatch }) }}>
                            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></svg>
                            Historial del lote
                        </button>
                    )}
                </nav>

                {/* ---------- HISTORIAL ---------- */}
                {tab === 'historial' && (
                    <HistorialCalidad lote={loteUrl ? { id: loteUrl } : null}
                        onQuitarLote={() => setParams({ tab: 'historial' })} />
                )}

                {!db && tab !== 'historial' && <div className="space-y-3" aria-label="Cargando datos">{[0, 1, 2].map(i => <div key={i} className="h-12 animate-pulse rounded-md bg-white" />)}</div>}

                {/* ---------- RESUMEN ---------- */}
                {db && tab === 'inicio' && (
                    <section>
                        <div className="grid grid-cols-2 gap-3 sm:hidden">
                            <div className="rounded-lg border border-[#e4e4e7] bg-white p-4">
                                <div className="flex items-center gap-2 text-[12px] font-medium text-[#71717a]">
                                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md" style={{ background: '#1111111a', color: '#111111' }}><svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" /></svg></span>
                                    <span className="leading-tight">Productos</span>
                                </div>
                                <strong className="mt-3 block text-[28px] leading-none font-semibold text-[#111111] tabular-nums">{db.products.length}</strong>
                            </div>
                            <div className="rounded-lg border border-[#e4e4e7] bg-white p-4">
                                <div className="flex items-center gap-2 text-[12px] font-medium text-[#71717a]">
                                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md" style={{ background: '#52525b1a', color: '#52525b' }}><svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg></span>
                                    <span className="leading-tight">Lotes registrados</span>
                                </div>
                                <strong className="mt-3 block text-[28px] leading-none font-semibold text-[#111111] tabular-nums">{db.batches.length}</strong>
                            </div>
                            <div className="rounded-lg border border-[#e4e4e7] bg-white p-4">
                                <div className="flex items-center gap-2 text-[12px] font-medium text-[#71717a]">
                                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md" style={{ background: '#2f9e5b1a', color: '#2f9e5b' }}><svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg></span>
                                    <span className="leading-tight">Lotes conformes</span>
                                </div>
                                <strong className="mt-3 block text-[28px] leading-none font-semibold text-[#111111] tabular-nums">{counts['Conforme'] || 0}</strong>
                            </div>
                            <div className="rounded-lg border border-[#e4e4e7] bg-white p-4">
                                <div className="flex items-center gap-2 text-[12px] font-medium text-[#71717a]">
                                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md" style={{ background: '#e1251b1a', color: '#e1251b' }}><svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12" /></svg></span>
                                    <span className="leading-tight">Lotes no conformes</span>
                                </div>
                                <strong className="mt-3 block text-[28px] leading-none font-semibold text-[#111111] tabular-nums">{counts['No conforme'] || 0}</strong>
                            </div>
                        </div>
                        <div className="mt-4 rounded-lg border border-[#e4e4e7] bg-white p-4 sm:hidden">
                            <h2 className="text-[13px] font-semibold">Flujo de trabajo</h2>
                            <ol className="mt-4 space-y-3">
                                {["Crear el producto y sus especificaciones","Registrar el lote","Introducir los ensayos","Revisar y decidir la liberación","Imprimir o exportar el informe"].map((p, i) => (
                                    <li key={p} className="flex items-center gap-3">
                                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#111111] text-xs font-semibold text-white">{i + 1}</span>
                                        <span className="text-[13px] leading-snug">{p}</span>
                                    </li>
                                ))}
                            </ol>
                            <p className="mt-5 rounded-md bg-[#fafafa] p-3 text-xs leading-relaxed text-[#71717a]">La evaluación de ensayos es automática, pero la liberación del lote requiere decisión humana y queda registrada a nombre de quien la toma. Las especificaciones deben introducirse desde fichas y procedimientos validados.</p>
                        </div>

                        {/* Escritorio: diseño original */}
                        <div className="hidden grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-6 gap-y-5 sm:grid">
                            <div className="rounded-md border border-[#e4e4e7] bg-white p-5 text-[13px] font-medium text-[#71717a]">Productos<strong className="mt-2 block text-2xl font-semibold text-[#111111]">{db.products.length}</strong></div>
                            <div className="rounded-md border border-[#e4e4e7] bg-white p-5 text-[13px] font-medium text-[#71717a]">Lotes registrados<strong className="mt-2 block text-2xl font-semibold text-[#111111]">{db.batches.length}</strong></div>
                            <div className="rounded-md border border-[#e4e4e7] bg-white p-5 text-[13px] font-medium text-[#71717a]">Lotes conformes<strong className="mt-2 block text-2xl font-semibold text-[#111111]">{counts['Conforme'] || 0}</strong></div>
                            <div className="rounded-md border border-[#e4e4e7] bg-white p-5 text-[13px] font-medium text-[#71717a]">Lotes no conformes<strong className="mt-2 block text-2xl font-semibold text-[#111111]">{counts['No conforme'] || 0}</strong></div>
                        </div>
                        <div className={'mt-6 hidden sm:block ' + tarjeta}>
                            <h2 className="mb-4 text-[13px] font-semibold">Flujo de trabajo</h2>
                            <p className="text-[13px]">1. Crear producto y sus especificaciones. &nbsp; 2. Registrar lote. &nbsp; 3. Introducir ensayos. &nbsp; 4. Revisar y decidir la liberación. &nbsp; 5. Imprimir o exportar el informe.</p>
                            <p className="mt-3 text-xs text-[#71717a]">La evaluación de ensayos es automática, pero la liberación del lote requiere decisión humana y queda registrada a nombre de quien la toma. Las especificaciones deben introducirse desde fichas y procedimientos validados.</p>
                        </div>
                    </section>
                )}

                {/* ---------- PRODUCTOS ---------- */}
                {db && tab === 'productos' && (
                    <section>
                        {/* Móvil: lista de productos */}
                        {!fichaProducto && (
                            <div className="sm:hidden">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-[13px] text-[#71717a]">{db.products.length} {db.products.length === 1 ? 'producto' : 'productos'}</p>
                                    <button type="button" onClick={() => openProduct(null)} className="flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#111111] px-4 text-[13px] font-semibold text-white">{mas}Nuevo producto</button>
                                </div>
                                {db.products.length ? (
                                    <ul className="mt-4 divide-y divide-[#f4f4f5] overflow-hidden rounded-xl border border-[#e4e4e7] bg-white">
                                        {db.products.map(p => (
                                            <li key={p.id}>
                                                <button type="button" onClick={() => openProduct(p.id)} className="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left active:bg-[#fafafa]">
                                                    <div className="min-w-0 flex-1">
                                                        <p className="truncate text-[15px] font-semibold">{p.name}</p>
                                                        <p className="mt-0.5 truncate text-xs text-[#71717a]">{[p.code, p.family, p.tests.length + ' parámetros', p.version && 'v. ' + p.version].filter(Boolean).join(' · ')}</p>
                                                    </div>
                                                    <svg className="size-4 shrink-0 text-[#d4d4d8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                ) : <p className="mt-10 text-center text-[13px] text-[#71717a]">Sin productos. Crea el primero con «Nuevo producto».</p>}
                            </div>
                        )}

                        {!fichaProducto && <div className={'max-sm:hidden ' + tarjeta}>
                            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                                <h2 className="text-[13px] font-semibold">Catálogo de productos</h2>
                                <button type="button" className={btnPrimario} onClick={() => openProduct(null)}>{mas}Nuevo producto</button>
                            </div>
                            <div className="overflow-x-auto">
                                <table className={tabla}>
                                    <thead>
                                        <tr><th>Producto</th><th>Familia</th><th>Parámetros</th><th>Versión especificación</th><th>Acciones</th></tr>
                                    </thead>
                                    <tbody>
                                        {db.products.length ? db.products.map(p => (
                                            <tr key={p.id}>
                                                <td data-m="titulo"><div className="font-semibold">{p.name}</div>{p.code && <div className="mt-0.5 text-xs text-[#71717a]">{p.code}</div>}</td>
                                                <td data-m="meta">{p.family || '—'}</td>
                                                <td data-m="meta" className="tabular-nums">{p.tests.length}<span className="sm:hidden"> parámetros</span></td>
                                                <td data-m="meta">{p.version ? <><span className="sm:hidden">v. </span>{p.version}</> : '—'}</td>
                                                <td data-m="acciones">
                                                    <div className="flex items-center gap-2">
                                                        <button type="button" className={btnMini} onClick={() => openProduct(p.id)}>Editar</button>
                                                        {esAdmin && (
                                                            <button type="button" className={btnMiniPeligro} onClick={() => db.batches.some(b => b.productId === p.id)
                                                                ? setError('No se puede eliminar «' + p.name + '»: tiene lotes asociados.')
                                                                : setBorrado({ tipo: 'producto', id: p.id, nombre: p.name })}>Eliminar</button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        )) : (
                                            <tr><td colSpan={5} className="py-8! text-center text-[#71717a]">Sin productos. Crea el primero con «Nuevo producto».</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>}

                        {editProduct && productDraft && (
                            <div className={tarjeta}>
                                <h2 className="mb-6 text-[13px] font-semibold">Datos del producto</h2>
                                <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-6 gap-y-5">
                                    <TextField label="Nombre del producto" placeholder="Ej.: Poliurea 2K proyectable" required value={productDraft.name} errorMessage={errorCampo.nombre} onChange={v => { setErrorCampo(e => ({ ...e, nombre: undefined })); setProductDraft({ ...productDraft, name: v }) }} />
                                    <TextField label="Código" placeholder="Ej.: REF-2040" value={productDraft.code} onChange={v => setProductDraft({ ...productDraft, code: v })} />
                                    <TextField label="Familia / tecnología" placeholder="PU 1K, poliurea 2K, epoxi…" value={productDraft.family} onChange={v => setProductDraft({ ...productDraft, family: v })} />
                                    <TextField label="Versión especificación" placeholder="Ej. 2026-01" value={productDraft.version} onChange={v => setProductDraft({ ...productDraft, version: v })} />
                                </div>
                                <h3 className="mt-7 mb-2 text-[13px] font-semibold">Parámetros y límites de aceptación</h3>
                                <p className="mb-4 text-xs text-[#71717a]">Deja mínimo o máximo vacío cuando no corresponda. Cada parámetro debe tener al menos un límite para evaluarse.</p>
                                {/* Móvil: un bloque por parámetro */}
                                <div className="space-y-3 sm:hidden">
                                    {productDraft.tests.length ? productDraft.tests.map((t, i) => (
                                        <div key={t.id || 'nuevo-' + i} className="rounded-lg border border-[#e4e4e7] bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                                            <div className="mb-2 flex items-center justify-between">
                                                <span className="text-xs font-semibold tracking-wide text-[#71717a] uppercase">Parámetro {i + 1}</span>
                                                <button type="button" aria-label={`Quitar ensayo ${i + 1}`} className="-mr-1 flex size-8 cursor-pointer items-center justify-center rounded-md text-[#71717a] active:bg-[#fde9e8] active:text-[#e1251b]"
                                                    onClick={() => setProductDraft({ ...productDraft, tests: productDraft.tests.filter((_, j) => j !== i) })}>
                                                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /></svg>
                                                </button>
                                            </div>
                                            <div className="grid grid-cols-2 gap-2">
                                                <div className="col-span-2"><label className="block"><span className="mb-1 block text-xs text-[#71717a]">Ensayo</span><Input placeholder="Ej.: Viscosidad" value={t.name} onChange={e => setTest(i, 'name', e.target.value)} /></label></div>
                                                <label className="block"><span className="mb-1 block text-xs text-[#71717a]">Mínimo</span><Input placeholder="Sin mínimo" type="number" inputMode="decimal" step="any" value={t.min} onChange={e => setTest(i, 'min', e.target.value)} /></label>
                                                <label className="block"><span className="mb-1 block text-xs text-[#71717a]">Máximo</span><Input placeholder="Sin máximo" type="number" inputMode="decimal" step="any" value={t.max} onChange={e => setTest(i, 'max', e.target.value)} /></label>
                                                <label className="block"><span className="mb-1 block text-xs text-[#71717a]">Unidad</span><Input placeholder="Ej.: mPa·s" value={t.unit} onChange={e => setTest(i, 'unit', e.target.value)} /></label>
                                                <label className="block"><span className="mb-1 block text-xs text-[#71717a]">Método</span><Input placeholder="Ej.: ISO 2555" value={t.method} onChange={e => setTest(i, 'method', e.target.value)} /></label>
                                            </div>
                                        </div>
                                    )) : (
                                        <p className="rounded-lg border border-dashed border-[#d4d4d8] px-4 py-6 text-center text-[13px] text-[#71717a]">Sin parámetros todavía.</p>
                                    )}
                                </div>
                                <div className="overflow-x-auto max-sm:hidden">
                                    <table className={tabla + ' min-w-[720px]'}>
                                        <thead>
                                            <tr><th>Ensayo</th><th>Unidad</th><th>Mín.</th><th>Máx.</th><th>Método</th><th></th></tr>
                                        </thead>
                                        <tbody>
                                            {productDraft.tests.length ? productDraft.tests.map((t, i) => (
                                                <tr key={t.id || 'nuevo-' + i}>
                                                    <td><Input aria-label={`Nombre del ensayo ${i + 1}`} placeholder="Ej.: Viscosidad" value={t.name} onChange={e => setTest(i, 'name', e.target.value)} /></td>
                                                    <td><Input aria-label={`Unidad del ensayo ${i + 1}`} placeholder="Ej.: mPa·s" value={t.unit} onChange={e => setTest(i, 'unit', e.target.value)} /></td>
                                                    <td><Input aria-label={`Mínimo del ensayo ${i + 1}`} placeholder="Sin mínimo" type="number" step="any" value={t.min} onChange={e => setTest(i, 'min', e.target.value)} /></td>
                                                    <td><Input aria-label={`Máximo del ensayo ${i + 1}`} placeholder="Sin máximo" type="number" step="any" value={t.max} onChange={e => setTest(i, 'max', e.target.value)} /></td>
                                                    <td><Input aria-label={`Método del ensayo ${i + 1}`} placeholder="Ej.: ISO 2555" value={t.method} onChange={e => setTest(i, 'method', e.target.value)} /></td>
                                                    <td className="text-right">
                                                        <button type="button" aria-label={`Quitar ensayo ${i + 1}`} className="cursor-pointer rounded-md p-1.5 text-[#71717a] transition hover:bg-[#fde9e8] hover:text-[#e1251b]"
                                                            onClick={() => setProductDraft({ ...productDraft, tests: productDraft.tests.filter((_, j) => j !== i) })}>
                                                            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
                                                        </button>
                                                    </td>
                                                </tr>
                                            )) : (
                                                <tr><td colSpan={6} className="text-[#71717a]">Sin parámetros todavía.</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                                <button type="button" className={btnSecundario + ' mt-4 max-sm:w-full max-sm:border-dashed max-sm:py-2.5'} onClick={() => setProductDraft({ ...productDraft, tests: [...productDraft.tests, { id: '', name: '', unit: '', min: '', max: '', method: '' }] })}>{mas}Añadir parámetro</button>
                                <div className="barra-acciones max-sm:[&>button]:min-h-11 max-sm:[&>button]:grow max-sm:[&>button]:basis-[calc(50%-0.375rem)] max-sm:[&>button]:justify-center max-sm:[&>button]:text-[14px] max-sm:[&>button]:mr-0 sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0 z-10 -mx-5 -mb-5 mt-6 flex flex-wrap items-center gap-3 rounded-b-md border-t border-[#e4e4e7] bg-white/95 px-5 py-3 backdrop-blur print:hidden">
                                    <p className="mr-auto max-sm:hidden text-xs text-[#71717a]">Solo es obligatorio el nombre del producto.</p>
                                    {esAdmin && editProduct && editProduct !== 'new' && (
                                        <button type="button" className={btnMiniPeligro + ' mr-auto sm:hidden'} onClick={() => {
                                            const id = editProduct, nombre = productDraft.name || 'este producto'
                                            if (db.batches.some(b => b.productId === id)) setError('No se puede eliminar «' + nombre + '»: tiene lotes asociados.')
                                            else setBorrado({ tipo: 'producto', id, nombre })
                                        }}>Eliminar</button>
                                    )}
                                    <button type="button" className={btnSecundario} onClick={closeProduct}>Cancelar</button>
                                    <button type="button" className={btnPrimario} disabled={guardando} onClick={intentarGuardarProducto}>{guardando ? 'Guardando…' : <>Guardar<span className="max-sm:hidden"> producto</span></>}</button>
                                </div>
                            </div>
                        )}
                    </section>
                )}

                {/* ---------- LOTES ---------- */}
                {db && tab === 'lotes' && (
                    <section>
                        {/* Móvil: lista de lotes */}
                        {!fichaLote && (
                            <div className="sm:hidden">
                                <div className="flex items-center gap-2">
                                    <SearchField aria-label="Buscar lote" placeholder="Buscar lote o producto…" value={search} onChange={setSearch} className="min-w-0 flex-1" />
                                    <button type="button" onClick={exportCSV} disabled={!db.batches.length} aria-label="Exportar ensayos para Excel (CSV)" className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#e4e4e7] bg-white text-[#111111] disabled:opacity-40">
                                        <svg className="size-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>
                                    </button>
                                    <button type="button" onClick={() => openBatch(null)} aria-label="Nuevo lote" className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#111111] text-white">
                                        <svg className="size-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                                    </button>
                                </div>
                                {(() => {
                                    const lista = db.batches.slice().reverse().filter(b => (b.number + (product(b.productId)?.name || '') + b.date + batchStatus(b) + b.decision).toLowerCase().includes(search.toLowerCase()))
                                    if (!lista.length) return <p className="mt-10 text-center text-[13px] text-[#71717a]">{db.batches.length ? 'Ningún lote coincide con la búsqueda.' : 'Sin lotes registrados.'}</p>
                                    return (
                                        <ul className="mt-4 divide-y divide-[#f4f4f5] overflow-hidden rounded-xl border border-[#e4e4e7] bg-white">
                                            {lista.map(b => {
                                                const status = batchStatus(b)
                                                const punto = status === 'Conforme' ? 'bg-[#2f9e5b]' : status === 'No conforme' ? 'bg-[#e1251b]' : 'bg-[#e0a33a]'
                                                return (
                                                    <li key={b.id}>
                                                        <button type="button" onClick={() => openBatch(b.id)} className="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left active:bg-[#fafafa]">
                                                            <div className="min-w-0 flex-1">
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <p className="truncate text-[15px] font-semibold">{b.number}</p>
                                                                    <span className={pillClass(b.decision)}>{b.decision}</span>
                                                                </div>
                                                                <p className="mt-0.5 truncate text-[13px] text-[#52525b]">{product(b.productId)?.name || 'Producto eliminado'}</p>
                                                                <p className="mt-1 flex items-center gap-1.5 text-xs text-[#71717a]">
                                                                    <span className="tabular-nums">{fechaCorta(b.date)}</span>
                                                                    <span className="text-[#d4d4d8]">·</span>
                                                                    <span className={'size-1.5 rounded-full ' + punto} />
                                                                    <span className="truncate">{status}</span>
                                                                </p>
                                                            </div>
                                                            <svg className="size-4 shrink-0 text-[#d4d4d8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
                                                        </button>
                                                    </li>
                                                )
                                            })}
                                        </ul>
                                    )
                                })()}
                            </div>
                        )}

                        {!fichaLote && <div className={'max-sm:hidden ' + tarjeta}>
                            <div className="mb-6 flex flex-wrap items-center gap-3">
                                <h2 className="mr-auto text-[13px] font-semibold">Registro de lotes</h2>
                                <SearchField aria-label="Buscar lote" placeholder="Buscar lote o producto…" value={search} onChange={setSearch} className="w-full sm:w-72" />
                                <button type="button" className={btnPrimario} onClick={() => openBatch(null)}>{mas}Nuevo lote</button>
                                <button type="button" onClick={exportCSV} disabled={!db.batches.length} title="Exportar ensayos para Excel (CSV)" aria-label="Exportar ensayos para Excel (CSV)" className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[#e4e4e7] bg-white text-[#111111] transition hover:border-[#111111] disabled:cursor-not-allowed disabled:opacity-40">
                                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>
                                </button>
                            </div>
                            <div className="overflow-x-auto">
                                <table className={tabla + ' min-w-[720px]'}>
                                    <thead>
                                        <tr><th>Lote</th><th>Producto</th><th>Fabricación</th><th>Resultado ensayos</th><th>Liberación</th><th></th></tr>
                                    </thead>
                                    <tbody>
                                        {db.batches.length ? db.batches.map(b => {
                                            const status = batchStatus(b)
                                            const productName = product(b.productId)?.name || 'Producto eliminado'
                                            const visible = (b.number + productName + b.date + status + b.decision).toLowerCase().includes(search.toLowerCase())
                                            return (
                                                <tr key={b.id} className={visible ? '' : 'hidden'}>
                                                    <td data-m="titulo" className="font-semibold">{b.number}</td>
                                                    <td data-m="meta">{productName}</td>
                                                    <td data-m="meta">{fechaCorta(b.date)}</td>
                                                    <td data-m="meta"><span className={pillClass(status)}>{status}</span></td>
                                                    <td data-m="estado"><span className={pillClass(b.decision)}>{b.decision}</span></td>
                                                    <td data-m="acciones" className="text-right"><button type="button" className={btnMini} onClick={() => openBatch(b.id)}>Abrir</button></td>
                                                </tr>
                                            )
                                        }) : (
                                            <tr><td colSpan={6} className="py-8! text-center text-[#71717a]">Sin lotes registrados.</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>}

                        {editBatch && batchDraft && (
                            <div className={tarjeta}>
                                <h2 className="mb-6 text-[13px] font-semibold">Datos del lote</h2>
                                <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-6 gap-y-5">
                                    {editBatch === 'new' ? (
                                        <AutocompleteCombobox label={<>Producto <span className="text-[#e1251b]" aria-hidden="true">*</span></>} isRequired placeholder="Buscar producto…" menuTrigger="focus" emptyState="Ningún producto coincide."
                                            errorMessage={errorCampo.producto} isInvalid={!!errorCampo.producto}
                                            filterMode="external" allowsEmptyCollection
                                            items={productosVisibles} getItemKey={p => p.id} getItemLabel={p => p.name} value={batchDraft.productId || null}
                                            inputValue={textoProducto ?? batchProduct?.name ?? ''} onInputChange={setTextoProducto}
                                            onBlur={() => setTextoProducto(null)}
                                            onChange={k => {
                                                if (k === null) return
                                                setTextoProducto(null)
                                                if (k === batchDraft.productId) return
                                                setErrorCampo(e => ({ ...e, producto: undefined }))
                                                setBatchDraft(b => b && { ...b, productId: String(k), results: {}, rechecks: {} })
                                            }} />
                                    ) : (
                                        <TextField label="Producto" disabled description="No se cambia en lotes existentes (trazabilidad)." value={batchProduct?.name ?? ''} />
                                    )}
                                    <TextField label="Número de lote" placeholder="Ej.: L-26-0153" required value={batchDraft.number} errorMessage={errorCampo.numero} onChange={v => { setErrorCampo(e => ({ ...e, numero: undefined })); setBatchField('number')(v) }} />
                                    <TextField label="Fecha fabricación" type="date" value={batchDraft.date} onChange={setBatchField('date')} />
                                    <TextField label="Fabricante" placeholder="ALCHIBESA / ALCHIMICA / otro" value={batchDraft.manufacturer} onChange={setBatchField('manufacturer')} />
                                    <TextField label="Técnico de laboratorio" placeholder="Nombre del técnico" value={batchDraft.operator} onChange={setBatchField('operator')} />
                                </div>

                                <h3 className="mt-7 mb-4 text-[13px] font-semibold">Resultados de ensayos</h3>
                                {/* Móvil: un bloque por parámetro */}
                                <div className="space-y-3 sm:hidden">
                                    {(batchProduct?.tests ?? []).length ? batchProduct!.tests.map(t => {
                                        const v = batchDraft.results[t.id] ?? ''
                                        const c = batchDraft.rechecks[t.id] ?? ''
                                        const status = testState(t, v)
                                        const recheckStatus = testState(t, c)
                                        const rango = t.min !== '' && t.max !== '' ? `${t.min} – ${t.max}` : t.min !== '' ? `≥ ${t.min}` : `≤ ${t.max}`
                                        return (
                                            <div key={t.id} className="rounded-lg border border-[#e4e4e7] bg-white p-3">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <p className="text-[14px] font-semibold">{t.name}</p>
                                                        <p className="mt-0.5 text-xs text-[#71717a]">Rango <span className="font-medium text-[#111111] tabular-nums">{rango}</span>{t.unit && ' ' + t.unit}{t.method && ' · ' + t.method}</p>
                                                    </div>
                                                    <span className={pillClass(status)}>{status}</span>
                                                </div>
                                                <label className="mt-3 block">
                                                    <span className="mb-1 block text-xs text-[#71717a]">Ensayo inicial</span>
                                                    <Input placeholder="Valor" type="number" inputMode="decimal" step="any" value={v} onChange={e => setBatchDraft({ ...batchDraft, results: { ...batchDraft.results, [t.id]: e.target.value } })} />
                                                </label>
                                                {status === 'No conforme' && (
                                                    <div className="mt-3 rounded-md bg-[#fafafa] p-2.5">
                                                        <div className="mb-1 flex items-center justify-between">
                                                            <span className="text-xs text-[#71717a]">Repetición</span>
                                                            {c !== '' && <span className={pillClass(recheckStatus)}>{recheckStatus}</span>}
                                                        </div>
                                                        <Input placeholder="Valor de la repetición" type="number" inputMode="decimal" step="any" value={c} onChange={e => setBatchDraft({ ...batchDraft, rechecks: { ...batchDraft.rechecks, [t.id]: e.target.value } })} />
                                                    </div>
                                                )}
                                            </div>
                                        )
                                    }) : <p className="rounded-lg border border-dashed border-[#d4d4d8] px-4 py-6 text-center text-[13px] text-[#71717a]">{batchProduct ? 'Este producto no tiene especificaciones. Añádelas en «Productos».' : 'Elige un producto para ver sus ensayos.'}</p>}
                                </div>
                                <div className="overflow-x-auto max-sm:hidden">
                                    <table className={tabla + ' min-w-[900px]'}>
                                        <thead>
                                            <tr><th>Parámetro</th><th>Unidad</th><th className="text-right!">Mín.</th><th className="text-right!">Máx.</th><th>Ensayo inicial</th><th>Evaluación</th><th>Repetición</th><th>Evaluación</th><th>Método</th></tr>
                                        </thead>
                                        <tbody>
                                            {(batchProduct?.tests ?? []).length ? batchProduct!.tests.map(t => {
                                                const v = batchDraft.results[t.id] ?? ''
                                                const c = batchDraft.rechecks[t.id] ?? ''
                                                const status = testState(t, v)
                                                const recheckStatus = testState(t, c)
                                                return (
                                                    <tr key={t.id}>
                                                        <td className="font-medium">{t.name}</td>
                                                        <td>{t.unit || '—'}</td>
                                                        <td className="text-right tabular-nums">{t.min === '' ? '—' : t.min}</td>
                                                        <td className="text-right tabular-nums">{t.max === '' ? '—' : t.max}</td>
                                                        <td className="w-32"><Input aria-label={`Ensayo inicial de ${t.name}`} placeholder="Valor" type="number" step="any" value={v} onChange={e => setBatchDraft({ ...batchDraft, results: { ...batchDraft.results, [t.id]: e.target.value } })} /></td>
                                                        <td><span className={pillClass(status)}>{status}</span></td>
                                                        <td className="w-32">
                                                            {status === 'No conforme'
                                                                ? <Input aria-label={`Repetición de ${t.name}`} type="number" step="any" placeholder="Repetición" value={c} onChange={e => setBatchDraft({ ...batchDraft, rechecks: { ...batchDraft.rechecks, [t.id]: e.target.value } })} />
                                                                : '—'}
                                                        </td>
                                                        <td>{status === 'No conforme' ? <span className={pillClass(recheckStatus)}>{recheckStatus}</span> : '—'}</td>
                                                        <td>{t.method || '—'}</td>
                                                    </tr>
                                                )
                                            }) : (
                                                <tr><td colSpan={9} className="text-[#71717a]">{batchProduct ? 'Este producto no tiene especificaciones. Añádelas en «Productos y especificaciones».' : 'Elige un producto para ver sus ensayos.'}</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                                <p className="mt-4 text-xs text-[#71717a]">Si el ensayo inicial es no conforme, se habilita su repetición. Se conservan ambos resultados. Una repetición conforme exige revisión y justificación antes de liberar el lote.</p>

                                <h3 className="mt-7 mb-4 text-[13px] font-semibold">Revisión y liberación</h3>
                                {(() => {
                                    const ncsLote = db?.ncs.filter(n => n.loteId === batchDraft.id) ?? []
                                    if (ncsLote.length) return (
                                        <p className="mb-4 flex flex-wrap items-center gap-2 rounded-md border border-[#f5c2bf] bg-[#fde9e8] px-3 py-2 text-sm text-[#b4231a]">
                                            No conformidad de este lote:
                                            {ncsLote.map(n => <Link key={n.id} to={`/no-conformidad?id=${n.id}`} className="font-semibold underline">{n.numero}</Link>)}
                                        </p>
                                    )
                                    if (batchDraft.decision === 'Rechazado' || batchDraft.decision === 'Bloqueado') return (
                                        <p className="mb-4 rounded-md border border-[#f5c2bf] bg-[#fde9e8] px-3 py-2 text-sm text-[#b4231a]">Al guardar se abrirá una ficha de no conformidad nueva ligada a este lote y su producto.</p>
                                    )
                                    return null
                                })()}
                                <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-6 gap-y-5">
                                    <div className="sm:hidden"><Segmentado label="Decisión" opciones={['Pendiente', 'Aprobado', 'Rechazado', 'Bloqueado'].map(d => ({ id: d, label: d }))} valor={batchDraft.decision} onChange={cambiarDecision} /></div>
                                    <SelectField className="max-sm:hidden" label="Decisión" items={['Pendiente', 'Aprobado', 'Rechazado', 'Bloqueado'].map(d => ({ id: d }))} getItemKey={d => d.id} getItemLabel={d => d.id}
                                        value={batchDraft.decision} onChange={k => k !== null && cambiarDecision(String(k))} />
                                    <TextField label="Responsable" disabled={batchDraft.decision === 'Pendiente'} placeholder={batchDraft.decision === 'Pendiente' ? 'Sin decisión todavía' : miEmail}
                                        description={batchDraft.decision === 'Pendiente' ? undefined : 'Si lo dejas vacío, se pone tu correo.'} value={batchDraft.reviewer} onChange={setBatchField('reviewer')} />
                                    <TextField label="Fecha" type="date" disabled={batchDraft.decision === 'Pendiente'}
                                        description={batchDraft.decision === 'Pendiente' ? undefined : 'Si la dejas vacía, se pone la de hoy.'} value={batchDraft.reviewDate} onChange={setBatchField('reviewDate')} />
                                    <TextareaField label="Observaciones / incidencias / acciones correctivas" placeholder="Justificación de la decisión, incidencias o acciones tomadas…" className="col-span-full" rows={3} value={batchDraft.notes} onChange={setBatchField('notes')} />
                                </div>
                                <div className="barra-acciones max-sm:[&>button]:min-h-11 max-sm:[&>button]:grow max-sm:[&>button]:basis-[calc(50%-0.375rem)] max-sm:[&>button]:justify-center max-sm:[&>button]:text-[14px] max-sm:[&>button]:mr-0 sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0 z-10 -mx-5 -mb-5 mt-6 flex flex-wrap items-center gap-3 rounded-b-md border-t border-[#e4e4e7] bg-white/95 px-5 py-3 backdrop-blur print:hidden">
                                    {editBatch !== 'new' && <button type="button" className={btnSecundario} onClick={printBatch}>Imprimir ficha</button>}
                                    {editBatch !== 'new' && esAdmin && <button type="button" className={btnSecundario + ' text-[#e1251b] hover:border-[#e1251b]'} onClick={() => setBorrado({ tipo: 'lote', id: batchDraft.id, nombre: batchDraft.number })}>Eliminar lote</button>}
                                    <p className="mr-auto text-xs text-[#71717a] max-sm:hidden">Obligatorios: producto y número de lote.</p>
                                    <button type="button" className={btnSecundario} onClick={closeBatch}>Cancelar</button>
                                    <button type="button" className={btnPrimario} disabled={guardando} onClick={guardarLote}>{guardando ? 'Guardando…' : 'Guardar lote'}</button>
                                </div>
                            </div>
                        )}
                    </section>
                )}

            </div>

            {error
                ? <Toast mensaje={error} tipo="error" onClose={() => setError('')} />
                : <Toast mensaje={aviso} onClose={() => setAviso('')} />}

            <ConfirmDialog
                open={borrado !== null}
                onOpenChange={o => { if (!o) setBorrado(null) }}
                title={borrado ? `¿Eliminar ${borrado.tipo === 'producto' ? 'el producto' : 'el lote'} «${borrado.nombre}»?` : ''}
                description={borrado ? `Se eliminará ${borrado.tipo === 'producto' ? 'el producto' : 'el lote'} «${borrado.nombre}»${borrado.tipo === 'lote' ? ' con sus resultados' : ' con sus especificaciones'}. No se puede deshacer.` : ''}
                confirmLabel={borrado?.tipo === 'producto' ? 'Eliminar producto' : 'Eliminar lote'}
                cancelLabel="Cancelar"
                destructive
                onConfirm={eliminar}
            />
            <ConfirmDialog
                open={confirmarSpecs}
                onOpenChange={setConfirmarSpecs}
                title="¿Cambiar las especificaciones de este producto?"
                description="Este producto ya tiene lotes. Cambiar los límites afectará a la evaluación de los lotes existentes."
                confirmLabel="Sí, guardar"
                cancelLabel="Cancelar"
                onConfirm={guardarProducto}
            />
        </div>
    )
}
