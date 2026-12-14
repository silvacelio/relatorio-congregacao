import React from 'react';
import {
  Bell,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  FileSpreadsheet,
  NotebookPen,
  Sparkles,
} from 'lucide-react';
import {
  AppTab,
  ServiceReport,
  UserNotification,
  UserProfile,
  WeekSchedule,
  WeekWorkbook,
} from '../types';
import { countScheduleFilled, formatShortDate } from '../utils/workbookTemplates';

interface HomeViewProps {
  profile: UserProfile | null;
  isElder: boolean;
  weeks: WeekWorkbook[];
  selectedWeekIndex: number;
  onSelectWeekIndex: (idx: number) => void;
  workbook?: WeekWorkbook;
  schedule?: WeekSchedule;
  notifications: UserNotification[];
  unconfirmedServiceReports?: ServiceReport[];
  onNavigateTab: (tab: AppTab) => void;
  onOpenNoteForPart: (partId: string, partTitle: string) => void;
  onSeedInitialData: () => Promise<void>;
  onCreateBlankWeek: () => void;
  onDuplicateNextWeek?: (workbook: WeekWorkbook) => Promise<void>;
  onOpenPortalSelector?: () => void;
  participantsCount?: number;
  isSeeding: boolean;
}

interface PersonalAssignment {
  partId: string;
  partTitle: string;
  roleLabel: string;
  room?: string;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  isElder,
  weeks,
  selectedWeekIndex,
  onSelectWeekIndex,
  workbook,
  schedule,
  notifications,
  unconfirmedServiceReports = [],
  onNavigateTab,
  onOpenNoteForPart,
  onSeedInitialData,
  onCreateBlankWeek,
  onDuplicateNextWeek,
  onOpenPortalSelector,
  participantsCount = 0,
  isSeeding,
}) => {
  const [duplicating, setDuplicating] = React.useState(false);
  const unreadCount = notifications.filter((n) => !n.read).length;
  const fillStats = countScheduleFilled(schedule, workbook);

  const myParticipantId = profile?.participantId || '';
  const myNameLower = (profile?.displayName || '').trim().toLowerCase();

  const matchesMe = (pid?: string, pname?: string) => {
    if (myParticipantId && pid === myParticipantId) return true;
    if (myNameLower && pname && pname.trim().toLowerCase() === myNameLower) return true;
    return false;
  };

  const myAssignments: PersonalAssignment[] = [];
  if (schedule) {
    if (matchesMe(schedule.chairmanId, schedule.chairmanName)) {
      myAssignments.push({ partId: 'presidente', partTitle: 'Presidente da Reunião', roleLabel: 'Presidência' });
    }
    if (matchesMe(schedule.openingPrayerId, schedule.openingPrayerName)) {
      myAssignments.push({ partId: 'oracao-inicial', partTitle: 'Oração Inicial', roleLabel: 'Oração' });
    }
    if (matchesMe(schedule.closingPrayerId, schedule.closingPrayerName)) {
      myAssignments.push({ partId: 'oracao-final', partTitle: 'Oração Final', roleLabel: 'Oração' });
    }
    schedule.treasuresAssignments.forEach((a) => {
      if (matchesMe(a.participantId, a.participantName)) {
        myAssignments.push({ partId: a.partId, partTitle: a.partTitle, roleLabel: 'Tesouros da Palavra' });
      }
    });
    schedule.ministryAssignments.forEach((a) => {
      if (matchesMe(a.studentId, a.studentName)) {
        myAssignments.push({
          partId: a.partId,
          partTitle: a.partTitle,
          roleLabel: a.assistantName ? `Estudante (com ${a.assistantName})` : 'Estudante',
          room: a.room,
        });
      }
      if (matchesMe(a.assistantId, a.assistantName)) {
        myAssignments.push({
          partId: a.partId,
          partTitle: a.partTitle,
          roleLabel: `Ajudante de ${a.studentName || 'Estudante'}`,
          room: a.room,
        });
      }
    });
    schedule.christianLifeAssignments.forEach((a) => {
      if (matchesMe(a.participantId, a.participantName)) {
        myAssignments.push({ partId: a.partId, partTitle: a.partTitle, roleLabel: 'Nossa Vida Cristã' });
      }
    });
    if (matchesMe(schedule.cbsConductorId, schedule.cbsConductorName)) {
      myAssignments.push({
        partId: 'cbs-dirigente',
        partTitle: 'Estudo Bíblico de Congregação',
        roleLabel: 'Dirigente',
      });
    }
    if (matchesMe(schedule.cbsReaderId, schedule.cbsReaderName)) {
      myAssignments.push({
        partId: 'cbs-leitor',
        partTitle: 'Estudo Bíblico de Congregação',
        roleLabel: 'Leitor',
      });
    }
  }

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Congregação José dos Reis · {isElder ? 'Acesso de Ancião' : 'Acesso de Leitura e Preparação'}
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white text-balance">
              Olá, {profile?.displayName || 'Irmão'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            {onOpenPortalSelector && (
              <button
                type="button"
                onClick={onOpenPortalSelector}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-sm font-semibold flex items-center gap-2 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">Apostila / Relatório</span>
              </button>
            )}

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab('mais')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-sm font-medium flex items-center gap-2.5 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">
                  {unreadCount} {unreadCount === 1 ? 'nova notificação' : 'novas notificações'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Week Selector */}
        {weeks.length > 0 && workbook && (
          <div className="mt-5 pt-5 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={selectedWeekIndex >= weeks.length - 1}
              onClick={() => onSelectWeekIndex(selectedWeekIndex + 1)}
              aria-label="Semana anterior"
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 text-sm font-medium disabled:opacity-40 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Anterior</span>
            </button>

            <div className="text-center min-w-0">
              <div className="flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono-num">{formatShortDate(workbook.startDate)}</span>
                <span aria-hidden="true">·</span>
                <span>{workbook.status === 'publicada' ? 'Publicada' : 'Rascunho'}</span>
              </div>
              <p className="mt-0.5 text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                {workbook.weekLabel}
              </p>
            </div>

            <button
              type="button"
              disabled={selectedWeekIndex <= 0}
              onClick={() => onSelectWeekIndex(selectedWeekIndex - 1)}
              aria-label="Próxima semana"
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 text-sm font-medium disabled:opacity-40 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <span className="hidden sm:inline">Próxima</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {workbook && (
          <div className="mt-4 pt-4 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <span>
                <strong className="font-mono-num text-slate-900 dark:text-white">{weeks.length}</strong> escala(s)
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-mono-num text-slate-900 dark:text-white">{participantsCount}</strong> irmãos
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-mono-num text-[#0e6ba8] dark:text-[#58b4ec]">
                  {fillStats.filled}/{fillStats.total}
                </strong>{' '}
                preenchidos nesta semana
              </span>
            </div>

            {isElder && onDuplicateNextWeek && (
              <button
                type="button"
                disabled={duplicating}
                onClick={async () => {
                  setDuplicating(true);
                  try {
                    await onDuplicateNextWeek(workbook);
                  } finally {
                    setDuplicating(false);
                  }
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Copy className="w-4 h-4 text-[#0e6ba8] dark:text-[#3898d4]" />
                <span>{duplicating ? 'Duplicando...' : 'Duplicar para próxima semana'}</span>
              </button>
            )}
          </div>
        )}
      </section>

      {isElder && unconfirmedServiceReports.length > 0 && (
        <section
          aria-label="Relatórios de serviço recebidos aguardando confirmação"
          className="rounded-2xl bg-emerald-50/95 dark:bg-emerald-950/45 border border-emerald-200 dark:border-emerald-800 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-100 font-bold text-sm sm:text-base">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                {unconfirmedServiceReports.length === 1
                  ? '1 relatório de serviço recebido aguardando conferência'
                  : `${unconfirmedServiceReports.length} relatórios de serviço recebidos aguardando conferência`}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-emerald-800 dark:text-emerald-200 leading-relaxed">
              Últimos envios:{' '}
              {unconfirmedServiceReports
                .slice(0, 4)
                .map((r) => `${r.publisherName} (${r.month})`)
                .join(' · ')}
              {unconfirmedServiceReports.length > 4
                ? ` e mais ${unconfirmedServiceReports.length - 4}`
                : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('relatorios')}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ver e Confirmar em Relatórios
          </button>
        </section>
      )}

      {/* Empty State / Elder Quick Start */}
      {weeks.length === 0 && (
        <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 text-center space-y-4">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Nenhuma semana cadastrada ainda
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
            {isElder
              ? 'Como ancião, você pode iniciar carregando uma semana de exemplo com participantes base da congregação ou criar uma semana em branco para preencher.'
              : 'Os anciãos ainda estão preparando a primeira semana da Apostila Vida e Ministério. Assim que for publicada, ela aparecerá aqui automaticamente.'}
          </p>

          {isElder && (
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                disabled={isSeeding}
                onClick={onSeedInitialData}
                className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                <span>{isSeeding ? 'Preparando...' : 'Carregar Modelo Inicial da Congregação'}</span>
              </button>
              <button
                type="button"
                onClick={onCreateBlankWeek}
                className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                Criar Semana em Branco
              </button>
            </div>
          )}
        </section>
      )}

      {/* Main 2-column grid on desktop */}
      {workbook && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Card 1: Minhas Designações */}
          <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Minhas Designações nesta Semana
                </h2>
                <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                  {myAssignments.length} {myAssignments.length === 1 ? 'parte' : 'partes'}
                </span>
              </div>

              {myAssignments.length === 0 ? (
                <div className="py-6 text-center sm:text-left space-y-2">
                  <p className="text-base text-slate-700 dark:text-slate-200">
                    Você não possui designações marcadas para esta semana.
                  </p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Aproveite a Apostila para preparar seus comentários e leitura bíblica.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {myAssignments.map((item, idx) => (
                    <li key={`${item.partId}-${idx}`} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                          <p className="text-base font-semibold text-slate-900 dark:text-white">
                            {item.partTitle}
                          </p>
                          <p className="text-sm text-slate-600 dark:text-slate-300">
                            {item.roleLabel}
                            {item.room ? ` · Sala ${item.room}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenNoteForPart(item.partId, item.partTitle)}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0e6ba8]/10 dark:bg-[#3898d4]/15 text-[#0e6ba8] dark:text-[#58b4ec] font-medium text-sm flex items-center justify-center gap-2 hover:bg-[#0e6ba8]/20 transition-colors shrink-0 cursor-pointer"
                        >
                          <NotebookPen className="w-4 h-4" />
                          <span>Minhas Notas</span>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onNavigateTab('escala')}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ClipboardList className="w-4 h-4 text-[#0e6ba8] dark:text-[#3898d4]" />
                <span>Ver Escala Completa</span>
              </button>
            </div>
          </section>

          {/* Card 2: Resumo da Reunião & Atalho da Apostila */}
          <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Resumo da Apostila da Semana
              </h2>

              <dl className="divide-y divide-slate-200/70 dark:divide-slate-800 text-sm sm:text-base">
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400">Leitura da Bíblia</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white text-right">
                    {workbook.bibleReading || 'A preencher'}
                  </dd>
                </div>
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400">Cânticos</dt>
                  <dd className="font-mono-num font-semibold text-slate-900 dark:text-white text-right">
                    {workbook.openingSong || '—'} · {workbook.transitionSong || '—'} ·{' '}
                    {workbook.closingSong || '—'}
                  </dd>
                </div>
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400">Presidente</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white text-right">
                    {schedule?.chairmanName || 'Não escalado'}
                  </dd>
                </div>
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400">Estudo Bíblico</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white text-right">
                    {workbook.cbsLesson || workbook.cbsPublication || 'A preencher'}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onNavigateTab('apostila')}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>Abrir Apostila e Preparação Pessoal</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
