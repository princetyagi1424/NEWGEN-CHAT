import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { InstallAppButton } from '../components/PwaInstallPrompt'
import { MessageCircle, Shield, LockKeyhole, Sparkles, ArrowRight } from 'lucide-react'

export default function Landing() {
  const { user, configured } = useAuth()

  return (
    <div className="relative flex h-[100dvh] min-h-0 flex-col overflow-hidden text-slate-900">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-100 via-sky-50 to-cyan-100" />
        <div className="absolute -left-24 top-[-10%] h-[420px] w-[420px] rounded-full bg-sky-300/40 blur-3xl" />
        <div className="absolute -right-16 bottom-[-10%] h-[380px] w-[380px] rounded-full bg-indigo-300/40 blur-3xl" />
        <div className="absolute left-1/2 top-1/3 h-[280px] w-[280px] -translate-x-1/2 rounded-full bg-white/50 blur-3xl" />
      </div>

      <header className="relative z-10 flex shrink-0 items-center justify-between px-5 pb-2 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 via-blue-500 to-indigo-500 text-white shadow-lg shadow-sky-200/50 ring-1 ring-white/50">
            <MessageCircle className="h-5 w-5" />
          </span>
          <div>
            <div className="text-[17px] font-black tracking-tight">CYPHER</div>
            <div className="text-[9px] font-bold uppercase tracking-[.22em] text-slate-500/80">Private chat</div>
          </div>
        </div>
        <InstallAppButton className="rounded-full border border-white/50 bg-white/40 px-3 py-1.5 text-xs font-bold text-slate-700 backdrop-blur-xl hover:bg-white/60" />
      </header>

      <main className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8">
        <div className="w-full max-w-md">
          <div className="rounded-[32px] border border-white/60 bg-white/35 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.1)] backdrop-blur-2xl sm:p-8">
            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-white/50 bg-white/40 px-3 py-1 text-[11px] font-bold text-sky-700 backdrop-blur">
              <Sparkles className="h-3 w-3" /> Encrypted · Private · Fast
            </div>

            <h1 className="text-[2.15rem] font-black leading-[1.08] tracking-tight sm:text-4xl">
              Chat without
              <br />
              <span className="bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 bg-clip-text text-transparent">
                being watched.
              </span>
            </h1>

            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              CYPHER locks every conversation behind your personal PIN. Messages stay private on your device — clean, fast, and installable like a real app.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2">
              {[
                { icon: LockKeyhole, label: 'PIN lock' },
                { icon: Shield, label: 'Encrypted' },
                { icon: MessageCircle, label: 'Realtime' },
              ].map(({ icon: Icon, label }) => (
                <div key={label} className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/50 bg-white/40 px-2 py-3 text-center backdrop-blur-md">
                  <Icon className="h-4 w-4 text-sky-600" />
                  <span className="text-[10px] font-bold text-slate-600">{label}</span>
                </div>
              ))}
            </div>

            {!configured && (
              <p className="mt-4 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs font-medium text-amber-800">
                Server is not configured yet.
              </p>
            )}

            <div className="mt-6 flex flex-col gap-2.5">
              <Link
                to={user ? '/app' : '/auth'}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-500 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-sky-200/60 transition hover:brightness-105 active:scale-[.98]"
              >
                {user ? 'Open CYPHER' : 'Continue'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              {!user && (
                <Link
                  to="/auth"
                  className="text-center text-xs font-semibold text-slate-500 hover:text-slate-700"
                >
                  Already have an account? Sign in
                </Link>
              )}
            </div>
          </div>

          <p className="mt-4 text-center text-[10px] font-medium uppercase tracking-[.18em] text-slate-400">
            CYPHER · Private messaging
          </p>
        </div>
      </main>
    </div>
  )
}
