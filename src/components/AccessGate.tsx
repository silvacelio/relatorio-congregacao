import { AlertCircle, Eye, EyeOff, KeyRound, Lock, Mail, Moon, ShieldCheck, Sun } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { authSignInPortal } from '../lib/supabase';
import { PortalSettings, UserProfile } from '../types';

interface AccessGateProps {
  isDark: boolean;
  onToggleDark: () => void;
  onSignIn?: (
    email: string,
    pass: string,
    accessCode: string,
  ) => Promise<{ success: boolean; error?: string }>;
  onAuthenticated?: (profile: UserProfile) => void;
  // Compatibilidade com props anteriores durante transição
  portalSettings?: PortalSettings;
  loadingSettings?: boolean;
  onUnlock?: () => void;
  onUpdateAccessCode?: (newCode: string) => Promise<boolean>;
}

export function AccessGate({
  isDark,
  onToggleDark,
  onSignIn,
  onAuthenticated,
  onUnlock,
}: AccessGateProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showAccessCode, setShowAccessCode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanEmail = email.trim();
    const cleanPass = password.trim();
    const cleanCode = accessCode.trim();

    if (!cleanEmail) {
      setErrorMessage('Informe seu e-mail de acesso.');
      return;
    }
    if (!cleanPass) {
      setErrorMessage('Informe sua senha.');
      return;
    }
    if (!cleanCode) {
      setErrorMessage('Informe o Código de Acesso da Congregação (PortalJDR26).');
      return;
    }

    setLoading(true);

    try {
      if (onSignIn) {
        const result = await onSignIn(cleanEmail, cleanPass, cleanCode);
        if (!result.success) {
          setErrorMessage(result.error || 'Credenciais inválidas.');
        }
      } else {
        // Fallback direto via Supabase Auth + RPC
        const { profile } = await authSignInPortal(cleanEmail, cleanPass, cleanCode);
        if (onAuthenticated) {
          onAuthenticated(profile);
        }
        if (onUnlock) {
          onUnlock();
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao autenticar.';
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between p-4 transition-colors">
      {/* Botão de Tema no Topo */}
      <div className="max-w-md w-full mx-auto flex justify-end pt-2">
        <button
          type="button"
          onClick={onToggleDark}
          aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
          className="h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
        >
          {isDark ? (
            <Sun className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-slate-600" />
          )}
          {isDark ? 'Modo Claro' : 'Modo Escuro'}
        </button>
      </div>

      {/* Card Central de Login */}
      <div className="max-w-md w-full mx-auto my-auto">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-blue-700 dark:text-blue-400 mb-3 shadow-inner">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Relatório Congregação
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Acesso exclusivo para Administrador, Secretário e Coordenador
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Campo E-mail */}
            <div>
              <label
                htmlFor="access-email"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                E-mail Cadastrado
              </label>
              <div className="relative">
                <input
                  id="access-email"
                  type="email"
                  autoComplete="email"
                  placeholder="exemplo@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  required
                  className="w-full h-11 pl-10 pr-3 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-50"
                />
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Campo Senha */}
            <div>
              <label
                htmlFor="access-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Senha
              </label>
              <div className="relative">
                <input
                  id="access-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Sua senha do Supabase"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  required
                  className="w-full h-11 pl-10 pr-10 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-50"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  tabIndex={-1}
                  aria-label={showPassword ? 'Ocultar senha' : 'Ver senha'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Campo Código Congregacional */}
            <div>
              <label
                htmlFor="access-code"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Código de Acesso Congregacional
              </label>
              <div className="relative">
                <input
                  id="access-code"
                  type={showAccessCode ? 'text' : 'password'}
                  placeholder="PortalJDR26"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  disabled={loading}
                  required
                  className="w-full h-11 pl-10 pr-10 text-sm font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-50"
                />
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <button
                  type="button"
                  onClick={() => setShowAccessCode((prev) => !prev)}
                  tabIndex={-1}
                  aria-label={showAccessCode ? 'Ocultar código' : 'Ver código'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showAccessCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Mensagem de Erro */}
            {errorMessage && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Botão Entrar */}
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 px-4 text-sm font-semibold text-white bg-blue-700 dark:bg-blue-600 rounded-lg hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Verificando autorização...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Entrar no Sistema</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Rodapé Informativo */}
      <div className="max-w-md w-full mx-auto text-center pb-2 text-[11px] text-slate-500 dark:text-slate-400">
        Acesso restrito e criptografado via Supabase Authentication & RLS.
      </div>
    </div>
  );
}
