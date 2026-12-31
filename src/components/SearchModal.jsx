import { useState, useMemo, useCallback } from 'react';
import {
  Search, X, History, Utensils, CreditCard, ArrowUpRight, Pencil,
  ChevronDown, ChevronUp, Layers, HandCoins, TrendingUp, TrendingDown,
  Sparkles, Calendar
} from 'lucide-react';
import { useFinance } from '../contexts/FinanceContext';
import { useModalDismiss } from '../hooks/useModalDismiss';
import { formatCycleId } from '../utils/dateEngine';
import { formatCurrency } from '../utils/money';
import {
  buildSearchIndex,
  executeGlobalSearch,
  getHighlightSegments
} from '../utils/searchEngine';
import ClearableTextInput from './ClearableTextInput';

const RECENT_SEARCHES_KEY = '@financeApp:recentSearches';
const MAX_RECENT_SEARCHES = 5;

const loadRecentSearches = () => {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item) => typeof item === 'string' && item.trim().length > 0).slice(0, MAX_RECENT_SEARCHES)
      : [];
  } catch {
    return [];
  }
};

const saveRecentSearches = (list) => {
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(list));
  } catch {
    // Ignora falhas de armazenamento (ex.: navegação privada)
  }
};

// Evita abrir o teclado virtual automaticamente em dispositivos móveis/touch ao abrir a busca
const shouldAutoFocusSearch = () => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
};

function HighlightedText({ text, query }) {
  const segments = getHighlightSegments(text, query);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark
            key={idx}
            className="bg-blue-100 dark:bg-blue-500/25 text-blue-900 dark:text-blue-200 rounded px-0.5 font-semibold"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        )
      )}
    </>
  );
}

