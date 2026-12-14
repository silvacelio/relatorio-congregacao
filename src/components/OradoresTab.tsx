import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Calendar,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { SpeakerAssignment } from '../types';

interface OradoresTabProps {
  isElder: boolean;
  assignments: SpeakerAssignment[];
  onSaveAssignment: (assignment: Omit<SpeakerAssignment, 'id'>) => Promise<void>;
  onDeleteAssignment: (id: string) => Promise<void>;
}

export const OFFICIAL_TALK_THEMES: { number: number; title: string }[] = [
  { number: 1, title: 'Quem é o verdadeiro Deus?' },
  { number: 2, title: 'Você vai sobreviver aos últimos dias?' },
  { number: 3, title: 'Sirva a Jeová, o Deus da liberdade' },
  { number: 4, title: 'O governo de quem trará paz mundial?' },
  { number: 5, title: 'Como encontrar direção em um mundo confuso' },
  { number: 6, title: 'O fim da religião falsa está próximo' },
  { number: 7, title: 'Imite a misericórdia de Jeová' },
  { number: 8, title: 'Viva para fazer a vontade de Deus' },
  { number: 9, title: 'Escute e faça o que a Bíblia diz' },
  { number: 10, title: 'Seja honesto em tudo' },
  { number: 11, title: 'Imite a Jesus e não faça parte do mundo' },
  { number: 12, title: 'Deus quer que você respeite quem tem autoridade' },
  { number: 13, title: 'Qual o ponto de vista de Deus sobre o sexo e o casamento?' },
  { number: 14, title: 'Um povo puro e limpo honra a Jeová' },
  { number: 15, title: 'Faça o bem a todos' },
  { number: 16, title: 'Seja cada vez mais amigo de Jeová' },
  { number: 17, title: 'Onde encontrar verdadeira ajuda em tempo de aflição?' },
  { number: 18, title: 'Cultive a paz com os outros' },
  { number: 19, title: 'Como você pode saber o seu futuro?' },
  { number: 20, title: 'Como vencer o mal com o bem' },
  { number: 21, title: 'Tenha fé no poder da oração' },
  { number: 22, title: 'Como a modéstia protege você' },
  { number: 23, title: 'A família feliz — como construí-la' },
  { number: 24, title: 'Discurso descontinuado / substituído' },
  { number: 25, title: 'Dá a sua vida o melhor sentido?' },
  { number: 31, title: 'Você tem consciência da sua necessidade espiritual?' },
  { number: 36, title: 'Será que a vida é só isso?' },
  { number: 55, title: 'Você está fazendo um bom nome perante Deus?' },
  { number: 56, title: 'Existe um líder em quem você pode confiar?' },
  { number: 58, title: 'Quem são os verdadeiros seguidores de Cristo?' },
  { number: 73, title: 'Você tem um coração sábio?' },
  { number: 119, title: 'Por que é benéfico que os cristãos vivam separados do mundo' },
  { number: 123, title: 'Por que os cristãos têm de ser diferentes?' },
  { number: 165, title: 'Os valores de quem você preza?' },
];

