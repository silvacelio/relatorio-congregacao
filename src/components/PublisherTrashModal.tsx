import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  Calendar,
  FileWarning,
  Lock,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  PermanentDeleteCheckResult,
  TrashedParticipant,
} from '../types';
import {
  CATEGORY_LABELS,
  REGULAR_PIONEER_KEYS,
  canonicalPublisherKey,
} from '../utils/workbookTemplates';

interface MoveToTrashConfirmModalProps {
  isOpen: boolean;
  publisherName: string;
  privilegeText?: string;
  groupName?: string;
  submitting?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

export const MoveToTrashConfirmModal: React.FC<MoveToTrashConfirmModalProps> = ({
  isOpen,
  publisherName,
  privilegeText,
  groupName,
  submitting = false,
  onCancel,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onConfirm(reason.trim());
    setReason('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="move-to-trash-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="move-to-trash-title"
                className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug"
              >
                Deseja mover este publicador para a lixeira?
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setReason('');
              onCancel();
            }}
            aria-label="Fechar confirmação"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 space-y-1">
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            {publisherName}
          </p>
          {(privilegeText || groupName) && (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {[privilegeText, groupName].filter(Boolean).join(' · ')}
            </p>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
            O cadastro será retirado das listas ativas, de Quem Falta, do formulário de envio e dos grupos, permanecendo salvo na lixeira com todo o histórico preservado.
          </p>
        </div>

        <div>
          <label
            htmlFor="trash-reason-input"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Motivo da Exclusão (opcional)
          </label>
          <input
            id="trash-reason-input"
            type="text"
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ex.: Mudou de congregação, Duplicado, Ajuste cadastral..."
            className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          <div className="flex flex-wrap gap-1.5 mt-2">
            {['Mudou de congregação', 'Cadastro duplicado', 'Inativo / afastado'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setReason(preset)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setReason('');
              onCancel();
            }}
            className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>{submitting ? 'Movendo...' : 'Mover para Lixeira'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

function formatDeletionDate(item: TrashedParticipant): string {
  if (item.deletedAtIso) {
    const d = new Date(item.deletedAtIso);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  const ts = item.deletedAt as { seconds?: number } | undefined;
  if (ts && typeof ts.seconds === 'number') {
    const d = new Date(ts.seconds * 1000);
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Data não registrada';
}

function getPreviousPrivilegesLabel(item: TrashedParticipant): string {
  const base = CATEGORY_LABELS[item.category] || 'Publicador';
  const isRegPion =
    typeof item.isRegularPioneer === 'boolean'
      ? item.isRegularPioneer
      : REGULAR_PIONEER_KEYS.has(canonicalPublisherKey(item.name));
  return isRegPion ? `${base} · Pioneiro Regular` : base;
}

interface PublisherTrashPanelProps {
  trashedParticipants: TrashedParticipant[];
  isAdmin: boolean;
  onRestoreParticipant: (trashId: string) => Promise<void>;
  onPermanentDeleteParticipant: (
    item: TrashedParticipant
  ) => Promise<PermanentDeleteCheckResult>;
  onClose?: () => void;
}

export const PublisherTrashPanel: React.FC<PublisherTrashPanelProps> = ({
  trashedParticipants,
  isAdmin,
  onRestoreParticipant,
  onPermanentDeleteParticipant,
  onClose,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [permTarget, setPermTarget] = useState<TrashedParticipant | null>(null);
  const [deletingPerm, setDeletingPerm] = useState(false);
  const [blockedResult, setBlockedResult] = useState<PermanentDeleteCheckResult | null>(null);
  const [permError, setPermError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchTerm
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return [...trashedParticipants]
      .sort((a, b) => (b.deletedAtIso || '').localeCompare(a.deletedAtIso || ''))
      .filter((item) => {
        if (!q) return true;
        const normName = item.name
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        const normReason = (item.deleteReason || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        return normName.includes(q) || normReason.includes(q);
      });
  }, [trashedParticipants, searchTerm]);

  const handleRestore = async (item: TrashedParticipant) => {
    setRestoringId(item.id);
    try {
      await onRestoreParticipant(item.id);
    } finally {
      setRestoringId(null);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!permTarget || !isAdmin) return;
    setDeletingPerm(true);
    setPermError(null);
    try {
      const result = await onPermanentDeleteParticipant(permTarget);
      if (result.blocked) {
        setBlockedResult(result);
      } else if (result.deleted) {
        setPermTarget(null);
        setBlockedResult(null);
      } else {
        setPermError('Não foi possível concluir a exclusão permanente. Tente novamente.');
      }
    } catch {
      setPermError('Não foi possível excluir permanentemente este cadastro. Verifique sua conexão e permissões.');
    } finally {
      setDeletingPerm(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Lixeira de Publicadores ({trashedParticipants.length})</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Cadastros removidos temporariamente com sincronização em nuvem entre Administrador, Secretário e Coordenador.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <X className="w-4 h-4" />
            <span>Fechar Lixeira</span>
          </button>
        )}
      </div>

      {!isAdmin && (
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            Você pode consultar e <strong>Restaurar</strong> cadastros da lixeira. A exclusão permanente é exclusiva do Administrador.
          </span>
        </div>
      )}

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Pesquisar por nome do publicador na lixeira..."
          className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="py-10 text-center space-y-2 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
          <Trash2 className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {trashedParticipants.length === 0
              ? 'A lixeira de publicadores está vazia.'
              : 'Nenhum publicador encontrado na pesquisa.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {filtered.map((item) => {
            const isRestoring = restoringId === item.id;
            return (
              <div
                key={item.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-bold text-slate-900 dark:text-white">
                      {item.name}
                    </p>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {getPreviousPrivilegesLabel(item)}
                    </span>
                    {item.previousGroupName && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {item.previousGroupName}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      <span>
                        <strong>Excluído em:</strong> {formatDeletionDate(item)}
                      </span>
                    </span>
                    <span>
                      <strong>Motivo:</strong>{' '}
                      {item.deleteReason ? item.deleteReason : 'Não informado'}
                    </span>
                    {item.deletedByName && (
                      <span>
                        <strong>Por:</strong> {item.deletedByName}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={() => void handleRestore(item)}
                    className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <ArchiveRestore className="w-4 h-4 shrink-0" />
                    <span>{isRestoring ? 'Restaurando...' : 'Restaurar'}</span>
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setBlockedResult(null);
                        setPermError(null);
                        setPermTarget(item);
                      }}
                      className="min-h-[42px] px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4 shrink-0" />
                      <span>Excluir Permanentemente</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Admin-only Permanent Delete Confirmation & History Block Modal */}
      {isAdmin && permTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="perm-delete-title"
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            {blockedResult?.blocked ? (
              <>
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <FileWarning className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3
                      id="perm-delete-title"
                      className="text-lg font-bold text-slate-900 dark:text-white"
                    >
                      Exclusão Definitiva Bloqueada
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Existem registros históricos vinculados a <strong>{permTarget.name}</strong>. Para preservar a integridade dos dados da congregação, o histórico não é apagado automaticamente.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3.5 space-y-2">
                  <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    Registros que precisam ser preservados ou tratados antes:
                  </p>
                  <ul className="space-y-1.5 text-xs text-amber-950 dark:text-amber-100">
                    {blockedResult.reasons.map((r, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="font-bold">•</span>
                        <span>
                          <strong>{r.label}:</strong> {r.detail}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      const target = permTarget;
                      setBlockedResult(null);
                      setPermTarget(null);
                      await handleRestore(target);
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArchiveRestore className="w-4 h-4" />
                    <span>Restaurar Cadastro</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBlockedResult(null);
                      setPermTarget(null);
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-xl bg-rose-600/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h3
                      id="perm-delete-title"
                      className="text-lg font-bold text-rose-700 dark:text-rose-400"
                    >
                      ATENÇÃO!
                    </h3>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                      Esta ação é irreversível.
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-200">
                      Deseja excluir permanentemente este cadastro?
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs text-rose-900 dark:text-rose-100 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span>
                    Cadastro selecionado: <strong>{permTarget.name}</strong>
                  </span>
                </div>

                {permError && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                    {permError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={deletingPerm}
                    onClick={() => {
                      setBlockedResult(null);
                      setPermError(null);
                      setPermTarget(null);
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-60"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={deletingPerm}
                    onClick={() => void handleConfirmPermanentDelete()}
                    className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {deletingPerm ? 'Verificando e excluindo...' : 'Confirmar Exclusão'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface PublisherTrashModalProps extends PublisherTrashPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PublisherTrashModal: React.FC<PublisherTrashModalProps> = ({
  isOpen,
  onClose,
  ...panelProps
}) => {
  if (!isOpen) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lixeira de Publicadores"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-3xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="p-5 sm:p-6 overflow-y-auto">
          <PublisherTrashPanel {...panelProps} onClose={onClose} />
        </div>
      </div>
    </div>
  );
};
