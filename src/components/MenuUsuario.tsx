import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { TextField } from '@doscientos/ui'
import { auth, supabase } from '../lib/auth'
import Toast from './Toast'

/**
 * Botón del usuario que abre un menú con «Cambiar contraseña» y «Cerrar sesión».
 * arriba = el menú se abre hacia arriba (menú lateral) o hacia abajo (cabecera móvil).
 */
export function MenuUsuario({ children, email, arriba, className }: { children: ReactNode; email: string; arriba?: boolean; className?: string }) {
    const [abierto, setAbierto] = useState(false)
    const [cambiando, setCambiando] = useState(false)
    const [aviso, setAviso] = useState<{ texto: string; tipo: 'ok' | 'error' } | null>(null)
    const caja = useRef<HTMLDivElement>(null)

    // Cerrar al pulsar fuera o con Escape
    useEffect(() => {
        if (!abierto) return
        const fuera = (e: PointerEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false) }
        const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
        document.addEventListener('pointerdown', fuera)
        document.addEventListener('keydown', esc)
        return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', esc) }
    }, [abierto])

    const opcion = 'flex w-full cursor-pointer items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-[13px] font-medium transition hover:bg-[#f4f4f5]'
    return (
        <div ref={caja} className={'relative ' + (className ?? '')}>
            <button type="button" aria-haspopup="menu" aria-expanded={abierto} onClick={() => setAbierto(a => !a)} className="w-full cursor-pointer text-left">
                {children}
            </button>
            {abierto && (
                <div role="menu" className={'absolute z-50 w-60 rounded-lg border border-[#e4e4e7] bg-white p-1.5 shadow-lg ' + (arriba ? 'bottom-full left-2 mb-2' : 'top-full right-0 mt-2')}>
                    <p className="truncate px-3 pt-1.5 pb-2 text-xs text-[#71717a]" title={email}>{email}</p>
                    <div className="mb-1 border-t border-[#f4f4f5]" />
                    <button type="button" role="menuitem" className={opcion + ' text-[#111111]'} onClick={() => { setAbierto(false); setCambiando(true) }}>
                        <svg className="size-4 text-[#71717a]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                        Cambiar contraseña
                    </button>
                    <button type="button" role="menuitem" className={opcion + ' text-[#e1251b] hover:bg-[#fde9e8]'} onClick={() => auth?.signOut()}>
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>
                        Cerrar sesión
                    </button>
                </div>
            )}
            {cambiando && <CambiarContraseña onClose={ok => { setCambiando(false); if (ok) setAviso({ texto: 'Contraseña cambiada correctamente.', tipo: 'ok' }) }} />}
            <Toast mensaje={aviso?.texto ?? ''} tipo={aviso?.tipo} onClose={() => setAviso(null)} />
        </div>
    )
}

function CambiarContraseña({ onClose }: { onClose: (ok: boolean) => void }) {
    const [nueva, setNueva] = useState('')
    const [repetir, setRepetir] = useState('')
    const [error, setError] = useState('')
    const [guardando, setGuardando] = useState(false)

    const guardar = async (e: React.FormEvent) => {
        e.preventDefault()
        if (nueva.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return }
        if (nueva !== repetir) { setError('Las contraseñas no coinciden.'); return }
        if (!supabase) return
        setGuardando(true)
        const { error } = await supabase.auth.updateUser({ password: nueva })
        setGuardando(false)
        if (error) { setError(error.message.includes('different') ? 'La nueva contraseña debe ser distinta de la actual.' : 'No se ha podido cambiar la contraseña. Inténtalo de nuevo.'); return }
        onClose(true)
    }

    // Se pinta en <body> para quedar por encima de la cabecera y del menú lateral
    return createPortal(
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 backdrop-blur-[2px] sm:items-center sm:p-4" onPointerDown={e => { if (e.target === e.currentTarget && !guardando) onClose(false) }}>
            <form onSubmit={guardar} role="dialog" aria-modal="true" aria-labelledby="titulo-contraseña"
                className="w-full max-w-md overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-xl">
                <div className="flex items-start gap-3 border-b border-[#f4f4f5] px-5 py-4">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#fde9e8] text-[#e1251b]">
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                    </span>
                    <div className="min-w-0 flex-1">
                        <h2 id="titulo-contraseña" className="text-[15px] font-semibold">Cambiar contraseña</h2>
                        <p className="mt-0.5 text-xs text-[#71717a]">Usa al menos 8 caracteres. La sesión seguirá abierta.</p>
                    </div>
                    <button type="button" aria-label="Cerrar" disabled={guardando} onClick={() => onClose(false)} className="-mt-1 -mr-2 flex size-8 cursor-pointer items-center justify-center rounded-md text-[#a1a1aa] transition hover:bg-[#f4f4f5] hover:text-[#111111]">
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
                    </button>
                </div>
                <div className="space-y-4 px-5 py-5">
                    <TextField label="Nueva contraseña" type="password" autoComplete="new-password" autoFocus placeholder="Mínimo 8 caracteres" value={nueva} onChange={v => { setNueva(v); setError('') }} />
                    <TextField label="Repite la contraseña" type="password" autoComplete="new-password" placeholder="Escríbela otra vez" value={repetir} onChange={v => { setRepetir(v); setError('') }} />
                    {error && <p className="rounded-md bg-[#fde9e8] px-3 py-2 text-[12.5px] text-[#b4231a]">{error}</p>}
                </div>
                <div className="flex justify-end gap-2 border-t border-[#f4f4f5] bg-[#fafafa] px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:[&>button]:flex-1">
                    <button type="button" disabled={guardando} onClick={() => onClose(false)} className="min-h-9 cursor-pointer rounded-md border border-[#e4e4e7] bg-white px-4 text-[13px] font-medium transition hover:border-[#111111]">Cancelar</button>
                    <button type="submit" disabled={guardando} className="min-h-9 cursor-pointer rounded-md bg-[#111111] px-4 text-[13px] font-medium text-white transition hover:bg-[#e1251b] disabled:opacity-50">{guardando ? 'Guardando…' : 'Cambiar contraseña'}</button>
                </div>
            </form>
        </div>,
        document.body,
    )
}
