import { useEffect } from 'react'

/**
 * Notificación flotante abajo a la derecha. Se cierra sola a los 15 s
 * o con la ✕. Mantiene los colores de estado (verde = ok, rojo = error).
 */
export default function Toast({ mensaje, tipo = 'ok', onClose }: { mensaje: string; tipo?: 'ok' | 'error'; onClose: () => void }) {
    useEffect(() => {
        if (!mensaje) return
        const t = setTimeout(onClose, 15000)
        return () => clearTimeout(t)
    }, [mensaje]) // eslint-disable-line react-hooks/exhaustive-deps

    if (!mensaje) return null
    const ok = tipo === 'ok'
    return (
        <div
            role={ok ? 'status' : 'alert'}
            className={'fixed right-5 bottom-20 z-50 flex max-w-sm items-start gap-3 rounded-md border px-4 py-3 text-[13px] shadow-lg print:hidden '
                + (ok ? 'border-[#cfe9d8] bg-[#e8f5ec] text-[#166534]' : 'border-[#f5c9c6] bg-[#fde9e8] text-[#b4231a]')}
        >
            {ok
                ? <svg className="mt-0.5 size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></svg>
                : <svg className="mt-0.5 size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 8v4M12 16h.01" /></svg>}
            <p className="flex-1 font-medium">{mensaje}</p>
            <button type="button" aria-label="Cerrar notificación" onClick={onClose} className="-mr-1 cursor-pointer rounded p-0.5 opacity-70 transition hover:bg-black/5 hover:opacity-100">
                <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
        </div>
    )
}
