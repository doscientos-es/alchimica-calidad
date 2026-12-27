import { useEffect, useState } from 'react'
import { supabase } from '../lib/auth'
import { cambiarPermiso, ROLES, SECCIONES, type Accion, type Permiso } from '../lib/permisos'
import { mensajeError } from '../lib/datos'
import Toast from '../components/Toast'

const ACCIONES: { id: Accion; label: string }[] = [
    { id: 'consultar', label: 'Consultar' }, { id: 'crear', label: 'Crear' },
    { id: 'editar', label: 'Editar' }, { id: 'aprobar', label: 'Aprobar' },
    { id: 'ver_todas', label: 'Ver reclamaciones ajenas' },
    { id: 'reasignar', label: 'Reasignar reclamaciones' },
]
export function Configuracion() {
    const [filas, setFilas] = useState<Permiso[]>([])
    const [rol, setRol] = useState('almacen')
    const [cargando, setCargando] = useState(true)
    const [guardando, setGuardando] = useState<string | null>(null)
    const [aviso, setAviso] = useState('')
    useEffect(() => {
        let vigente = true
        supabase?.from('role_permissions').select('*').then(({ data, error }) => {
            if (!vigente) return
            if (error) setAviso(mensajeError(error))
            else setFilas(data ?? [])
            setCargando(false)
        })
        return () => { vigente = false }
    }, [])
    async function cambiar(p: Permiso, accion: Accion, valor: boolean) {
        if (!supabase || guardando) return
        setGuardando(p.seccion); setAviso('')
        const n = cambiarPermiso(p, accion, valor)
        setFilas(actuales => actuales.map(x => x.rol === p.rol && x.seccion === p.seccion ? n : x))
        const { data, error } = await supabase.from('role_permissions').update(n)
            .eq('rol', p.rol).eq('seccion', p.seccion)
            .select('*').single()
        if (error) {
            setFilas(actuales => actuales.map(x => x.rol === p.rol && x.seccion === p.seccion ? p : x))
            setAviso(mensajeError(error))
        }
        else setFilas(actuales => actuales.map(x => x.rol === p.rol && x.seccion === p.seccion ? data : x))
        setGuardando(null)
    }
    return <section className="rounded-md border border-[#e4e4e7] bg-white p-5">
        <h1 className="text-xl font-semibold">Configuración de permisos</h1>
        <p className="mt-2 text-sm text-[#71717a]">Elige el perfil y las acciones que puede realizar. Los administradores conservan acceso completo. Asigna cada perfil desde Trabajadores.</p>
        <label className="my-5 flex flex-wrap items-center gap-3 text-sm font-medium">Perfil operativo
            <select className="rounded-md border border-[#e4e4e7] p-2" value={rol} onChange={e => setRol(e.target.value)} disabled={!!guardando}>
                {ROLES.filter(r => r.id !== 'admin').map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
        </label>
        <p className="mb-4 text-sm">La bandeja muestra las reclamaciones de su departamento. Consultar las de otros departamentos y reasignarlas requieren permisos explícitos. Reasignar incluye consulta global y edición. Las reclamaciones antiguas sin departamento quedan en la vista global autorizada hasta asignarlas.</p>
        {cargando ? <p role="status">Cargando permisos…</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead><tr><th className="p-3">Sección</th>{ACCIONES.map(a => <th className="p-3" key={a.id}>{a.label}</th>)}</tr></thead>
            <tbody>{SECCIONES.map(s => {
                const p = filas.find(x => x.rol === rol && x.seccion === s.id)
                return <tr key={s.id} className="border-t border-[#e4e4e7]"><th className="p-3">{s.label}</th>{ACCIONES.map(a =>
                    <td key={a.id} className="p-3">{((a.id === 'ver_todas' || a.id === 'reasignar') && s.id !== 'reclamaciones') || (s.id === 'panel' && a.id !== 'consultar') || (s.id === 'proveedores' && a.id === 'aprobar') ? '—' :
                        <input type="checkbox" className="size-4" aria-label={s.label + ': ' + a.label}
                            checked={p?.[a.id] ?? false} disabled={!p || !!guardando}
                            onChange={e => p && cambiar(p, a.id, e.target.checked)} />}</td>)}</tr>
            })}</tbody>
        </table></div>}
        {guardando && <p role="status" className="mt-3 text-sm">Guardando…</p>}
        <Toast mensaje={aviso} tipo="error" onClose={() => setAviso('')} />
    </section>
}

