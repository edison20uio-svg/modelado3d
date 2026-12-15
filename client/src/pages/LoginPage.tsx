import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Box,
  ChevronDown,
  ChevronUp,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mail,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showDemoInfo, setShowDemoInfo] = useState(true);

  useEffect(() => {
    if (user) {
      navigate('/', { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Por favor ingresa tu correo electrónico y contraseña.');
      return;
    }

    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar sesión. Verifica tus credenciales.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAutofillDemo = () => {
    setEmail('admin@construct3d.local');
    setPassword('Admin123!');
    setError(null);
  };

  return (
    <div className="min-h-screen w-full bg-slate-950 blueprint-grid relative flex items-center justify-center p-4 overflow-hidden">
      {/* Subtle Ambient CAD Glows */}
      <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-cyan-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-amber-500/10 blur-3xl" />

      {/* Technical Corner Coordinates */}
      <div className="pointer-events-none hidden md:flex items-center gap-2 absolute top-6 left-6 text-[11px] font-mono text-slate-600">
        <span className="w-2 h-2 rounded-full bg-cyan-400/60" />
        <span>SYS.CAD // AXIS X:0.00 Y:0.00 Z:0.00</span>
      </div>
      <div className="pointer-events-none hidden md:flex items-center gap-2 absolute bottom-6 right-6 text-[11px] font-mono text-slate-600">
        <span>CONSTRUCT3D ENGINE · MULTIMODAL BIM</span>
      </div>

      <div className="w-full max-w-md relative z-10">
        {/* Main Card */}
        <div className="bg-slate-900/90 backdrop-blur-md border border-slate-800 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden">
          {/* Top Accent Bar */}
          <div className="h-1 w-full bg-gradient-to-r from-cyan-400 via-amber-500 to-amber-400" />

          <div className="p-7 sm:p-8">
            {/* Branding */}
            <div className="flex flex-col items-center text-center mb-7">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/25 border border-amber-300/30 mb-4">
                <Box className="w-7 h-7 text-slate-950 stroke-[2.2]" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-[10px] font-mono uppercase tracking-widest mb-2">
                <Cpu className="w-3 h-3" />
                Modelado 3D Constructivo con IA
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-100">
                Construct3D <span className="text-amber-400">Studio</span>
              </h1>
              <p className="text-xs text-slate-400 mt-1.5 max-w-xs">
                Inicia sesión para diseñar piezas estructurales por capas y
                exportar geometría CAD.
              </p>
            </div>

            {/* Error Alert */}
            {error && (
              <div className="mb-5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-rose-300 text-xs">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="arquitecto@construct3d.local"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950/90 border border-slate-800 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500/70 focus:ring-1 focus:ring-amber-500/40 transition-colors"
                    disabled={submitting}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-slate-950/90 border border-slate-800 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500/70 focus:ring-1 focus:ring-amber-500/40 transition-colors"
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                    tabIndex={-1}
                    aria-label="Mostrar u ocultar contraseña"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 disabled:opacity-60 disabled:cursor-not-allowed text-slate-950 font-semibold text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 transition-all"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Verificando acceso...
                  </>
                ) : (
                  <>
                    <Layers className="w-4 h-4" />
                    Ingresar al Estudio
                  </>
                )}
              </button>
            </form>

            {/* Collapsible Demo Credentials Box */}
            <div className="mt-6 pt-5 border-t border-slate-800/80">
              <button
                type="button"
                onClick={() => setShowDemoInfo((prev) => !prev)}
                className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                  Acceso inicial Super Admin (Demo)
                </span>
                {showDemoInfo ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              {showDemoInfo && (
                <div className="mt-3 p-3.5 rounded-xl bg-slate-950/80 border border-slate-800/90 space-y-2.5">
                  <div className="grid grid-cols-1 gap-1 text-[11px] font-mono">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Correo:</span>
                      <span className="text-cyan-300 select-all">
                        admin@construct3d.local
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Clave:</span>
                      <span className="text-amber-300 select-all">
                        Admin123!
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAutofillDemo}
                    className="w-full py-1.5 px-3 rounded-lg bg-slate-800/90 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-cyan-300 hover:text-cyan-200 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Autocompletar credenciales
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
