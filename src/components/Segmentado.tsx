// Selector segmentado para móvil (mismo estilo que las pestañas de Control de Calidad).
type Opcion = { id: string; label: string }

export function Segmentado({ label, opciones, valor, onChange, deshabilitado, descripcion }: {
    label?: string
    opciones: Opcion[]
    valor: string | null | undefined
    onChange: (id: string) => void
    deshabilitado?: boolean
    descripcion?: string
}) {
    return (
        <div>
            {label && <p className="text-foreground mb-1.5 text-sm font-medium">{label}</p>}
            <div role="radiogroup" aria-label={label} className={'grid gap-1 rounded-lg bg-[#e9e9ec] p-1 ' + (opciones.length === 4 ? 'grid-cols-2' : opciones.length === 3 ? 'grid-cols-3' : 'grid-cols-2') + (deshabilitado ? ' opacity-50' : '')}>
                {opciones.map(o => {
                    const activo = o.id === valor
                    return (
                        <button key={o.id} type="button" role="radio" aria-checked={activo} disabled={deshabilitado} onClick={() => onChange(o.id)}
                            className={'cursor-pointer rounded-md px-2 py-2 text-[13px] font-medium whitespace-nowrap transition disabled:cursor-not-allowed ' + (activo ? 'bg-white text-[#111111] shadow-sm' : 'text-[#71717a]')}>
                            {o.label}
                        </button>
                    )
                })}
            </div>
            {descripcion && <p className="mt-1.5 text-xs text-[#71717a]">{descripcion}</p>}
        </div>
    )
}
