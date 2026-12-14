import React, { useState } from 'react';
import { Download, Laptop, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideMode, setGuideMode] = useState<'ios' | 'desktop' | null>(null);

  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (isIOS) {
      setGuideMode('ios');
      return;
    }
    setGuideMode('desktop');
  };

  if (variant === 'compact' && !isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={() => void handleAction()}
          aria-label="Instalar aplicativo no dispositivo"
          className="min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">
            {isIOS ? 'Instalar no iPhone' : 'Instalar App'}
          </span>
          <span className="sm:hidden">Instalar</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleAction()}
          className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-between gap-3 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2.5 text-left">
            <Laptop className="w-4 h-4 shrink-0" />
            <span>
              {isInstallable
                ? 'Instalar App no Notebook ou Celular'
                : isIOS
                ? 'Instalar App no iPhone / iPad'
                : 'Instalar App no Notebook'}
            </span>
          </span>
          <Download className="w-4 h-4 shrink-0" />
        </button>
      )}

      {guideMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4 text-left">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                  {guideMode === 'ios' ? (
                    <Smartphone className="w-5 h-5" />
                  ) : (
                    <Laptop className="w-5 h-5" />
                  )}
                </div>
                <h3
                  id="pwa-guide-title"
                  className="text-lg font-bold text-slate-900 dark:text-white"
                >
                  {guideMode === 'ios'
                    ? 'Instalar no iPhone / iPad'
                    : 'Instalar no Notebook ou Celular'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGuideMode(null)}
                aria-label="Fechar instruções"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {guideMode === 'ios' ? (
              <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200 list-decimal pl-5 leading-relaxed">
                <li>
                  No navegador <strong>Safari</strong>, toque no botão{' '}
                  <strong>Compartilhar</strong> (quadrado com seta para cima).
                </li>
                <li>
                  Role a lista e toque em <strong>Adicionar à Tela de Início</strong>.
                </li>
                <li>
                  Toque em <strong>Adicionar</strong> no canto superior direito para criar o ícone do aplicativo.
                </li>
              </ol>
            ) : (
              <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                <p>
                  Quando acessar pelo endereço público{' '}
                  <strong className="text-[#0e6ba8] dark:text-[#58b4ec]">
                    congregacao-jose-dos-reis.vercel.app
                  </strong>
                  :
                </p>
                <ol className="space-y-2 list-decimal pl-5">
                  <li>
                    <strong>Google Chrome:</strong> clique nos <strong>3 pontinhos (⋮)</strong> no canto superior direito → <strong>Transmitir, salvar e compartilhar</strong> → <strong>Instalar página como app...</strong>
                  </li>
                  <li>
                    <strong>Microsoft Edge:</strong> clique nos <strong>3 pontinhos (⋯)</strong> → <strong>Aplicativos</strong> → <strong>Instalar este site como um aplicativo</strong>.
                  </li>
                  <li>
                    <strong>Celular Android:</strong> toque nos <strong>3 pontinhos (⋮)</strong> do Chrome → <strong>Instalar aplicativo</strong>.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setGuideMode(null)}
              className="w-full min-h-[46px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Modo offline — usando dados em cache</span>
    </div>
  );
};
