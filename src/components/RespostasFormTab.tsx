import { Check, Inbox, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ActivityReport, PendingSelfReport, PrivilegeType, Publisher } from '../types';
import { formatMonthLabel, formatTimestampPtBr, normalizeText } from '../utils/formatters';

interface RespostasFormTabProps {
  monthKey: string;
  publishers: Publisher[];
  reports: ActivityReport[];
  pendingReports?: PendingSelfReport[];
  registeredNamesNorm: Set<string>;
  onAddReport: () => void;
  onEditReport: (report: ActivityReport) => void;
  onDeleteReport: (id: string) => void;
  onConfirmPendingReport?: (item: PendingSelfReport) => void;
  onRejectPendingReport?: (id: string) => void;
}

export function RespostasFormTab({
  monthKey,
  publishers,
  reports,
  pendingReports = [],
  registeredNamesNorm,
  onAddReport,
  onEditReport,
  onDeleteReport,
  onConfirmPendingReport,
  onRejectPendingReport,
}: RespostasFormTabProps) {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'hours'>('recent');

  const [editingPendingId, setEditingPendingId] = useState<string | null>(null);
  const [editParticipated, setEditParticipated] = useState(true);
  const [editHoursStr, setEditHoursStr] = useState('');
  const [editStudiesStr, setEditStudiesStr] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const publisherByNormName = useMemo(() => {
    const map = new Map<string, Publisher>();
    publishers.forEach((p) => map.set(normalizeText(p.name), p));
    return map;
  }, [publishers]);

  const awaitingConfirmation = useMemo(() => {
    return pendingReports
      .filter((item) => item.status === 'pendente')
      .slice()
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }, [pendingReports]);

  const startEditingPending = (item: PendingSelfReport) => {
    setEditingPendingId(item.id);
    setEditParticipated(item.participated);
    setEditHoursStr(item.hours !== null && item.hours !== undefined ? String(item.hours) : '');
    setEditStudiesStr(
      item.bibleStudies !== null && item.bibleStudies !== undefined
        ? String(item.bibleStudies)
        : '',
    );
    setEditNotes(item.notes ?? '');
  };

  const confirmEditedPending = (item: PendingSelfReport) => {
    if (!onConfirmPendingReport) return;
    const matchedPub = publisherByNormName.get(normalizeText(item.publisherName));
    const isItemPioneer =
      item.privilegeSnapshot === 'Pioneiro Auxiliar' ||
      item.privilegeSnapshot === 'Pioneiro Regular' ||
      Boolean(matchedPub?.isRegularPioneer);
    const parsedHours =
      editHoursStr.trim() === '' ? null : Math.max(0, Math.round(Number(editHoursStr)));
    const parsedStudies =
      editStudiesStr.trim() === '' ? null : Math.max(0, Math.round(Number(editStudiesStr)));

    const updatedItem: PendingSelfReport = {
      ...item,
      participated: isItemPioneer ? (parsedHours ?? 0) > 0 : editParticipated,
      hours: isItemPioneer && Number.isFinite(parsedHours) ? parsedHours : null,
      bibleStudies: Number.isFinite(parsedStudies) ? parsedStudies : null,
      notes: editNotes.trim(),
    };
    setEditingPendingId(null);
    onConfirmPendingReport(updatedItem);
  };

  const monthReports = useMemo(() => {
    const normQuery = normalizeText(search);
    const filtered = reports
      .filter((r) => r.monthKey === monthKey)
      .filter((r) => {
        if (!normQuery) return true;
        return (
          normalizeText(r.publisherName).includes(normQuery) ||
          normalizeText(r.notes).includes(normQuery)
        );
      });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'name') {
        return a.publisherName.localeCompare(b.publisherName, 'pt-BR');
      }
      if (sortBy === 'hours') {
        return (b.hours ?? -1) - (a.hours ?? -1);
      }
      return b.timestamp.localeCompare(a.timestamp);
    });
  }, [reports, monthKey, search, sortBy]);

  return (
    <div className="space-y-6">
      {awaitingConfirmation.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border-2 border-amber-300 dark:border-amber-700 rounded-lg overflow-hidden shadow-sm">
          <div className="p-4 bg-amber-50/80 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Inbox className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                Recebidos pelo Link — Aguardando Confirmação do Secretário
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-amber-500 text-white">
                  {awaitingConfirmation.length}
                </span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Confira os dados enviados pelos irmãos e clique em <strong>Confirmar</strong> para registrar definitivamente no mês.
              </p>
            </div>
          </div>

          <div className="p-4 space-y-3">
            {awaitingConfirmation.map((item) => {
              const matchedPub = publisherByNormName.get(normalizeText(item.publisherName));
              const isItemPioneer =
                item.privilegeSnapshot === 'Pioneiro Auxiliar' ||
                item.privilegeSnapshot === 'Pioneiro Regular' ||
                Boolean(matchedPub?.isRegularPioneer);
              const isEditing = editingPendingId === item.id;

              return (
                <div
                  key={item.id}
                  className="border border-amber-200 dark:border-amber-800/80 bg-amber-50/30 dark:bg-amber-950/20 rounded-lg p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                          {item.publisherName}
                        </span>
                        <span className="text-xs font-medium px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                          {item.privilegeSnapshot}
                        </span>
                        {matchedPub?.group && (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            • {matchedPub.group}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Mês: <strong>{formatMonthLabel(item.monthKey)}</strong> • Enviado em{' '}
                        {formatTimestampPtBr(item.submittedAt)}
                      </p>
                    </div>

                    {!isEditing && (
                      <div className="flex flex-wrap items-center gap-2">
                        {onConfirmPendingReport && (
                          <button
                            type="button"
                            onClick={() => onConfirmPendingReport(item)}
                            className="h-9 px-3.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Check className="w-4 h-4" />
                            Confirmar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEditingPending(item)}
                          className="h-9 px-3 rounded-md bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Editar
                        </button>
                        {onRejectPendingReport && (
                          <button
                            type="button"
                            onClick={() => onRejectPendingReport(item.id)}
                            className="h-9 px-3 rounded-md bg-white dark:bg-slate-800 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Descartar
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {isItemPioneer ? (
                          <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                              Horas
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={editHoursStr}
                              onChange={(e) => setEditHoursStr(e.target.value)}
                              className="w-full h-9 px-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                            />
                          </div>
                        ) : (
                          <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                              Participou?
                            </label>
                            <select
                              value={editParticipated ? 'sim' : 'nao'}
                              onChange={(e) => setEditParticipated(e.target.value === 'sim')}
                              className="w-full h-9 px-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                            >
                              <option value="sim">Sim</option>
                              <option value="nao">Não</option>
                            </select>
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Estudos Bíblicos
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editStudiesStr}
                            onChange={(e) => setEditStudiesStr(e.target.value)}
                            className="w-full h-9 px-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Observações
                          </label>
                          <input
                            type="text"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            className="w-full h-9 px-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPendingId(null)}
                          className="h-8 px-3 rounded text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => confirmEditedPending(item)}
                          className="h-8 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Salvar e Confirmar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-slate-900/70 rounded-md px-3.5 py-2 border border-slate-200/80 dark:border-slate-800">
                      {isItemPioneer ? (
                        <span>
                          <strong>Horas:</strong> {item.hours ?? 0}
                        </span>
                      ) : (
                        <span>
                          <strong>Participou:</strong> {item.participated ? 'Sim' : 'Não'}
                        </span>
                      )}
                      <span>
                        <strong>Estudos Bíblicos:</strong> {item.bibleStudies ?? 0}
                      </span>
                      {item.notes && (
                        <span className="w-full sm:w-auto">
                          <strong>Obs.:</strong> {item.notes}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Respostas ao Formulário — {formatMonthLabel(monthKey)}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Registros individuais recebidos no mês, preservando o privilégio histórico do momento do envio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar resposta..."
                className="w-full h-9 pl-9 pr-3 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recent' | 'name' | 'hours')}
              aria-label="Ordenar respostas"
              className="h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="recent">Mais recentes</option>
              <option value="name">Ordem alfabética</option>
              <option value="hours">Maior carga horária</option>
            </select>

            <button
              type="button"
              onClick={onAddReport}
              className="h-9 px-4 text-xs font-medium text-white bg-blue-700 dark:bg-blue-600 rounded-md hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nova Resposta
            </button>
          </div>
        </div>

        {monthReports.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Nenhuma resposta registrada em {formatMonthLabel(monthKey)}
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Lance a primeira atividade ministerial pelo formulário ou importe respostas de uma planilha/Word.
            </p>
            <button
              type="button"
              onClick={onAddReport}
              className="mt-4 px-4 py-2 text-sm font-medium text-white bg-blue-700 dark:bg-blue-600 rounded-md hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lançar Primeira Resposta
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-violet-950 dark:bg-violet-950/90 text-white text-xs font-medium">
                  <th className="py-2.5 px-4 whitespace-nowrap">Carimbo de data/hora</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">NOME</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Privilégio</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Participou esse mês</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Horas (pioneiro)</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Estudos Bíblicos</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Observações</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {monthReports.map((report) => {
                  const isRegistered = registeredNamesNorm.has(normalizeText(report.publisherName));
                  const currentPub = publisherByNormName.get(normalizeText(report.publisherName));
                  const displayPrivilege: PrivilegeType =
                    report.privilegeSnapshot ?? currentPub?.privilege ?? 'Publicador';

                  return (
                    <tr key={report.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatTimestampPtBr(report.timestamp)}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                        <div className="flex items-center gap-2">
                          <span>{report.publisherName}</span>
                          {!isRegistered && (
                            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                              (Fora do cadastro)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {displayPrivilege}
                      </td>
                      <td className="py-2.5 px-4">
                        {report.participated ? (
                          <span className="inline-block px-2 py-0.5 text-xs font-semibold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 rounded border border-emerald-200 dark:border-emerald-800">
                            Sim
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded border border-slate-200 dark:border-slate-700">
                            Não
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {report.hours !== null ? report.hours : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {report.bibleStudies !== null ? report.bibleStudies : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-xs truncate" title={report.notes}>
                        {report.notes}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditReport(report)}
                            aria-label={`Editar resposta de ${report.publisherName}`}
                            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteReport(report.id)}
                            aria-label={`Excluir resposta de ${report.publisherName}`}
                            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
