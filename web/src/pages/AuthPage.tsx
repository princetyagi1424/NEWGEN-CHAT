import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { MessageCircle, Eye, EyeOff, ShieldCheck, ArrowLeft } from 'lucide-react'

export default function AuthPage() {
  const { signIn, signUp, configured, user } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'signin' | 'signup' | 'recover'>('signin')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [securityAnswer, setSecurityAnswer] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (user) navigate('/app', { replace: true })

  async function recoverAccount(name: string, answer: string, nextPassword: string) {
    const response = await fetch('/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: name.trim(), securityAnswer: answer, newPassword: nextPassword }),
    })
    const data = await response.json().catch(() => ({}))
    return { error: response.ok ? null : (data.error || 'Account recovery failed') }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setInfo(null)
    setBusy(true)
    try {
      const result =
        mode === 'signin'
          ? await signIn(username, password)
          : mode === 'signup'
            ? await signUp(username, password, securityAnswer)
            : await recoverAccount(username, securityAnswer, newPassword)
      if (result.error) setError(result.error)
      else if (mode === 'recover') {
        setInfo('Password reset successfully. Sign in with your new password.')
        setMode('signin')
        setSecurityAnswer('')
        setNewPassword('')
      } else navigate('/app')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const title =
    mode === 'signin' ? 'Welcome back' : mode === 'signup' ? 'Create account' : 'Recover account'

  return (
    <div className="relative flex h-[100dvh] min-h-0 flex-col overflow-hidden text-slate-900">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-100 via-sky-50 to-cyan-100" />
        <div className="absolute -left-20 top-0 h-[360px] w-[360px] rounded-full bg-sky-300/45 blur-3xl" />
        <div className="absolute -right-16 bottom-0 h-[340px] w-[340px] rounded-full bg-indigo-300/40 blur-3xl" />
      </div>

      <header className="flex shrink-0 items-center justify-between px-5 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8">
        <Link to="/" className="inline-flex items-center gap-2 rounded-full border border-white/50 bg-white/35 px-3 py-1.5 text-xs font-bold text-slate-600 backdrop-blur-xl hover:bg-white/55">
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </Link>
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-md ring-1 ring-white/40">
            <MessageCircle className="h-4 w-4" />
          </span>
          <span className="text-sm font-black tracking-tight">CYPHER</span>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-5 py-6 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8">
        <div className="w-full max-w-[400px]">
          <div className="rounded-[32px] border border-white/60 bg-white/40 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.12)] backdrop-blur-2xl sm:p-7">
            <div className="mb-1 flex items-center gap-2 text-sky-600">
              <ShieldCheck className="h-4 w-4" />
              <span className="text-[11px] font-bold uppercase tracking-[.16em]">Secure access</span>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900">{title}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {mode === 'signin'
                ? 'Sign in to your private CYPHER space.'
                : mode === 'signup'
                  ? 'Pick a username and password to get started.'
                  : 'Reset access with your security answer.'}
            </p>

            <div className="mt-5 flex rounded-2xl border border-white/50 bg-white/35 p-1 backdrop-blur">
              {([
                ['signin', 'Sign in'],
                ['signup', 'Sign up'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => { setMode(id); setError(null); setInfo(null) }}
                  className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
                    mode === id
                      ? 'bg-white/90 text-sky-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <form onSubmit={e => void onSubmit(e)} className="mt-5 space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">Username</label>
                <input
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  autoComplete="username"
                  required
                  className="w-full rounded-2xl border border-white/55 bg-white/50 px-4 py-3 text-sm outline-none backdrop-blur transition focus:border-sky-300 focus:bg-white/80 focus:ring-4 focus:ring-sky-100/50"
                  placeholder="yourname"
                />
              </div>

              {mode !== 'recover' && (
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      required
                      className="w-full rounded-2xl border border-white/55 bg-white/50 px-4 py-3 pr-12 text-sm outline-none backdrop-blur transition focus:border-sky-300 focus:bg-white/80 focus:ring-4 focus:ring-sky-100/50"
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-600"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              {(mode === 'signup' || mode === 'recover') && (
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">Security answer</label>
                  <input
                    value={securityAnswer}
                    onChange={e => setSecurityAnswer(e.target.value)}
                    required
                    className="w-full rounded-2xl border border-white/55 bg-white/50 px-4 py-3 text-sm outline-none backdrop-blur transition focus:border-sky-300 focus:bg-white/80 focus:ring-4 focus:ring-sky-100/50"
                    placeholder="Something only you know"
                  />
                </div>
              )}

              {mode === 'recover' && (
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">New password</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    required
                    className="w-full rounded-2xl border border-white/55 bg-white/50 px-4 py-3 text-sm outline-none backdrop-blur transition focus:border-sky-300 focus:bg-white/80 focus:ring-4 focus:ring-sky-100/50"
                    placeholder="New password"
                  />
                </div>
              )}

              {error && <p className="rounded-xl border border-rose-200/80 bg-rose-50/80 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}
              {info && <p className="rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-3 py-2 text-xs font-medium text-emerald-700">{info}</p>}

              <button
                type="submit"
                disabled={busy || !configured}
                className="w-full rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-500 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-sky-200/60 transition hover:brightness-105 disabled:opacity-50"
              >
                {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Reset password'}
              </button>
            </form>

            <div className="mt-4 text-center">
              {mode === 'signin' ? (
                <button type="button" onClick={() => { setMode('recover'); setError(null) }} className="text-xs font-semibold text-slate-500 hover:text-sky-600">
                  Forgot password?
                </button>
              ) : (
                <button type="button" onClick={() => { setMode('signin'); setError(null); setInfo(null) }} className="text-xs font-semibold text-slate-500 hover:text-sky-600">
                  Back to sign in
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
