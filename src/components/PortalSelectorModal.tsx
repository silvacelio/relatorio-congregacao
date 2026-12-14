import React from 'react';
import { ArrowRight, BookOpen, FileSpreadsheet, X } from 'lucide-react';

interface PortalSelectorModalProps {
  isOpen: boolean;
  mode: 'authenticated' | 'guest';
  isSigningIn?: boolean;
  onClose: () => void;
  onSelectApostila: () => void;
  onSelectRelatoriosApp: () => void;
  onCreateAccount?: () => void;
}

export const PortalSelectorModal: React.FC<PortalSelectorModalProps> = ({
  isOpen,
  mode,
  isSigningIn = false,
  onClose,
  onSelectApostila,
  onSelectRelatoriosApp,
  onCreateAccount,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="portal-selector-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0e6ba8] dark:text-[#58b4ec]">
              Congregação José dos Reis
            </p>
            <h2
              id="portal-selector-title"
              className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white text-balance"
            >
              Qual sistema deseja acessar?
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Tudo está unificado neste mesmo aplicativo. Escolha por onde começar:
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de escolha"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
          {/* Option 1: Apostila Vida e Ministério */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[#0e6ba8]/12 dark:bg-[#3898d4]/20 flex items-center justify-center text-[#0e6ba8] dark:text-[#58b4ec]">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Apostila Vida e Ministério
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Designações da semana, escalas, preparação pessoal, oradores e visita do superintendente.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={isSigningIn}
                onClick={onSelectApostila}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>{mode === 'guest' ? 'Entrar na Apostila' : 'Abrir Apostila'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              {mode === 'guest' && onCreateAccount && (
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={onCreateAccount}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
                >
                  Criar Conta com Google
                </button>
              )}
            </div>
          </div>

          {/* Option 2: Relatório da Congregação */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-600/12 dark:bg-emerald-500/20 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Relatórios e Cartões S-21
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Envio do relatório mensal, 5 grupos de serviço, Cartões S-21 e Assistência às Reuniões.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={isSigningIn}
                onClick={onSelectRelatoriosApp}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>{mode === 'guest' ? 'Enviar Relatório (sem conta)' : 'Abrir Aba Relatórios'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        </div>

        <div className="pt-1 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Continuar nesta tela
          </button>
        </div>
      </div>
    </div>
  );
};