export default function SearchModal({
  isOpen,
  onClose,
  onNavigateToTransaction,
  onNavigateToInstallment,
  onNavigateToPending
}) {
  const {
    allExpenses,
    allExtraIncome,
    installments,
    pendingIncomes,
    selectedCycleId,
    getCycleIdForDate,
    hasMeal,
    recentExpenseDescriptions,
    recentIncomeDescriptions
  } = useFinance();

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('all'); // 'all' (todos os meses) | 'cycle' (apenas ciclo atual)
  const [category, setCategory] = useState('all'); // 'all' | 'expenses' | 'incomes' | 'monthly' | 'pending'
  const [sourceFilter, setSourceFilter] = useState('all'); // 'all' | 'meal'
  const [expandedUid, setExpandedUid] = useState(null);
  const [recentSearches, setRecentSearches] = useState(loadRecentSearches);

  const handleClose = useCallback(() => {
    setQuery('');
    setScope('all');
    setCategory('all');
    setSourceFilter('all');
    setExpandedUid(null);
    onClose();
  }, [onClose]);

  const { handleBackdropClick } = useModalDismiss(isOpen, handleClose);

  const registerRecentSearch = useCallback((term) => {
    const cleaned = String(term || '').trim();
    if (cleaned.length < 2) return;
    setRecentSearches((prev) => {
      const next = [
        cleaned,
        ...prev.filter((item) => item.toLocaleLowerCase('pt-BR') !== cleaned.toLocaleLowerCase('pt-BR'))
      ].slice(0, MAX_RECENT_SEARCHES);
      saveRecentSearches(next);
      return next;
    });
  }, []);

  const handleClearRecentSearches = () => {
    setRecentSearches([]);
    saveRecentSearches([]);
  };

  // Constrói o índice unificado apenas enquanto o modal está aberto
  const searchIndex = useMemo(() => {
    if (!isOpen) return [];
    return buildSearchIndex({
      allExpenses,
      allExtraIncome,
      installments,
      pendingIncomes,
      selectedCycleId,
      getCycleIdForDate
    });
  }, [
    isOpen,
    allExpenses,
    allExtraIncome,
    installments,
    pendingIncomes,
    selectedCycleId,
    getCycleIdForDate
  ]);

  const trimmedQuery = query.trim();
  const hasActiveFilter =
    trimmedQuery.length > 0 ||
    category !== 'all' ||
    sourceFilter !== 'all' ||
    scope !== 'all';

  const searchResult = useMemo(() => {
    if (!isOpen || !hasActiveFilter) {
      return {
        items: [],
        sections: [],
        counts: { all: 0, expenses: 0, incomes: 0, monthly: 0, pending: 0 },
        summary: {
          totalCount: 0,
          outflow: 0,
          outflowCents: 0,
          inflow: 0,
          inflowCents: 0,
          pending: 0,
          pendingCents: 0
        }
      };
    }

    return executeGlobalSearch(searchIndex, {
      query: trimmedQuery,
      scope,
      category,
      sourceFilter
    });
  }, [isOpen, hasActiveFilter, searchIndex, trimmedQuery, scope, category, sourceFilter]);

  // Verifica se existem resultados em outros meses quando a busca no ciclo atual retorna vazio
  const otherMonthsMatchCount = useMemo(() => {
    if (!isOpen || !hasActiveFilter || scope !== 'cycle' || searchResult.items.length > 0) {
      return 0;
    }
    const globalCheck = executeGlobalSearch(searchIndex, {
      query: trimmedQuery,
      scope: 'all',
      category,
      sourceFilter
    });
    return globalCheck.items.length;
  }, [
    isOpen,
    hasActiveFilter,
    scope,
    searchResult.items.length,
    searchIndex,
    trimmedQuery,
    category,
    sourceFilter
  ]);

  // Sugestões frequentes únicas de descrições já usadas no app
  const frequentSuggestions = useMemo(() => {
    const seen = new Set();
    const merged = [];
    for (const desc of [...recentExpenseDescriptions, ...recentIncomeDescriptions]) {
      const key = desc.toLocaleLowerCase('pt-BR');
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(desc);
      }
      if (merged.length >= 6) break;
    }
    return merged;
  }, [recentExpenseDescriptions, recentIncomeDescriptions]);

  if (!isOpen) return null;

  const currentCycleShort = formatCycleId(selectedCycleId, 'short');
  const { sections, counts, summary } = searchResult;

  // Métricas exibidas na faixa de resumo (apenas categorias com valor > 0)
  const summaryBuckets = [];
  if (summary.outflowCents > 0) {
    summaryBuckets.push({
      key: 'outflow',
      label: 'Saídas',
      value: formatCurrency(summary.outflow),
      dotClass: 'bg-purple-400',
      valueClass: 'text-gray-900 dark:text-white'
    });
  }
  if (summary.inflowCents > 0) {
    summaryBuckets.push({
      key: 'inflow',
      label: 'Entradas',
      value: `+${formatCurrency(summary.inflow)}`,
      dotClass: 'bg-emerald-400',
      valueClass: 'text-emerald-600 dark:text-emerald-400'
    });
  }
  if (summary.pendingCents > 0) {
    summaryBuckets.push({
      key: 'pending',
      label: 'A receber',
      value: formatCurrency(summary.pending),
      dotClass: 'bg-amber-400',
      valueClass: 'text-amber-600 dark:text-amber-400'
    });
  }

  const categoryTabs = [
    { key: 'all', label: 'Tudo', count: counts.all },
    { key: 'expenses', label: 'Gastos', count: counts.expenses },
    { key: 'incomes', label: 'Extras', count: counts.incomes },
    { key: 'monthly', label: 'Mensal', count: counts.monthly },
    { key: 'pending', label: 'Receber', count: counts.pending }
  ];

  const handleApplyTerm = (term) => {
    setQuery(term);
    setExpandedUid(null);
    registerRecentSearch(term);
  };

  const handleResetFilters = () => {
    setQuery('');
    setScope('all');
    setCategory('all');
    setSourceFilter('all');
    setExpandedUid(null);
  };

  const handleActionTransaction = (item, mode) => {
    if (trimmedQuery) registerRecentSearch(trimmedQuery);
    handleClose();
    onNavigateToTransaction?.({
      rawItem: item.rawItem,
      cycleId: item.cycleId,
      isIncome: item.kind === 'extraIncome',
      mode
    });
  };

  const handleActionInstallment = (item) => {
    if (trimmedQuery) registerRecentSearch(trimmedQuery);
    handleClose();
    onNavigateToInstallment?.(item.id);
  };

  const handleActionPending = (item) => {
    if (trimmedQuery) registerRecentSearch(trimmedQuery);
    handleClose();
    onNavigateToPending?.(item.id);
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter' && trimmedQuery) {
      e.preventDefault();
      registerRecentSearch(trimmedQuery);
    }
  };

  return (
    <div
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 dark:bg-black/60 backdrop-blur-sm transition-opacity px-0 sm:p-4"
    >
      <div className="bg-white dark:bg-gray-900 w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl shadow-2xl transform transition-transform animate-slide-up flex flex-col max-h-[90vh] overflow-hidden border border-transparent dark:border-gray-800">

        {/* Cabeçalho Fixo com Campo de Busca e Filtros */}
        <div className="px-4 sm:px-5 pt-4 pb-3 shrink-0 border-b border-gray-100 dark:border-gray-800 space-y-3">
          {/* Barra de Busca Principal */}
          <div className="flex items-center gap-2">
            <div className="flex-1 relative min-w-0">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 z-10"
              />
              <ClearableTextInput
                value={query}
                onChange={(val) => {
                  setQuery(val);
                  setExpandedUid(null);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Buscar nome, valor (45,90, >100) ou mês..."
                className="w-full bg-gray-100/90 dark:bg-gray-800/90 border border-transparent focus:border-blue-500/40 focus:bg-white dark:focus:bg-gray-800 rounded-2xl py-2.5 pl-10 text-sm font-medium text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 outline-none focus:ring-2 focus:ring-blue-500/30 transition-all"
                autoFocus={shouldAutoFocusSearch()}
              />
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="p-2 bg-gray-100 dark:bg-gray-800 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 active:scale-95 transition-colors shrink-0"
              aria-label="Fechar busca"
            >
              <X size={18} />
            </button>
          </div>

          {/* Linha de Escopo (Todos os meses | Ciclo atual) + Filtro VR sob demanda */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 bg-gray-100 dark:bg-gray-800/80 p-0.5 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setScope('all');
                  setExpandedUid(null);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  scope === 'all'
                    ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                }`}
              >
                Todos os meses
              </button>
              <button
                type="button"
                onClick={() => {
                  setScope('cycle');
                  setExpandedUid(null);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all capitalize ${
                  scope === 'cycle'
                    ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                }`}
              >
                Só {currentCycleShort}
              </button>
            </div>

            {hasMeal && (
              <button
                type="button"
                onClick={() => {
                  setSourceFilter((prev) => (prev === 'meal' ? 'all' : 'meal'));
                  setExpandedUid(null);
                }}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border flex items-center gap-1 active:scale-95 transition-all ${
                  sourceFilter === 'meal'
                    ? 'bg-orange-50 dark:bg-orange-900/30 border-orange-400/70 dark:border-orange-500/60 text-orange-700 dark:text-orange-300'
                    : 'bg-gray-50 dark:bg-gray-800/60 border-gray-200/70 dark:border-gray-700/60 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                }`}
              >
                <Utensils size={11} />
                VR
              </button>
            )}
          </div>

          {/* Chips de Categoria com Contagem em Tempo Real */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            {categoryTabs.map((tab) => {
              const isSelected = category === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setCategory(tab.key);
                    setExpandedUid(null);
                  }}
                  className={`px-2.5 py-1 rounded-xl text-xs font-semibold shrink-0 transition-all flex items-center gap-1 ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-gray-100/90 dark:bg-gray-800/80 text-gray-600 dark:text-gray-300 hover:bg-gray-200/80 dark:hover:bg-gray-700/80'
                  }`}
                >
                  <span>{tab.label}</span>
                  {hasActiveFilter && (
                    <span
                      className={`text-[10px] font-bold tabular-nums ${
                        isSelected ? 'text-blue-100' : 'text-gray-400 dark:text-gray-500'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Corpo com Rolagem */}
        <div className="overflow-y-auto px-4 sm:px-5 py-4 flex-1">
          {!hasActiveFilter ? (
            /* Tela Inicial Útil (antes de digitar ou filtrar) */
            <div className="space-y-5 pb-2">
              {recentSearches.length > 0 && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 flex items-center gap-1.5">
                      <History size={12} />
                      Buscas recentes
                    </h4>
                    <button
                      type="button"
                      onClick={handleClearRecentSearches}
                      className="text-[11px] font-semibold text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
                    >
                      Limpar
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => handleApplyTerm(term)}
                        className="px-3 py-1.5 bg-gray-100/90 dark:bg-gray-800/80 hover:bg-gray-200/80 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-semibold active:scale-95 transition-all"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {frequentSuggestions.length > 0 && (
                <section className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 px-1 flex items-center gap-1.5">
                    <Sparkles size={12} />
                    Mais frequentes
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {frequentSuggestions.map((desc) => (
                      <button
                        key={desc}
                        type="button"
                        onClick={() => handleApplyTerm(desc)}
                        className="px-3 py-1.5 bg-white dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-700/60 hover:border-blue-400/60 dark:hover:border-blue-500/50 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-semibold active:scale-95 transition-all"
                      >
                        {desc}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Atalhos Rápidos */}
              <section className="space-y-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 px-1">
                  Atalhos rápidos
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('>100');
                      setCategory('expenses');
                    }}
                    className="text-left p-3 rounded-2xl bg-gray-50/90 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200/70 dark:border-gray-700/60 active:scale-[0.99] transition-all"
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold text-gray-800 dark:text-gray-100">
                      <TrendingDown size={14} className="text-rose-500 shrink-0" />
                      Maiores gastos
                    </span>
                    <span className="text-[11px] text-gray-400 dark:text-gray-500 block mt-0.5">
                      Acima de R$ 100,00
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCategory('incomes')}
                    className="text-left p-3 rounded-2xl bg-gray-50/90 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200/70 dark:border-gray-700/60 active:scale-[0.99] transition-all"
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold text-gray-800 dark:text-gray-100">
                      <TrendingUp size={14} className="text-emerald-500 shrink-0" />
                      Saldo novo
                    </span>
                    <span className="text-[11px] text-gray-400 dark:text-gray-500 block mt-0.5">
                      Todas as entradas extras
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCategory('monthly')}
                    className="text-left p-3 rounded-2xl bg-gray-50/90 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200/70 dark:border-gray-700/60 active:scale-[0.99] transition-all"
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold text-gray-800 dark:text-gray-100">
                      <Layers size={14} className="text-purple-500 shrink-0" />
                      Mensais & Parcelas
                    </span>
                    <span className="text-[11px] text-gray-400 dark:text-gray-500 block mt-0.5">
                      Fixas, 1x e parcelamentos
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCategory('pending')}
                    className="text-left p-3 rounded-2xl bg-gray-50/90 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200/70 dark:border-gray-700/60 active:scale-[0.99] transition-all"
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold text-gray-800 dark:text-gray-100">
                      <HandCoins size={14} className="text-amber-500 shrink-0" />
                      Dinheiro a receber
                    </span>
                    <span className="text-[11px] text-gray-400 dark:text-gray-500 block mt-0.5">
                      Pendências em aberto
                    </span>
                  </button>
                </div>
              </section>

              <p className="text-[11px] text-center text-gray-400 dark:text-gray-500 leading-relaxed px-2">
                Dica: busque por nome (<strong className="text-gray-500 dark:text-gray-400">mercado</strong>), valor exato (<strong className="text-gray-500 dark:text-gray-400">45,90</strong>), faixa (<strong className="text-gray-500 dark:text-gray-400">&gt;200</strong>, <strong className="text-gray-500 dark:text-gray-400">&lt;50</strong>) ou mês (<strong className="text-gray-500 dark:text-gray-400">nov</strong>).
              </p>
            </div>
          ) : sections.length === 0 ? (
            /* Estado Sem Resultados */
            <div className="py-10 px-4 text-center border border-dashed border-gray-200 dark:border-gray-800 rounded-2xl">
              <div className="w-11 h-11 bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 rounded-full flex items-center justify-center mx-auto mb-3">
                <Search size={20} />
              </div>
              <h5 className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                Nenhum lançamento encontrado
              </h5>
              <p className="text-xs text-gray-400 dark:text-gray-500 max-w-xs mx-auto mt-1 leading-relaxed">
                {scope === 'cycle'
                  ? `Nada correspondente em ${currentCycleShort} com os filtros selecionados.`
                  : 'Tente outro termo, valor ou limpe os filtros ativos.'}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                {otherMonthsMatchCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setScope('all')}
                    className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl active:scale-95 transition-all"
                  >
                    Ver em todos os meses ({otherMonthsMatchCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-3.5 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold rounded-xl active:scale-95 transition-all"
                >
                  Limpar filtros
                </button>
              </div>
            </div>
          ) : (
            /* Resultados Agrupados com Soma Automática */
            <div className="space-y-4 pb-2">
              {/* Faixa Neutra de Resumo dos Resultados */}
              {summaryBuckets.length > 0 && (
                <div className="bg-gray-50/90 dark:bg-gray-800/50 border border-gray-200/70 dark:border-gray-700/60 rounded-2xl overflow-hidden">
                  {summaryBuckets.length === 1 ? (
                    <div className="flex items-center justify-between px-4 py-2.5">
                      <div className="flex items-center gap-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${summaryBuckets[0].dotClass}`} />
                        <span>
                          {summary.totalCount}{' '}
                          {summary.totalCount === 1 ? 'resultado' : 'resultados'} • {summaryBuckets[0].label}
                        </span>
                      </div>
                      <span className={`text-sm sm:text-base font-bold tabular-nums ${summaryBuckets[0].valueClass}`}>
                        {summaryBuckets[0].value}
                      </span>
                    </div>
                  ) : (
                    <div
                      className={`grid divide-x divide-gray-200/70 dark:divide-gray-700/60 ${
                        summaryBuckets.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                      }`}
                    >
                      {summaryBuckets.map((bucket) => (
                        <div key={bucket.key} className="px-3 py-2.5 min-w-0">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${bucket.dotClass}`} />
                            <span className="truncate">{bucket.label}</span>
                          </div>
                          <p className={`text-sm sm:text-base font-bold tabular-nums mt-0.5 truncate ${bucket.valueClass}`}>
                            {bucket.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Seções de Resultados */}
              <div className="space-y-4">
                {sections.map((section) => {
                  const hasMixedMonthly =
                    section.key === 'monthly' &&
                    section.items.some((i) => i.isInflow) &&
                    section.items.some((i) => i.isOutflow);

                  return (
                    <section key={section.key} className="space-y-1.5">
                      <div className="flex items-center justify-between px-1">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                          {section.title} · {section.items.length}
                        </h4>
                        {!hasMixedMonthly && (
                          <span
                            className={`text-xs font-bold tabular-nums ${
                              section.key === 'incomes' || section.subtotalIsPositive
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : section.key === 'pending'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-gray-600 dark:text-gray-300'
                            }`}
                          >
                            {section.subtotalIsPositive ? '+' : ''}
                            {formatCurrency(section.subtotal)}
                          </span>
                        )}
                      </div>

                      <div className="bg-white dark:bg-gray-800/60 border border-gray-200/70 dark:border-gray-700/60 rounded-2xl overflow-hidden divide-y divide-gray-100 dark:divide-gray-800/90">
                        {section.items.map((item) => {
                          const isExpanded = expandedUid === item.uid;
                          const isMeal = item.source === 'meal';
                          const isMuted = Boolean(item.isPaid || item.isFuture);

                          const amountColor = isMuted
                            ? 'text-gray-400 dark:text-gray-500'
                            : item.isPending
                              ? 'text-amber-600 dark:text-amber-400'
                              : item.isInflow
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-gray-900 dark:text-white';

                          const amountPrefix = item.isInflow ? '+' : item.isOutflow ? '-' : '';

                          return (
                            <div
                              key={item.uid}
                              className={item.isPaid ? 'bg-gray-50/40 dark:bg-gray-900/20' : ''}
                            >
                              {/* Linha Compacta */}
                              <button
                                type="button"
                                onClick={() => setExpandedUid((prev) => (prev === item.uid ? null : item.uid))}
                                aria-expanded={isExpanded}
                                className="w-full text-left px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 hover:bg-gray-50/80 dark:hover:bg-gray-800/70 transition-colors"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className={`text-sm font-semibold truncate ${
                                        item.isPaid
                                          ? 'text-gray-500 dark:text-gray-400'
                                          : 'text-gray-900 dark:text-white'
                                      }`}
                                    >
                                      <HighlightedText text={item.description} query={trimmedQuery} />
                                    </span>

                                    {isMeal && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-100/90 dark:bg-orange-900/35 text-orange-700 dark:text-orange-300 shrink-0">
                                        VR
                                      </span>
                                    )}

                                    {item.badgeText && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-300 shrink-0">
                                        {item.badgeText}
                                      </span>
                                    )}
                                  </div>

                                  <span className="text-[11px] text-gray-500 dark:text-gray-400 truncate block mt-0.5">
                                    {item.subtitle}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <span className={`text-sm font-bold tabular-nums ${amountColor}`}>
                                    {amountPrefix}
                                    {formatCurrency(item.amount)}
                                  </span>
                                  <span className="text-gray-400 dark:text-gray-500">
                                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                  </span>
                                </div>
                              </button>

                              {/* Detalhes Sob Demanda + Ações Diretas */}
                              {isExpanded && (
                                <div className="px-3.5 sm:px-4 pb-3.5 pt-2.5 bg-gray-50/75 dark:bg-gray-900/45 border-t border-gray-100 dark:border-gray-800/80 space-y-3">
                                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                                    <div>
                                      <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                        {item.kind === 'installment' ? 'Período' : 'Data'}
                                      </span>
                                      <span className="font-semibold text-gray-700 dark:text-gray-200 inline-flex items-center gap-1">
                                        <Calendar size={11} className="text-gray-400 shrink-0" />
                                        {item.dateLabel || '—'}
                                      </span>
                                    </div>

                                    {item.source ? (
                                      <div>
                                        <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                          {item.isInflow ? 'Destino' : 'Origem'}
                                        </span>
                                        <span className="font-semibold text-gray-700 dark:text-gray-200 inline-flex items-center gap-1">
                                          {isMeal ? (
                                            <Utensils size={11} className="text-orange-500 shrink-0" />
                                          ) : (
                                            <CreditCard size={11} className="text-gray-400 shrink-0" />
                                          )}
                                          {isMeal ? 'Vale Refeição (VR)' : 'Cartão'}
                                        </span>
                                      </div>
                                    ) : (
                                      <div>
                                        <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                          Situação
                                        </span>
                                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                                          Aguardando pagamento
                                        </span>
                                      </div>
                                    )}

                                    {item.totalAmount !== null && item.totalAmount !== undefined && (
                                      <div>
                                        <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                          {item.isInflow ? 'Total a receber' : 'Valor total'}
                                        </span>
                                        <span className="font-semibold text-gray-700 dark:text-gray-200 tabular-nums">
                                          {formatCurrency(item.totalAmount)}
                                        </span>
                                      </div>
                                    )}

                                    {item.kind === 'expense' && item.quantity > 1 && item.unitAmount !== null && (
                                      <div>
                                        <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                          Quantidade
                                        </span>
                                        <span className="font-semibold text-gray-700 dark:text-gray-200 tabular-nums">
                                          {item.quantity}× {formatCurrency(item.unitAmount)}
                                        </span>
                                      </div>
                                    )}

                                    {(item.kind === 'expense' || item.kind === 'extraIncome') && item.cycleLong && (
                                      <div>
                                        <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                          Ciclo
                                        </span>
                                        <span className="font-semibold text-gray-700 dark:text-gray-200 capitalize">
                                          {item.cycleLong}
                                        </span>
                                      </div>
                                    )}
                                  </div>

                                  {/* Ações de Navegação Direta */}
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-200/60 dark:border-gray-800">
                                    {(item.kind === 'expense' || item.kind === 'extraIncome') && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleActionTransaction(item, 'jump')}
                                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all"
                                        >
                                          <ArrowUpRight size={14} />
                                          {item.isInSelectedCycle
                                            ? 'Ver na semana'
                                            : `Ir para ${item.cycleShort}`}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleActionTransaction(item, 'edit')}
                                          className="px-3 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-semibold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all"
                                        >
                                          <Pencil size={13} />
                                          Editar
                                        </button>
                                      </>
                                    )}

                                    {item.kind === 'installment' && (
                                      <button
                                        type="button"
                                        onClick={() => handleActionInstallment(item)}
                                        className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all"
                                      >
                                        <Layers size={13} />
                                        Abrir em Lançamentos do Mês
                                        <ArrowUpRight size={13} />
                                      </button>
                                    )}

                                    {item.kind === 'pending' && (
                                      <button
                                        type="button"
                                        onClick={() => handleActionPending(item)}
                                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all"
                                      >
                                        <HandCoins size={13} />
                                        Abrir em Dinheiro a Receber
                                        <ArrowUpRight size={13} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