export const OradoresTab: React.FC<OradoresTabProps> = ({
  isElder,
  assignments,
  onSaveAssignment,
  onDeleteAssignment,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'escala' | 'temas'>('escala');
  const [searchTerm, setSearchTerm] = useState('');
  const [themeSearch, setThemeSearch] = useState('');

  const [date, setDate] = useState('');
  const [month, setMonth] = useState('Janeiro 2027');
  const [congregation, setCongregation] = useState('Local');
  const [speakerName, setSpeakerName] = useState('');
  const [themeNumber, setThemeNumber] = useState<number>(1);
  const [themeText, setThemeText] = useState('Quem é o verdadeiro Deus?');
  const [invitedCongregation, setInvitedCongregation] = useState('Local');
  const [submitting, setSubmitting] = useState(false);

  const handleThemeNumberChange = (num: number) => {
    setThemeNumber(num);
    const found = OFFICIAL_TALK_THEMES.find((t) => t.number === num);
    if (found) {
      setThemeText(found.title);
    }
  };

  const handleAddAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!speakerName.trim() || !date) return;

    setSubmitting(true);
    try {
      await onSaveAssignment({
        date,
        month,
        congregation: congregation.trim(),
        speakerName: speakerName.trim(),
        themeNumber: Number(themeNumber) || 1,
        themeText: themeText.trim(),
        invitedCongregation: invitedCongregation.trim(),
        updatedBy: 'Ancião Secretário',
      });
      setSpeakerName('');
      setDate('');
    } catch (err) {
      console.error('Erro ao salvar orador:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      return (
        a.speakerName.toLowerCase().includes(term) ||
        a.congregation.toLowerCase().includes(term) ||
        a.themeText.toLowerCase().includes(term) ||
        String(a.themeNumber).includes(term)
      );
    });
  }, [assignments, searchTerm]);

  const filteredThemes = useMemo(() => {
    return OFFICIAL_TALK_THEMES.filter((t) => {
      if (!themeSearch.trim()) return true;
      const term = themeSearch.toLowerCase();
      return t.title.toLowerCase().includes(term) || String(t.number).includes(term);
    });
  }, [themeSearch]);

  return (
    <div className="space-y-8 pb-12">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-blue-700 via-indigo-700 to-violet-800 p-6 sm:p-8 text-white shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-xs font-medium mb-3">
              <Users className="w-3.5 h-3.5" />
              Troca de Oradores e Discursos Públicos
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Escala de Oradores Visitantes
            </h1>
            <p className="text-blue-100 text-sm mt-1 max-w-2xl">
              Gerencie a designação de oradores de fim de semana, temas de discursos e congregações convidadas.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setActiveSubTab('escala')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeSubTab === 'escala'
                  ? 'bg-white text-blue-900 shadow-md'
                  : 'bg-white/20 hover:bg-white/30 text-white'
              }`}
            >
              Escala de Oradores
            </button>
            <button
              onClick={() => setActiveSubTab('temas')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeSubTab === 'temas'
                  ? 'bg-white text-blue-900 shadow-md'
                  : 'bg-white/20 hover:bg-white/30 text-white'
              }`}
            >
              Temas de Discurso ({OFFICIAL_TALK_THEMES.length})
            </button>
          </div>
        </div>
      </div>

      {activeSubTab === 'escala' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Add Assignment Form (Elder Only) */}
          {isElder && (
            <div className="lg:col-span-1 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Plus className="w-5 h-5 text-blue-600" />
                Agendar Orador / Discurso
              </h2>

              <form onSubmit={handleAddAssignment} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Data do Discurso
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Mês / Período
                  </label>
                  <input
                    type="text"
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                    placeholder="Ex: Janeiro 2027"
                    required
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Congregação Sede / Local
                  </label>
                  <input
                    type="text"
                    value={congregation}
                    onChange={(e) => setCongregation(e.target.value)}
                    placeholder="Ex: Higienópolis"
                    required
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Nome do Orador
                  </label>
                  <input
                    type="text"
                    value={speakerName}
                    onChange={(e) => setSpeakerName(e.target.value)}
                    placeholder="Ex: Dener Rodrigues"
                    required
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      N.º Tema
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="200"
                      value={themeNumber}
                      onChange={(e) => handleThemeNumberChange(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Título do Tema
                    </label>
                    <input
                      type="text"
                      value={themeText}
                      onChange={(e) => setThemeText(e.target.value)}
                      placeholder="Título do discurso..."
                      required
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Congregação Convidada / Visitante
                  </label>
                  <input
                    type="text"
                    value={invitedCongregation}
                    onChange={(e) => setInvitedCongregation(e.target.value)}
                    placeholder="Ex: Costa Rica / Local"
                    required
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-lg shadow-blue-600/30 transition-all disabled:opacity-50"
                >
                  {submitting ? 'Salvando...' : 'Adicionar à Escala'}
                </button>
              </form>
            </div>
          )}

          {/* Assignments Table */}
          <div className={`${isElder ? 'lg:col-span-2' : 'lg:col-span-3'} rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm flex flex-col`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="w-5 h-5 text-blue-600" />
                Troca de Oradores — Discursos de Fim de Semana
              </h2>
            </div>

            <div className="mb-4 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Pesquisar por orador, congregação ou tema..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex-1 overflow-x-auto">
              {filteredAssignments.length === 0 ? (
                <div className="text-center py-16 text-slate-400 text-xs">
                  Nenhuma designação de orador cadastrada.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-3 px-3 font-semibold">Mês</th>
                      <th className="py-3 px-3 font-semibold">Data</th>
                      <th className="py-3 px-3 font-semibold">Congregação</th>
                      <th className="py-3 px-3 font-semibold">Orador</th>
                      <th className="py-3 px-3 font-semibold">Tema</th>
                      <th className="py-3 px-3 font-semibold">Origem/Destino</th>
                      {isElder && <th className="py-3 px-3 text-right font-semibold">Ações</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredAssignments.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="py-3 px-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                          {a.month}
                        </td>
                        <td className="py-3 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {a.date}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-900 dark:text-white">
                          {a.congregation}
                        </td>
                        <td className="py-3 px-3 font-semibold text-blue-700 dark:text-blue-400">
                          {a.speakerName}
                        </td>
                        <td className="py-3 px-3 text-slate-700 dark:text-slate-300 max-w-xs truncate">
                          <span className="font-bold text-slate-900 dark:text-white mr-1.5">
                            {a.themeNumber}.
                          </span>
                          {a.themeText}
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                          {a.invitedCongregation}
                        </td>
                        {isElder && (
                          <td className="py-3 px-3 text-right">
                            <button
                              onClick={() => void onDeleteAssignment(a.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                              title="Excluir designação"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Themes Library Sub-Tab */
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-600" />
              Biblioteca de Temas de Discursos Públicos
            </h2>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={themeSearch}
                onChange={(e) => setThemeSearch(e.target.value)}
                placeholder="Pesquisar tema ou número..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredThemes.map((t) => (
              <div
                key={t.number}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-blue-500 transition-colors flex items-start gap-3"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-700 dark:text-blue-300 font-bold flex items-center justify-center shrink-0 text-sm">
                  {t.number}
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                    {t.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Tema Oficial de Discurso Público
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
