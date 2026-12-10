import { useEffect, useState, type FormEvent } from 'react'
import { TextField } from '@doscientos/ui'
import { useNavigate } from 'react-router-dom'
import { AuthError } from '@doscientos/auth-core'
import { auth } from '../lib/auth'

export function Login() {
    const navigate = useNavigate()
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [cargando, setCargando] = useState(false)

    // Si ya hay sesión iniciada, ir directamente al panel
    useEffect(() => {
        auth?.getSession().then(s => { if (s) navigate('/', { replace: true }) }).catch(() => {})
    }, [navigate])

    async function entrar(e: FormEvent) {
        e.preventDefault()
        if (!auth) return
        setError('')
        setCargando(true)
        try {
            await auth.signIn({ email, password })
            navigate('/', { replace: true })
        } catch (err) {
            setError(err instanceof AuthError && err.code === 'invalid_credentials'
                ? 'Email o contraseña incorrectos.'
                : 'No se ha podido iniciar sesión. Inténtalo de nuevo.')
        } finally {
            setCargando(false)
        }
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-[#f4f4f5] px-4 font-sans text-[#111111] antialiased">
            <div className="w-full max-w-sm">
                <div className="overflow-hidden rounded-lg border border-[#e4e4e7] bg-white">
                    <div className="border-b border-[#e4e4e7] px-8 pt-8 pb-6">
                        <img src="/logo.svg" alt="ALCHIBESA Building Chemicals" className="h-10 w-auto" />
                    </div>

                    <form onSubmit={entrar} className="space-y-4 px-8 py-7">
                        <div>
                            <h1 className="text-2xl font-bold tracking-tight">Iniciar sesión</h1>
                            <p className="mt-1 text-sm text-[#71717a]">Accede con tu cuenta de Alchibesa.</p>
                        </div>

                        {!auth && (
                            <p className="rounded-md border border-[#e1251b]/30 bg-[#fde9e8] px-3 py-2.5 text-sm text-[#e1251b]">
                                Falta configurar Supabase: rellena <strong>VITE_SUPABASE_URL</strong> y <strong>VITE_SUPABASE_PUBLISHABLE_KEY</strong> en el archivo <strong>.env</strong> y reinicia <strong>npm run dev</strong>.
                            </p>
                        )}

                        <TextField label="Email" type="email" autoComplete="email" required placeholder="nombre@alchibesa.com" value={email} onChange={setEmail} />
                        <TextField label="Contraseña" type="password" autoComplete="current-password" required placeholder="Tu contraseña" value={password} onChange={setPassword} />

                        {error && (
                            <p className="rounded-md border border-[#e1251b]/30 bg-[#fde9e8] px-3 py-2.5 text-sm text-[#e1251b]">{error}</p>
                        )}

                        <button type="submit" disabled={!auth || cargando} className="w-full cursor-pointer rounded-md bg-[#111111] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#e1251b] disabled:cursor-not-allowed disabled:opacity-50">
                            {cargando ? 'Entrando…' : 'Entrar'}
                        </button>
                    </form>
                </div>
                <p className="mt-6 text-center text-xs text-[#71717a]">Sistema de gestión de calidad · ISO 9001:2015</p>
            </div>
        </div>
    )
}
