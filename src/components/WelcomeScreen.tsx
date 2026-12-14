import React, { useState } from 'react';
import { BookOpen, FileSpreadsheet, Moon, Sun, Type, X } from 'lucide-react';
import { FontScale, ThemeMode, UserRole } from '../types';
import { PortalSelectorModal } from './PortalSelectorModal';
import { PWAInstallButton } from './PWAInstallButton';

interface WelcomeScreenProps {
  theme: ThemeMode;
  fontScale: FontScale;
  isSigningIn: boolean;
  authError: string | null;
  openedViaReportsLink?: boolean;
  onToggleTheme: () => void;
  onChangeFontScale: (scale: FontScale) => void;
  onSignIn: () => void;
  onSignInForReports?: () => void;
  onOpenDirectReports?: () => void;
  onCreateAccount: (payload: { displayName: string; requestedCategory: UserRole }) => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  theme,
  fontScale,
  isSigningIn,
  authError,
  openedViaReportsLink = false,
  onToggleTheme,
  onChangeFontScale,
  onSignIn,
  onSignInForReports,
  onOpenDirectReports,
  onCreateAccount,
}) => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPortalModal, setShowPortalModal] = useState(() => {
    if (openedViaReportsLink) return false;
    try {
      return sessionStorage.getItem('jvm_portal_selector_seen') !== '1';
    } catch {
      return true;
    }
  });
  const [displayName, setDisplayName] = useState('');
  const [requestedCategory, setRequestedCategory] = useState<UserRole>('estudante');
  const [formError, setFormError] = useState('');

  const dismissPortalModal = () => {
    try {
      sessionStorage.setItem('jvm_portal_selector_seen', '1');
    } catch {
      // Ignore storage errors
    }
    setShowPortalModal(false);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      setFormError('Por favor, informe seu nome completo (mínimo 2 letras).');
      return;
    }
    setFormError('');
    onCreateAccount({ displayName: trimmed, requestedCategory });
  };

  return (
    <div className="relative z-10 min-h-screen flex flex-col justify-between px-4 py-6 sm:px-6 lg:px-8">
      {/* Subtle Top Controls for Seniors (Font Size Segmented + Theme + Install) */}
      <header className="w-full max-w-5xl mx-auto flex flex-wrap items-center justify-end gap-2.5">
        <PWAInstallButton variant="compact" />
        <div
          role="group"
          aria-label="Tamanho da letra"
          className="inline-flex items-center rounded-xl bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 p-1 gap-1"
        >
          <span className="pl-2 pr-1 text-xs font-medium text-slate-500 dark:text-slate-400 hidden sm:inline-flex items-center gap-1">
            <Type className="w-3.5 h-3.5 text-[#0e6ba8] dark:text-[#3898d4]" />
            Letra:
          </span>
          {(
            [
              { id: 'normal', label: 'Padrão' },
              { id: 'large', label: 'Grande' },
              { id: 'xlarge', label: 'Extra' },
            ] as { id: FontScale; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeFontScale(opt.id)}
              aria-pressed={fontScale === opt.id}
              className={`min-h-[38px] px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                fontScale === opt.id
                  ? 'bg-[#0e6ba8] text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
          className="min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 text-sm font-medium flex items-center justify-center gap-2 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline whitespace-nowrap">Claro</span>
            </>
          ) : (
            <>
              <Moon className="w-4 h-4 text-[#0e6ba8]" />
              <span className="hidden sm:inline whitespace-nowrap">Escuro</span>
            </>
          )}
        </button>
      </header>

      {/* Center Floating Identity Card */}
      <main className="w-full max-w-lg mx-auto my-auto py-8">
        <section
          aria-label="Apresentação da Congregação"
          className="rounded-3xl bg-white/88 dark:bg-slate-900/88 backdrop-blur-xl border border-white/80 dark:border-slate-700/70 shadow-xl shadow-slate-900/8 dark:shadow-black/40 p-7 sm:p-10 text-center"
        >
          <div className="mx-auto mb-5 w-14 h-14 rounded-2xl bg-[#0e6ba8]/10 dark:bg-[#3898d4]/15 flex items-center justify-center text-[#0e6ba8] dark:text-[#3898d4]">
            {openedViaReportsLink ? (
              <FileSpreadsheet className="w-7 h-7 text-emerald-600 dark:text-emerald-400" strokeWidth={2} />
            ) : (
              <BookOpen className="w-7 h-7" strokeWidth={2} />
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            {openedViaReportsLink ? '📱 Relatório Mensal' : '📖 Apostila Vida e Ministério'}
          </h1>

          {/* Elegant Floating Congregation Highlight */}
          <div className="my-6 py-4 border-y border-slate-200/90 dark:border-slate-700/80">
            <p className="text-lg sm:text-xl font-semibold tracking-tight text-[#0e6ba8] dark:text-[#58b4ec]">
              Congregação José dos Reis
            </p>
          </div>

          <p className="text-base text-slate-700 dark:text-slate-200 leading-relaxed max-w-md mx-auto">
            {openedViaReportsLink
              ? 'Envio rápido do Relatório de Serviço de Campo diretamente no sistema da congregação.'
              : 'Organize designações, escalas, preparação das reuniões e anotações pessoais em um só lugar.'}
          </p>

          {openedViaReportsLink && (
            <div className="mt-5 p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100 text-sm text-left">
              <strong>Acesso direto ao formulário:</strong> toque no botão abaixo para entrar com sua conta Google e abrir apenas o formulário de envio do relatório.
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="mt-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm text-left"
            >
              {authError}
            </div>
          )}

          <div className="mt-8 flex flex-col gap-3">
            {onOpenDirectReports && (
              <button
                type="button"
                onClick={onOpenDirectReports}
                className="w-full min-h-[52px] px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-base flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition-all active:scale-[0.99] cursor-pointer"
              >
                <FileSpreadsheet className="w-5 h-5 shrink-0" />
                <span>Enviar Relatório (sem precisar de conta)</span>
              </button>
            )}

            <button
              type="button"
              disabled={isSigningIn}
              onClick={openedViaReportsLink && onSignInForReports ? onSignInForReports : onSignIn}
              className="w-full min-h-[52px] px-6 py-3 rounded-2xl bg-[#0e6ba8] hover:bg-[#0b588c] dark:bg-[#2c88c4] dark:hover:bg-[#3898d4] text-white font-semibold text-base shadow-md shadow-[#0e6ba8]/20 transition-all active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              {isSigningIn
                ? 'Conectando...'
                : openedViaReportsLink
                ? 'Entrar como Ancião / Secretário'
                : 'Entrar (Apostila e Painel)'}
            </button>

            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => setShowCreateModal(true)}
              className="w-full min-h-[52px] px-6 py-3 rounded-2xl bg-slate-100/90 hover:bg-slate-200/90 dark:bg-slate-800/90 dark:hover:bg-slate-700/90 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 font-semibold text-base transition-all active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              Criar Conta
            </button>

            {!openedViaReportsLink && (
              <button
                type="button"
                disabled={isSigningIn}
                onClick={() => setShowPortalModal(true)}
                className="w-full min-h-[46px] px-6 py-2.5 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>Escolher entre Apostila ou Relatório</span>
              </button>
            )}
          </div>

          <div className="mt-5 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              Acesso simples com sua conta Google · Protege os nomes dos irmãos da congregação contra acesso externo.
            </p>
            {!openedViaReportsLink && (
              <p className="text-slate-500 dark:text-slate-400">
                Para irmãos idosos: ative <strong>Letra Grande / Extra</strong> acima e, na escala, toque em <strong>Leitura Fácil</strong>. Suas partes também podem ser enviadas diretamente pelo WhatsApp ou em bilhete S-89.
              </p>
            )}
          </div>
        </section>
      </main>

      <footer className="w-full max-w-5xl mx-auto text-center text-xs text-slate-600 dark:text-slate-400">
        Congregação José dos Reis · Vida e Ministério Cristão
      </footer>

      {/* Create Account Modal */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-account-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between gap-4">
              <h2
                id="create-account-title"
                className="text-xl font-bold text-slate-900 dark:text-white"
              >
                Criar Conta na Congregação
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Fechar"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Informe seu nome como é conhecido na congregação para facilitar o vínculo com suas designações. Em seguida, escolha sua conta Google.
            </p>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="register-name"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Seu Nome Completo
                </label>
                <input
                  id="register-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ex.: João Batista da Silva"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-base focus:outline-none focus:ring-2 focus:ring-[#0e6ba8]"
                />
              </div>

              <div>
                <label
                  htmlFor="register-category"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Como você participa na congregação?
                </label>
                <select
                  id="register-category"
                  value={requestedCategory}
                  onChange={(e) => setRequestedCategory(e.target.value as UserRole)}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-base focus:outline-none focus:ring-2 focus:ring-[#0e6ba8]"
                >
                  <option value="estudante">Estudante (Escola do Ministério)</option>
                  <option value="publicador">Publicador / Irmão da Congregação</option>
                  <option value="servo_ministerial">Servo Ministerial</option>
                  <option value="anciao">Ancião (sujeito à confirmação)</option>
                </select>
              </div>

              {formError && (
                <p className="text-sm text-rose-600 dark:text-rose-400">{formError}</p>
              )}

              <div className="pt-2 flex flex-col gap-2.5">
                <button
                  type="submit"
                  disabled={isSigningIn}
                  className="w-full min-h-[50px] rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white font-semibold text-base transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSigningIn ? 'Abrindo Google...' : 'Continuar com Google'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="w-full min-h-[44px] rounded-xl text-slate-600 dark:text-slate-300 font-medium text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PortalSelectorModal
        isOpen={showPortalModal}
        mode="guest"
        isSigningIn={isSigningIn}
        onClose={dismissPortalModal}
        onSelectApostila={() => {
          dismissPortalModal();
          onSignIn();
        }}
        onCreateAccount={() => {
          dismissPortalModal();
          setShowCreateModal(true);
        }}
        onSelectRelatoriosApp={() => {
          dismissPortalModal();
          if (onOpenDirectReports) {
            onOpenDirectReports();
          } else if (onSignInForReports) {
            onSignInForReports();
          } else {
            onSignIn();
          }
        }}
      />
    </div>
  );
};
