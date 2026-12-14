import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Plus,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { GroupVisit } from '../types';
import { resolveFieldGroupName } from '../utils/workbookTemplates';

interface VisitasGruposPanelProps {
  visits: GroupVisit[];
  groups: { groupNumber: number; name: string; overseerName: string }[];
  onSaveVisit: (
    payload: Omit<GroupVisit, 'updatedBy' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onDeleteVisit: (visitId: string) => Promise<void>;
}

function formatDatePt(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const VisitasGruposPanel: React.FC<VisitasGruposPanelProps> = ({
  visits,
  groups,
  onSaveVisit,
  onDeleteVisit,
}) => {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [groupNumber, setGroupNumber] = useState<number>(1);
  const [visitDate, setVisitDate] = useState<string>(todayIso);
  const [status, setStatus] = useState<'agendada' | 'realizada'>('agendada');
  const [overseerName, setOverseerName] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [groupFilter, setGroupFilter] = useState<'todos' | number>('todos');
  const [saving, setSaving] = useState(false);

  const selectedGroupInfo = useMemo(
    () => groups.find((g) => g.groupNumber === groupNumber),
    [groups, groupNumber]
  );

  // Per-group summary card (last visit done + next scheduled)
  const groupSummaryCards = useMemo(() => {
    return [1, 2, 3, 4, 5].map((num) => {
      const gInfo = groups.find((g) => g.groupNumber === num);
      const groupName = resolveFieldGroupName(num, gInfo?.name);
      const groupVisits = visits
        .filter((v) => v.groupNumber === num)
        .sort((a, b) => b.visitDate.localeCompare(a.visitDate));
      const lastRealized = groupVisits.find((v) => v.status === 'realizada') ?? null;
      const nextScheduled =
        groupVisits
          .filter((v) => v.status === 'agendada')
          .sort((a, b) => a.visitDate.localeCompare(b.visitDate))[0] ?? null;

      return {
        groupNumber: num,
        groupName,
        overseerName: gInfo?.overseerName || '',
        lastRealized,
        nextScheduled,
        totalCount: groupVisits.length,
      };
    });
  }, [groups, visits]);

  const filteredVisits = useMemo(() => {
    return visits
      .filter((v) => (groupFilter === 'todos' ? true : v.groupNumber === groupFilter))
      .sort((a, b) => b.visitDate.localeCompare(a.visitDate));
  }, [visits, groupFilter]);

  const resetForm = () => {
    setEditingId(null);
    setGroupNumber(1);
    setVisitDate(todayIso);
    setStatus('agendada');
    setOverseerName('');
    setNotes('');
  };

  const handleEdit = (v: GroupVisit) => {
    setEditingId(v.id);
    setGroupNumber(v.groupNumber);
    setVisitDate(v.visitDate);
    setStatus(v.status);
    setOverseerName(v.overseerName || '');
    setNotes(v.notes || '');
  };

  const handleQuickMarkDone = async (v: GroupVisit) => {
    await onSaveVisit({
      id: v.id,
      groupNumber: v.groupNumber,
      groupName: v.groupName,
      visitDate: v.visitDate,
      status: 'realizada',
      overseerName: v.overseerName,
      notes: v.notes,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const id =
        editingId ||
        `vg-${groupNumber}-${visitDate}-${Math.random().toString(36).slice(2, 6)}`;
      const gName = resolveFieldGroupName(groupNumber, selectedGroupInfo?.name);
      await onSaveVisit({
        id,
        groupNumber,
        groupName: gName,
        visitDate,
        status,
        overseerName: overseerName.trim() || selectedGroupInfo?.overseerName || '',
        notes: notes.trim(),
      });
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['Grupo', 'Data', 'Status', 'Responsavel/Dirigente', 'Observacoes'];
    const rows = filteredVisits.map((v) => [
      `"${v.groupName.replace(/"/g, '""')}"`,
      formatDatePt(v.visitDate),
      v.status === 'realizada' ? 'Realizada' : 'Agendada',
      `"${(v.overseerName || '').replace(/"/g, '""')}"`,
      `"${(v.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csv = ['\uFEFF' + header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'visitas-grupos-de-servico.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Overview Cards of the 5 Groups */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-[#0e6ba8] dark:text-[#58b4ec] shrink-0" />
              <span>Visitas aos 5 Grupos de Serviço</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Acompanhe visitas agendadas e realizadas aos grupos de campo. (A visita do Superintendente de Circuito continua também na aba <strong>Mais → Visita do SC</strong>.)
            </p>
          </div>

          <button
            type="button"
            disabled={filteredVisits.length === 0}
            onClick={handleExportCsv}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Exportar CSV</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
          {groupSummaryCards.map((card) => {
            const isFiltered = groupFilter === card.groupNumber;
            return (
              <div
                key={card.groupNumber}
                className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
                  isFiltered
                    ? 'border-[#0e6ba8] bg-sky-50/70 dark:bg-sky-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/35'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {card.groupName}
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setGroupFilter(isFiltered ? 'todos' : card.groupNumber)
                      }
                      className={`min-h-[26px] px-2 py-0.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        isFiltered
                          ? 'bg-[#0e6ba8] text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isFiltered ? 'Todos' : 'Filtrar'}
                    </button>
                  </div>
                  {card.overseerName && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      Dirigente: {card.overseerName}
                    </p>
                  )}
                </div>

                <div className="space-y-1 text-[11px]">
                  <p className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      Última:{' '}
                      {card.lastRealized ? formatDatePt(card.lastRealized.visitDate) : 'Nenhuma'}
                    </span>
                  </p>
                  <p className="flex items-center gap-1 text-amber-700 dark:text-amber-400">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      Próxima:{' '}
                      {card.nextScheduled
                        ? formatDatePt(card.nextScheduled.visitDate)
                        : 'Não agendada'}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setGroupNumber(card.groupNumber);
                    setOverseerName(card.overseerName);
                  }}
                  className="w-full min-h-[34px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Registrar Visita</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Form + History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{editingId ? 'Editar Visita' : 'Nova Visita ao Grupo'}</span>
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Cancelar edição
              </button>
            )}
          </div>

          <div>
            <label
              htmlFor="visit-group-select"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Grupo de Serviço
            </label>
            <select
              id="visit-group-select"
              value={groupNumber}
              onChange={(e) => setGroupNumber(Number(e.target.value))}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              {[1, 2, 3, 4, 5].map((num) => {
                const g = groups.find((item) => item.groupNumber === num);
                return (
                  <option key={num} value={num}>
                    {resolveFieldGroupName(num, g?.name)}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="visit-date-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Data da Visita
              </label>
              <input
                id="visit-date-input"
                type="date"
                required
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="visit-status-select"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Situação
              </label>
              <select
                id="visit-status-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'agendada' | 'realizada')}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
              >
                <option value="agendada">Agendada</option>
                <option value="realizada">Realizada</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="visit-overseer-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Dirigente / Ancião visitante
            </label>
            <input
              id="visit-overseer-input"
              type="text"
              value={overseerName}
              onChange={(e) => setOverseerName(e.target.value)}
              placeholder={selectedGroupInfo?.overseerName || 'Nome do responsável...'}
              maxLength={120}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="visit-notes-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Observações / Pontos encorajadores
            </label>
            <textarea
              id="visit-notes-input"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anotações da visita..."
              maxLength={1000}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{saving ? 'Salvando...' : editingId ? 'Atualizar Visita' : 'Salvar Visita'}</span>
          </button>
        </form>

        {/* Table */}
        <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Histórico de Visitas ({filteredVisits.length})
            </h3>
            {groupFilter !== 'todos' && (
              <button
                type="button"
                onClick={() => setGroupFilter('todos')}
                className="text-xs font-semibold text-[#0e6ba8] dark:text-[#58b4ec] hover:underline self-start sm:self-auto cursor-pointer"
              >
                Mostrar todos os 5 grupos
              </button>
            )}
          </div>

          {filteredVisits.length === 0 ? (
            <div className="py-12 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Nenhuma visita registrada ainda. Use o formulário ao lado para agendar ou registrar uma visita aos grupos.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="border-b-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-2.5 font-bold">Data</th>
                    <th className="py-2.5 px-2.5 font-bold">Grupo</th>
                    <th className="py-2.5 px-2.5 font-bold">Situação</th>
                    <th className="py-2.5 px-2.5 font-bold">Responsável</th>
                    <th className="py-2.5 px-2.5 font-bold">Observações</th>
                    <th className="py-2.5 px-2.5 font-bold text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredVisits.map((v) => (
                    <tr
                      key={v.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-2.5 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatDatePt(v.visitDate)}
                      </td>
                      <td className="py-2.5 px-2.5 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {v.groupName}
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        {v.status === 'realizada' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            Realizada
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            Agendada
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-slate-600 dark:text-slate-300 max-w-[140px] truncate">
                        {v.overseerName || '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-slate-600 dark:text-slate-300 max-w-[200px] truncate">
                        {v.notes || '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {v.status === 'agendada' && (
                            <button
                              type="button"
                              onClick={() => void handleQuickMarkDone(v)}
                              className="min-h-[30px] px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Concluir
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleEdit(v)}
                            title="Editar visita"
                            aria-label="Editar visita"
                            className="min-h-[30px] min-w-[30px] rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-[#0e6ba8] hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteVisit(v.id)}
                            title="Excluir visita"
                            aria-label="Excluir visita"
                            className="min-h-[30px] min-w-[30px] rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
