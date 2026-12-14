import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Download,
  FileDown,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { MeetingAttendance } from '../types';
import {
  exportAttendancePdf,
  getDefaultServiceYearId,
  getServiceYearOptions,
} from '../utils/s21Pdf';

interface AssistenciaPanelProps {
  records: MeetingAttendance[];
  initialMonthKey: string;
  onSaveAttendance: (payload: Omit<MeetingAttendance, 'updatedBy' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteAttendance: (monthKey: string) => Promise<void>;
}

function clampWeeks(arr?: number[]): number[] {
  const out = [0, 0, 0, 0, 0];
  if (Array.isArray(arr)) {
    for (let i = 0; i < 5; i += 1) {
      const n = Number(arr[i]);
      out[i] = Number.isFinite(n) && n >= 0 ? Math.min(2000, Math.round(n)) : 0;
    }
  }
  return out;
}

export const AssistenciaPanel: React.FC<AssistenciaPanelProps> = ({
  records,
  initialMonthKey,
  onSaveAttendance,
  onDeleteAttendance,
}) => {
  const serviceYearOptions = useMemo(() => getServiceYearOptions(), []);
  const [selectedYearId, setSelectedYearId] = useState<string>(() => getDefaultServiceYearId());

  const selectedYear = useMemo(
    () =>
      serviceYearOptions.find((y) => y.id === selectedYearId) ||
      serviceYearOptions[1] ||
      serviceYearOptions[0],
    [serviceYearOptions, selectedYearId]
  );

  const [monthKey, setMonthKey] = useState<string>(() => {
    if (/^[0-9]{4}-[0-9]{2}$/.test(initialMonthKey)) return initialMonthKey;
    return selectedYear.months[0]?.value || '2026-12';
  });

  const recordByMonth = useMemo(() => {
    const map = new Map<string, MeetingAttendance>();
    records.forEach((r) => map.set(r.monthKey, r));
    return map;
  }, [records]);

  const [midweekWeeks, setMidweekWeeks] = useState<number[]>([0, 0, 0, 0, 0]);
  const [midweekMeetings, setMidweekMeetings] = useState<number>(0);
  const [midweekTotal, setMidweekTotal] = useState<number>(0);

  const [weekendWeeks, setWeekendWeeks] = useState<number[]>([0, 0, 0, 0, 0]);
  const [weekendMeetings, setWeekendMeetings] = useState<number>(0);
  const [weekendTotal, setWeekendTotal] = useState<number>(0);

  const [notes, setNotes] = useState<string>('');
  const [saving, setSaving] = useState(false);

  // Sync form when switching month or when Firestore updates arrive
  useEffect(() => {
    const existing = recordByMonth.get(monthKey);
    if (existing) {
      setMidweekWeeks(clampWeeks(existing.midweekWeeks));
      setMidweekMeetings(Number(existing.midweekMeetings) || 0);
      setMidweekTotal(Number(existing.midweekTotal) || 0);
      setWeekendWeeks(clampWeeks(existing.weekendWeeks));
      setWeekendMeetings(Number(existing.weekendMeetings) || 0);
      setWeekendTotal(Number(existing.weekendTotal) || 0);
      setNotes(existing.notes || '');
    } else {
      setMidweekWeeks([0, 0, 0, 0, 0]);
      setMidweekMeetings(0);
      setMidweekTotal(0);
      setWeekendWeeks([0, 0, 0, 0, 0]);
      setWeekendMeetings(0);
      setWeekendTotal(0);
      setNotes('');
    }
  }, [monthKey, recordByMonth]);

  const handleChangeWeekValue = (
    kind: 'midweek' | 'weekend',
    weekIdx: number,
    rawVal: string
  ) => {
    const clean = Math.max(0, Math.min(2000, Math.round(Number(rawVal) || 0)));
    if (kind === 'midweek') {
      const next = [...midweekWeeks];
      next[weekIdx] = clean;
      setMidweekWeeks(next);
      const nonZero = next.filter((n) => n > 0);
      setMidweekMeetings(nonZero.length);
      setMidweekTotal(next.reduce((acc, n) => acc + n, 0));
    } else {
      const next = [...weekendWeeks];
      next[weekIdx] = clean;
      setWeekendWeeks(next);
      const nonZero = next.filter((n) => n > 0);
      setWeekendMeetings(nonZero.length);
      setWeekendTotal(next.reduce((acc, n) => acc + n, 0));
    }
  };

  const midweekAvg =
    midweekMeetings > 0 ? Math.round(midweekTotal / midweekMeetings) : 0;
  const weekendAvg =
    weekendMeetings > 0 ? Math.round(weekendTotal / weekendMeetings) : 0;

  const yearSummary = useMemo(() => {
    let midMeet = 0;
    let midTot = 0;
    let wkMeet = 0;
    let wkTot = 0;
    let filledMonths = 0;

    selectedYear.months.forEach((m) => {
      const rec = recordByMonth.get(m.value);
      if (rec) {
        filledMonths += 1;
        midMeet += Number(rec.midweekMeetings) || 0;
        midTot += Number(rec.midweekTotal) || 0;
        wkMeet += Number(rec.weekendMeetings) || 0;
        wkTot += Number(rec.weekendTotal) || 0;
      }
    });

    return {
      filledMonths,
      midMeet,
      midTot,
      midAvg: midMeet > 0 ? Math.round(midTot / midMeet) : 0,
      wkMeet,
      wkTot,
      wkAvg: wkMeet > 0 ? Math.round(wkTot / wkMeet) : 0,
    };
  }, [selectedYear, recordByMonth]);

  const activeMonthLabel =
    selectedYear.months.find((m) => m.value === monthKey)?.label ?? monthKey;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveAttendance({
        monthKey,
        midweekWeeks: clampWeeks(midweekWeeks),
        midweekMeetings: Math.max(0, Math.min(10, Math.round(midweekMeetings) || 0)),
        midweekTotal: Math.max(0, Math.min(10000, Math.round(midweekTotal) || 0)),
        weekendWeeks: clampWeeks(weekendWeeks),
        weekendMeetings: Math.max(0, Math.min(10, Math.round(weekendMeetings) || 0)),
        weekendTotal: Math.max(0, Math.min(10000, Math.round(weekendTotal) || 0)),
        notes: notes.trim().slice(0, 500),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Mes',
      'Reunioes Meio Semana',
      'Total Meio Semana',
      'Media Meio Semana',
      'Reunioes Fim Semana',
      'Total Fim Semana',
      'Media Fim Semana',
      'Observacoes',
    ];
    const rows = selectedYear.months.map((m) => {
      const rec = recordByMonth.get(m.value);
      const midM = rec?.midweekMeetings || 0;
      const midT = rec?.midweekTotal || 0;
      const wkM = rec?.weekendMeetings || 0;
      const wkT = rec?.weekendTotal || 0;
      return [
        `"${m.label}"`,
        String(midM),
        String(midT),
        String(midM > 0 ? Math.round(midT / midM) : 0),
        String(wkM),
        String(wkT),
        String(wkM > 0 ? Math.round(wkT / wkM) : 0),
        `"${(rec?.notes || '').replace(/"/g, '""')}"`,
      ].join(',');
    });
    const csv = ['\uFEFF' + header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `assistencia-reunioes-${selectedYear.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header & KPI Strip */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Assistência às Reuniões (S-88)</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Registre a assistência semanal ou o total do mês para o meio e fim de semana. Sincronizado para todos os anciãos e o secretário.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Selecionar Ano de Serviço da Assistência"
              value={selectedYearId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedYearId(nextId);
                const nextYear = serviceYearOptions.find((y) => y.id === nextId);
                if (nextYear && !nextYear.months.some((m) => m.value === monthKey)) {
                  setMonthKey(nextYear.months[0]?.value || monthKey);
                }
              }}
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white"
            >
              {serviceYearOptions.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Exportar CSV</span>
            </button>

            <button
              type="button"
              onClick={() => exportAttendancePdf(records, selectedYear)}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileDown className="w-4 h-4 shrink-0" />
              <span>Baixar PDF S-88</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Média Meio de Semana ({selectedYear.id})
            </p>
            <p className="mt-1 text-2xl font-bold text-[#0e6ba8] dark:text-[#58b4ec] tabular-nums">
              {yearSummary.midAvg}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              {yearSummary.midMeet} reuniões · Total {yearSummary.midTot}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Média Fim de Semana ({selectedYear.id})
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {yearSummary.wkAvg}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              {yearSummary.wkMeet} reuniões · Total {yearSummary.wkTot}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Meses Registrados no Ano
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {yearSummary.filledMonths}/12
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Pronto para visita do SC e S-88
            </p>
          </div>
        </div>
      </section>

      {/* Monthly Input Form + Annual Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Lançar Mês: {activeMonthLabel}</span>
            </h3>
            {recordByMonth.has(monthKey) && (
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Salvo
              </span>
            )}
          </div>

          <div>
            <label
              htmlFor="attendance-month-select"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Mês de Referência
            </label>
            <select
              id="attendance-month-select"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              {selectedYear.months.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* Midweek Box */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#0e6ba8] dark:text-[#58b4ec]">
                Meio de Semana (Vida e Ministério)
              </p>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                Média: {midweekAvg}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {midweekWeeks.map((val, idx) => (
                <div key={idx}>
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5 text-center">
                    Sem {idx + 1}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="2000"
                    value={val || ''}
                    placeholder="0"
                    onChange={(e) => handleChangeWeekValue('midweek', idx, e.target.value)}
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-center text-xs font-semibold text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nº de Reuniões
                </label>
                <input
                  type="number"
                  min="0"
                  max="10"
                  value={midweekMeetings}
                  onChange={(e) => setMidweekMeetings(Number(e.target.value))}
                  className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-semibold text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Total Presentes
                </label>
                <input
                  type="number"
                  min="0"
                  max="10000"
                  value={midweekTotal}
                  onChange={(e) => setMidweekTotal(Number(e.target.value))}
                  className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-semibold text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Weekend Box */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                Fim de Semana (Discurso e Sentinela)
              </p>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                Média: {weekendAvg}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {weekendWeeks.map((val, idx) => (
                <div key={idx}>
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5 text-center">
                    Sem {idx + 1}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="2000"
                    value={val || ''}
                    placeholder="0"
                    onChange={(e) => handleChangeWeekValue('weekend', idx, e.target.value)}
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-center text-xs font-semibold text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nº de Reuniões
                </label>
                <input
                  type="number"
                  min="0"
                  max="10"
                  value={weekendMeetings}
                  onChange={(e) => setWeekendMeetings(Number(e.target.value))}
                  className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-semibold text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Total Presentes
                </label>
                <input
                  type="number"
                  min="0"
                  max="10000"
                  value={weekendTotal}
                  onChange={(e) => setWeekendTotal(Number(e.target.value))}
                  className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-semibold text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="attendance-notes"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Observações (assembleia, congresso, visita, celebração...)
            </label>
            <textarea
              id="attendance-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opcional..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{saving ? 'Salvando...' : 'Salvar Assistência do Mês'}</span>
          </button>
        </form>

        {/* Annual S-88 Table */}
        <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Quadro Anual — {selectedYear.label}
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Clique em um mês para editar
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="border-b-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-2.5 font-bold">Mês</th>
                  <th className="py-2.5 px-2.5 font-bold text-right">Meio (Reun.)</th>
                  <th className="py-2.5 px-2.5 font-bold text-right">Média Meio</th>
                  <th className="py-2.5 px-2.5 font-bold text-right">Fim (Reun.)</th>
                  <th className="py-2.5 px-2.5 font-bold text-right">Média Fim</th>
                  <th className="py-2.5 px-2.5 font-bold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {selectedYear.months.map((m) => {
                  const rec = recordByMonth.get(m.value);
                  const isActiveRow = m.value === monthKey;
                  const midM = rec?.midweekMeetings || 0;
                  const midT = rec?.midweekTotal || 0;
                  const wkM = rec?.weekendMeetings || 0;
                  const wkT = rec?.weekendTotal || 0;
                  const midAvgRow = midM > 0 ? Math.round(midT / midM) : 0;
                  const wkAvgRow = wkM > 0 ? Math.round(wkT / wkM) : 0;

                  return (
                    <tr
                      key={m.value}
                      onClick={() => setMonthKey(m.value)}
                      className={`cursor-pointer transition-colors ${
                        isActiveRow
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2.5 px-2.5 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {m.label}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-slate-600 dark:text-slate-300">
                        {rec ? `${midM} (${midT})` : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-bold text-[#0e6ba8] dark:text-[#58b4ec]">
                        {rec && midM > 0 ? midAvgRow : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-slate-600 dark:text-slate-300">
                        {rec ? `${wkM} (${wkT})` : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-bold text-emerald-700 dark:text-emerald-400">
                        {rec && wkM > 0 ? wkAvgRow : '—'}
                      </td>
                      <td
                        className="py-2.5 px-2.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setMonthKey(m.value)}
                            className="min-h-[30px] px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            {rec ? 'Editar' : 'Lançar'}
                          </button>
                          {rec && (
                            <button
                              type="button"
                              onClick={() => void onDeleteAttendance(rec.monthKey)}
                              title={`Remover assistência de ${m.label}`}
                              aria-label={`Remover assistência de ${m.label}`}
                              className="min-h-[30px] min-w-[30px] rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 font-bold text-emerald-900 dark:text-emerald-200">
                  <td className="py-3 px-2.5">MÉDIA ANUAL</td>
                  <td className="py-3 px-2.5 text-right">
                    {yearSummary.midMeet} ({yearSummary.midTot})
                  </td>
                  <td className="py-3 px-2.5 text-right">{yearSummary.midAvg}</td>
                  <td className="py-3 px-2.5 text-right">
                    {yearSummary.wkMeet} ({yearSummary.wkTot})
                  </td>
                  <td className="py-3 px-2.5 text-right">{yearSummary.wkAvg}</td>
                  <td className="py-3 px-2.5 text-right">{yearSummary.filledMonths}/12</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
