import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Botones de acción de la página. En ordenador se pintan en la barra superior
 * (a la derecha); en móvil se quedan donde están.
 */
export function EnCabecera({ children }: { children: ReactNode }) {
    const [destino, setDestino] = useState<HTMLElement | null>(null)
    useEffect(() => { setDestino(document.getElementById('acciones-cabecera')) }, [])
    return (
        <>
            <div className="contents lg:hidden">{children}</div>
            {destino && createPortal(children, destino)}
        </>
    )
}

/** Solo pinta los botones en la barra superior (en móvil no se ven: la barra no tiene sitio). */
export function EnCabeceraSolo({ children }: { children: ReactNode }) {
    const [destino, setDestino] = useState<HTMLElement | null>(null)
    useEffect(() => { setDestino(document.getElementById('acciones-cabecera')) }, [])
    return destino ? createPortal(children, destino) : null
}
