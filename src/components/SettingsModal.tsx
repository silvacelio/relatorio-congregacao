import {
  AlertCircle,
  Download,
  Eye,
  EyeOff,
  Lock,
  Settings,
  Shield,
  Upload,
  User,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import { PortalSettings, UserProfile } from '../types';

interface SettingsModalProps {
  portalSettings: PortalSettings;
  currentUserProfile?: UserProfile | null;
  onClose: () => void;
  onSaveSettings: (next: PortalSettings) => Promise<boolean>;
  onLockPortal: () => void;
  onExportBackup?: () => Promise<void>;
  onRestoreBackup?: (file: File) => Promise<boolean>;
}

export function SettingsModal({
  portalSettings,
  currentUserProfile,
  onClose,
  onSaveSettings,
  onLockPortal,
  onExportBackup,
  onRestoreBackup,
}: SettingsModalProps) {
  const [accessCode, setAccessCode] = useState(portalSettings.accessCode);
  const [recoveryCode, setRecoveryCode] = useState(portalSettings.recoveryCode);
  const [showAccess, setShowAccess] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isAdmin = !currentUserProfile || currentUserProfile.role === 'administrador';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!isAdmin) {
      setErrorMsg('Apenas o Administrador pode alterar os códigos de acesso da congregação.');
      return;
    }

    const cleanAccess = accessCode.trim();
    const cleanRecovery = recoveryCode.trim();

    if (cleanAccess.length < 4) {
      setErrorMsg('O código de acesso deve ter pelo menos 4 caracteres.');
      return;
    }

    if (cleanRecovery.length < 4) {
      setErrorMsg('O código de recuperação deve ter pelo menos 4 caracteres.');
      return;
    }

    setSaving(true);
    const ok = await onSaveSettings({
      ...portalSettings,
      accessCode: cleanAccess,
      recoveryCode: cleanRecovery,
    });
    setSaving(false);

    if (ok) {
      setSuccessMsg('Códigos de acesso atualizados com sucesso!');
      setTimeout(() => onClose(), 1200);
    } else {
      setErrorMsg('Erro ao salvar configurações no banco. Tente novamente.');
    }
  };

  const handleExportClick = async () => {
    if (!onExportBackup) return;
    try {
      setExporting(true);
      setErrorMsg(null);
      await onExportBackup();
      setSuccessMsg('Backup completo exportado com sucesso!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao exportar backup.';
      setErrorMsg(msg);
    } finally {
      setExporting(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onRestoreBackup) return;

    if (!window.confirm('Deseja realmente restaurar os dados deste arquivo de backup? Registros com o mesmo ID serão atualizados com segurança.')) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    try {
      setRestoring(true);
      setErrorMsg(null);
      const ok = await onRestoreBackup(file);
      if (ok) {
        setSuccessMsg('Backup restaurado e sincronizado com o banco de dados!');
        setTimeout(() => onClose(), 1500);
      } else {
        setErrorMsg('Falha ao restaurar o arquivo de backup.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao processar o arquivo de backup.';
      setErrorMsg(msg);
    } finally {
      setRestoring(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const getRoleLabel = (role?: string) => {
    switch (role) {
      case 'administrador':
        return 'Administrador (Acesso Total)';
      case 'secretario':
        return 'Secretário (Relatórios e Cadastros)';
      case 'coordenador':
        return 'Coordenador (Visão Geral e Relatórios)';
      default:
        return 'Usuário Autorizado';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/70 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg shadow-2xl overflow-hidden my-8">
        {/* Cabeçalho */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <h2 id="settings-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
              Segurança e Configurações
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Card Usuário Atual */}
          {currentUserProfile && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {currentUserProfile.fullName || currentUserProfile.email}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {currentUserProfile.email}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300 shrink-0">
                {getRoleLabel(currentUserProfile.role)}
              </span>
            </div>
          )}

          {/* Seção 1: Backup e Restauração */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
              <Shield className="w-3.5 h-3.5 text-emerald-600" />
              <span>Backup e Proteção de Dados</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Exporte uma cópia completa de todos os publicadores, relatórios, grupos, visitas e assistência em formato JSON.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {onExportBackup && (
                <button
                  type="button"
                  onClick={handleExportClick}
                  disabled={exporting}
                  className="h-9 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
                >
                  <Download className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>{exporting ? 'Gerando backup...' : 'Exportar Backup (.json)'}</span>
                </button>
              )}

              {isAdmin && onRestoreBackup && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={restoring}
                    className="h-9 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
                  >
                    <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{restoring ? 'Restaurando dados...' : 'Restaurar Backup (.json)'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* Seção 2: Código Congregacional */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
              <Lock className="w-3.5 h-3.5 text-blue-600" />
              <span>Códigos de Acesso da Congregação</span>
            </div>

            <div>
              <label
                htmlFor="settings-access-code"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Código de Acesso Congregacional
              </label>
              <div className="relative">
                <input
                  id="settings-access-code"
                  type={showAccess ? 'text' : 'password'}
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  disabled={!isAdmin}
                  required
                  className="w-full h-10 pl-3 pr-10 text-sm font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowAccess((prev) => !prev)}
                  tabIndex={-1}
                  aria-label={showAccess ? 'Ocultar código' : 'Mostrar código'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showAccess ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-recovery-code"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Código de Recuperação (emergência)
              </label>
              <div className="relative">
                <input
                  id="settings-recovery-code"
                  type={showRecovery ? 'text' : 'password'}
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  disabled={!isAdmin}
                  required
                  className="w-full h-10 pl-3 pr-10 text-sm font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowRecovery((prev) => !prev)}
                  tabIndex={-1}
                  aria-label={showRecovery ? 'Ocultar código' : 'Mostrar código'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showRecovery ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {!isAdmin && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                * Apenas o Administrador pode modificar os códigos da congregação.
              </p>
            )}

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
                {successMsg}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onLockPortal}
                className="h-9 px-3.5 text-xs font-semibold text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-lg hover:bg-red-100 dark:hover:bg-red-950/80 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Lock className="w-3.5 h-3.5" />
                Encerrar Sessão / Bloquear
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-4 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Fechar
                </button>
                {isAdmin && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-9 px-4 text-xs font-semibold text-white bg-blue-700 dark:bg-blue-600 rounded-lg hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    {saving ? 'Salvando...' : 'Salvar Códigos'}
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
