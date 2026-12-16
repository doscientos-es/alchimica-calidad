import { useState } from 'react'
import { Button, PopoverContent, PopoverTrigger, TextareaField } from '@doscientos/ui'

/** Icono de nota: abre una ventanita para escribir. Marcado en rojo si hay nota. */
export function Nota({ titulo, valor, onChange }: { titulo: string; valor: string; onChange: (v: string) => void }) {
    const [abierta, setAbierta] = useState(false)
    const hayNota = !!valor.trim()
    return (
        <PopoverTrigger isOpen={abierta} onOpenChange={setAbierta}>
            <Button variant="ghost" size="icon-sm" aria-label={hayNota ? `Ver nota de ${titulo}` : `Añadir nota a ${titulo}`}
                className={'relative ' + (hayNota ? 'text-[#e1251b]' : 'text-[#a1a1aa] hover:text-[#111111]')}>
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                {hayNota && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-[#e1251b]" aria-hidden="true" />}
            </Button>
            <PopoverContent placement="bottom end" className="w-80" title={`Notas · ${titulo}`}>
                <TextareaField label="Nota" className="[&_label]:sr-only" rows={4} autoFocus placeholder="Escribe una nota…" value={valor} onChange={onChange} />
                <div className="mt-3 flex justify-end"><Button size="sm" onPress={() => setAbierta(false)}>Listo</Button></div>
            </PopoverContent>
        </PopoverTrigger>
    )
}
