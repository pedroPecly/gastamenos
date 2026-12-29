import { useState, useMemo } from 'react';
import {
  X, Layers, CreditCard, Utensils, Trash2, Plus, Pencil,
  ChevronDown, ChevronUp, ArrowLeft, ArrowRight, Calendar,
  TrendingDown, TrendingUp, PauseCircle, RotateCcw, CheckCircle2
} from 'lucide-react';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import { useModalDismiss } from '../hooks/useModalDismiss';
import {
  formatCycleId,
  getEndCycleId,
  getCycleDifference,
  getInstallmentScheduleCents
} from '../utils/dateEngine';
import { formatCurrency, toCents, fromCents, roundCurrency } from '../utils/money';
import CurrencyInput from './CurrencyInput';
import ClearableTextInput from './ClearableTextInput';

const stripCycleInfo = (item) =>
  Object.fromEntries(Object.entries(item).filter(([key]) => key !== 'cycleInfo'));

const sumActiveCycleAmounts = (items) =>
  fromCents(items.reduce((acc, item) => acc + toCents(item.cycleInfo.amount), 0));

export default function InstallmentsModal({ isOpen, onClose, initialFocusId = null }) {
  const {
    installments,
    totalCommittedInCycle,
    totalFutureInstallmentDebt,
    totalMonthlyIncomeInCycle,
    totalFutureInstallmentReceivable,
    hasMeal,
    selectedCycleId,
    addInstallment,
    updateInstallment,
    deleteInstallment,
    restoreInstallment,
    stopRecurringInstallment
  } = useFinance();
  const { showToast } = useToast();

  // Navegação interna do modal: 'list' (consulta) | 'form' (criação ou edição)
  const [view, setView] = useState('list');
  const [editingId, setEditingId] = useState(null);
  const [filterTab, setFilterTab] = useState(() => {
    if (!initialFocusId) return 'current';
    const target = installments.find((item) => item.id === initialFocusId);
    if (!target || target.cycleInfo.isActive) return 'current';
    if (target.cycleInfo.isPaid) return 'finished';
    return 'all';
  }); // 'current' | 'all' | 'finished'
  const [expandedId, setExpandedId] = useState(() => initialFocusId || null);
  const [confirmAction, setConfirmAction] = useState(null); // { id, mode: 'delete' | 'stop' } | null

  // Campos do formulário
  const [direction, setDirection] = useState('expense'); // 'expense' | 'income'
  const [description, setDescription] = useState('');
  const [type, setType] = useState('installment'); // 'single' | 'installment' | 'recurring'
  const [source, setSource] = useState('credit'); // 'credit' | 'meal'
  const [showMealSelector, setShowMealSelector] = useState(false);
  const [amountMode, setAmountMode] = useState('total'); // 'total' | 'installment'
  const [amount, setAmount] = useState('');
  const [preservedTotalAmount, setPreservedTotalAmount] = useState(null);
  const [installmentCountInput, setInstallmentCountInput] = useState('12');
  const [customStartCycle, setCustomStartCycle] = useState('');
  const [reactivateRecurring, setReactivateRecurring] = useState(false);

  const resetFormState = () => {
    setEditingId(null);
    setDirection('expense');
    setDescription('');
    setType('installment');
    setSource('credit');
    setShowMealSelector(false);
    setAmountMode('total');
    setAmount('');
    setPreservedTotalAmount(null);
    setInstallmentCountInput('12');
    setCustomStartCycle('');
    setReactivateRecurring(false);
  };

  const handleCloseModal = () => {
    setView('list');
    setExpandedId(null);
    setConfirmAction(null);
    resetFormState();
    onClose();
  };

  const { handleBackdropClick } = useModalDismiss(isOpen, handleCloseModal);

  const editingItem = useMemo(
    () => (editingId ? installments.find((item) => item.id === editingId) || null : null),
    [editingId, installments]
  );

  const isEditing = Boolean(editingItem);
  const effectiveStartCycle = customStartCycle || selectedCycleId;
  const parsedInstallmentCount = Math.min(
    72,
    Math.max(1, parseInt(installmentCountInput, 10) || 1)
  );
  const isIncomeDirection = direction === 'income';
  const showSourceSelector = hasMeal || source === 'meal' || showMealSelector;

  const openCreateForm = (initialDirection = 'expense') => {
    resetFormState();
    setDirection(initialDirection);
    setType(initialDirection === 'income' ? 'single' : 'installment');
    setConfirmAction(null);
    setView('form');
  };

  const openEditForm = (item) => {
    const resolvedType = item.isRecurring
      ? 'recurring'
      : item.installmentCount === 1
        ? 'single'
        : 'installment';
    const baseAmount = item.isRecurring ? item.installmentAmount : item.totalAmount;

    setEditingId(item.id);
    setDirection(item.direction === 'income' ? 'income' : 'expense');
    setDescription(item.description || '');
    setType(resolvedType);
    setSource(item.source === 'meal' ? 'meal' : 'credit');
    setShowMealSelector(item.source === 'meal');
    setAmountMode('total');
    setAmount(Number(baseAmount).toFixed(2));
    setPreservedTotalAmount(null);
    setInstallmentCountInput(
      item.isRecurring ? '12' : String(Math.max(1, item.installmentCount || 1))
    );
    setCustomStartCycle(item.startCycleId || selectedCycleId);
    setReactivateRecurring(false);
    setConfirmAction(null);
    setView('form');
  };

  const handleBackToList = () => {
    setView('list');
    resetFormState();
  };

  const handleToggleAmountMode = (newMode) => {
    if (newMode === amountMode) return;
    const num = Number(amount);
    const count = parsedInstallmentCount;
    if (num > 0) {
      if (newMode === 'installment') {
        setPreservedTotalAmount(amount);
        setAmount(fromCents(Math.round(toCents(num) / count)).toFixed(2));
      } else if (preservedTotalAmount !== null) {
        setAmount(preservedTotalAmount);
        setPreservedTotalAmount(null);
      } else {
        setAmount(fromCents(toCents(num) * count).toFixed(2));
      }
    }
    setAmountMode(newMode);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const rawVal = Number(amount);
    if (!description.trim() || rawVal <= 0) return;

    let finalTotalAmount;
    let finalInstallmentAmount;
    const isSingleOrOneInstallment =
      type === 'single' || (type === 'installment' && parsedInstallmentCount === 1);

    if (type === 'recurring' || isSingleOrOneInstallment) {
      finalTotalAmount = roundCurrency(rawVal);
      finalInstallmentAmount = finalTotalAmount;
    } else {
      const count = parsedInstallmentCount;
      if (amountMode === 'total') {
        finalTotalAmount = roundCurrency(rawVal);
        const schedule = getInstallmentScheduleCents(finalTotalAmount, count);
        finalInstallmentAmount = fromCents(schedule[0]);
      } else {
        finalInstallmentAmount = roundCurrency(rawVal);
        finalTotalAmount = fromCents(toCents(rawVal) * count);
      }
    }

    const payload = {
      description: description.trim(),
      direction,
      totalAmount: finalTotalAmount,
      installmentAmount: finalInstallmentAmount,
      installmentCount:
        type === 'recurring' ? null : isSingleOrOneInstallment ? 1 : parsedInstallmentCount,
      isRecurring: type === 'recurring',
      source,
      startCycleId: effectiveStartCycle
    };

    if (isEditing && editingItem) {
      if (type === 'recurring' && editingItem.endCycleId && reactivateRecurring) {
        payload.endCycleId = null;
      }
      updateInstallment(editingItem.id, payload);
      setExpandedId(editingItem.id);
      showToast({ message: 'Lançamento atualizado.', type: 'success' });
    } else {
      addInstallment(payload);
      // Se foi agendado para outro ciclo, alterna para "Todos" para o item aparecer imediatamente
      if (
        filterTab === 'current' &&
        getCycleDifference(effectiveStartCycle, selectedCycleId) < 0
      ) {
        setFilterTab('all');
      }
      showToast({
        message: isIncomeDirection
          ? 'Dinheiro extra mensal adicionado.'
          : 'Lançamento mensal adicionado.',
        type: 'success'
      });
    }

    handleBackToList();
  };

  const handleConfirmDelete = (item) => {
    const snapshot = stripCycleInfo(item);
    deleteInstallment(item.id);
    setConfirmAction(null);
    setExpandedId(null);
    showToast({
      message: `"${item.description}" excluído.`,
      type: 'info',
      actionLabel: 'Desfazer',
      onAction: () => restoreInstallment(snapshot)
    });
  };

  const handleConfirmStop = (item) => {
    const snapshot = stripCycleInfo(item);
    stopRecurringInstallment(item.id, selectedCycleId);
    setConfirmAction(null);
    setExpandedId(null);
    showToast({
      message: `"${item.description}" encerrada a partir de ${formatCycleId(selectedCycleId, 'short')}.`,
      type: 'info',
      actionLabel: 'Desfazer',
      onAction: () => restoreInstallment(snapshot)
    });
  };

  // Gera opções de ciclos em torno do ciclo selecionado, garantindo inclusão do mês original na edição
  const availableCycles = useMemo(() => {
    if (!selectedCycleId) return [];
    const [yearStr, monthStr] = selectedCycleId.split('-');
    const baseYear = parseInt(yearStr, 10);
    const baseMonth = parseInt(monthStr, 10);

    const cycleMap = new Map();
    for (let offset = -6; offset <= 12; offset++) {
      const totalMonths = baseYear * 12 + (baseMonth - 1) + offset;
      const y = Math.floor(totalMonths / 12);
      const m = (totalMonths % 12) + 1;
      const cycleId = `${y}-${String(m).padStart(2, '0')}`;
      cycleMap.set(cycleId, {
        id: cycleId,
        label:
          formatCycleId(cycleId) +
          (cycleId === selectedCycleId ? ' (Mês atual)' : '')
      });
    }

    if (editingItem?.startCycleId && !cycleMap.has(editingItem.startCycleId)) {
      cycleMap.set(editingItem.startCycleId, {
        id: editingItem.startCycleId,
        label: formatCycleId(editingItem.startCycleId)
      });
    }

    if (effectiveStartCycle && !cycleMap.has(effectiveStartCycle)) {
      cycleMap.set(effectiveStartCycle, {
        id: effectiveStartCycle,
        label: formatCycleId(effectiveStartCycle)
      });
    }

    return Array.from(cycleMap.values()).sort((a, b) => a.id.localeCompare(b.id));
  }, [selectedCycleId, effectiveStartCycle, editingItem]);

  // Prévia em tempo real no formulário
  const previewData = useMemo(() => {
    const rawVal = Number(amount) || 0;
    const count = type === 'single' ? 1 : parsedInstallmentCount;
    const endCycleId = getEndCycleId(effectiveStartCycle, count);

    const calculatedTotal =
      type === 'recurring' || type === 'single' || count === 1
        ? roundCurrency(rawVal)
        : amountMode === 'total'
          ? roundCurrency(rawVal)
          : fromCents(toCents(rawVal) * count);

    const schedule =
      type === 'installment' && count > 1
        ? getInstallmentScheduleCents(calculatedTotal, count)
        : [toCents(calculatedTotal)];
    const firstInstallment = fromCents(schedule[0] ?? 0);
    const lastInstallment = fromCents(schedule[schedule.length - 1] ?? 0);

    const calculatedInstallment =
      type === 'recurring' || type === 'single' || count === 1
        ? roundCurrency(rawVal)
        : amountMode === 'total'
          ? firstInstallment
          : roundCurrency(rawVal);

    return {
      calculatedTotal,
      calculatedInstallment,
      firstInstallment,
      lastInstallment,
      hasRemainderSplit: firstInstallment !== lastInstallment,
      startShort: formatCycleId(effectiveStartCycle, 'short'),
      endShort: formatCycleId(endCycleId, 'short'),
      count
    };
  }, [amount, parsedInstallmentCount, amountMode, type, effectiveStartCycle]);

  // Contagens para abas
  const activeInCycleCount = useMemo(
    () => installments.filter((item) => item.cycleInfo.isActive).length,
    [installments]
  );

  const paidCount = useMemo(
    () => installments.filter((item) => item.cycleInfo.isPaid).length,
    [installments]
  );

  const activeFilterTab = filterTab === 'finished' && paidCount === 0 ? 'current' : filterTab;

  // Agrupamento inteligente por categoria e status com subtotais exatos em centavos
  const sections = useMemo(() => {
    const sortByAmountDesc = (a, b) => {
      const diff = toCents(b.cycleInfo.amount || b.installmentAmount) - toCents(a.cycleInfo.amount || a.installmentAmount);
      if (diff !== 0) return diff;
      return (a.description || '').localeCompare(b.description || '', 'pt-BR');
    };

    const sortInstallments = (a, b) => {
      const remDiff = (a.cycleInfo.remainingAfterThisCycle ?? 999) - (b.cycleInfo.remainingAfterThisCycle ?? 999);
      if (remDiff !== 0) return remDiff;
      return sortByAmountDesc(a, b);
    };

    const buildActiveGroups = (activeList) => {
      const result = [];

      const parcelamentos = activeList
        .filter((i) => i.direction !== 'income' && !i.isRecurring && (i.installmentCount || 1) > 1)
        .sort(sortInstallments);
      if (parcelamentos.length > 0) {
        result.push({
          key: 'installments',
          title: 'Parcelamentos',
          items: parcelamentos,
          subtotalLabel: formatCurrency(sumActiveCycleAmounts(parcelamentos)),
          isIncomeGroup: false
        });
      }

      const fixas = activeList
        .filter((i) => i.direction !== 'income' && i.isRecurring)
        .sort(sortByAmountDesc);
      if (fixas.length > 0) {
        result.push({
          key: 'recurring',
          title: 'Contas Fixas',
          items: fixas,
          subtotalLabel: formatCurrency(sumActiveCycleAmounts(fixas)),
          isIncomeGroup: false
        });
      }

      const avulsos = activeList
        .filter((i) => i.direction !== 'income' && !i.isRecurring && i.installmentCount === 1)
        .sort(sortByAmountDesc);
      if (avulsos.length > 0) {
        result.push({
          key: 'single',
          title: 'Avulsos do Mês (1x)',
          items: avulsos,
          subtotalLabel: formatCurrency(sumActiveCycleAmounts(avulsos)),
          isIncomeGroup: false
        });
      }

      const extras = activeList
        .filter((i) => i.direction === 'income')
        .sort(sortByAmountDesc);
      if (extras.length > 0) {
        result.push({
          key: 'incomes',
          title: 'Dinheiro Extra',
          items: extras,
          subtotalLabel: `+${formatCurrency(sumActiveCycleAmounts(extras))}`,
          isIncomeGroup: true
        });
      }

      return result;
    };

    if (activeFilterTab === 'current') {
      return buildActiveGroups(installments.filter((i) => i.cycleInfo.isActive));
    }

    if (activeFilterTab === 'finished') {
      const finishedList = installments
        .filter((i) => i.cycleInfo.isPaid)
        .sort((a, b) =>
          (b.cycleInfo.endCycleId || b.startCycleId || '').localeCompare(
            a.cycleInfo.endCycleId || a.startCycleId || ''
          )
        );
      if (finishedList.length === 0) return [];
      return [
        {
          key: 'finished',
          title: 'Concluídos & Encerrados',
          items: finishedList,
          subtotalLabel: null,
          isIncomeGroup: false
        }
      ];
    }

    // Aba "Todos": grupos ativos no ciclo + agendados + concluídos
    const allSections = buildActiveGroups(installments.filter((i) => i.cycleInfo.isActive));

    const futureList = installments
      .filter((i) => i.cycleInfo.status === 'future')
      .sort((a, b) => (a.startCycleId || '').localeCompare(b.startCycleId || ''));
    if (futureList.length > 0) {
      allSections.push({
        key: 'future',
        title: 'Agendados',
        items: futureList,
        subtotalLabel: 'Próx. meses',
        isIncomeGroup: false,
        isMutedHeader: true
      });
    }

    const finishedList = installments
      .filter((i) => i.cycleInfo.isPaid)
      .sort((a, b) =>
        (b.cycleInfo.endCycleId || b.startCycleId || '').localeCompare(
          a.cycleInfo.endCycleId || a.startCycleId || ''
        )
      );
    if (finishedList.length > 0) {
      allSections.push({
        key: 'finished',
        title: 'Concluídos',
        items: finishedList,
        subtotalLabel: 'Encerrados',
        isIncomeGroup: false,
        isMutedHeader: true
      });
    }

    return allSections;
  }, [installments, activeFilterTab]);

  if (!isOpen) return null;

  const hasExtraSummary =
    toCents(totalMonthlyIncomeInCycle) > 0 || toCents(totalFutureInstallmentReceivable) > 0;
  const hasFutureDebt = toCents(totalFutureInstallmentDebt) > 0;
  const currentCycleLabel = formatCycleId(selectedCycleId);

  const toggleRow = (id) => {
    setExpandedId((prev) => (prev === id ? null : id));
    setConfirmAction(null);
  };

  return (
    <div
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 dark:bg-black/60 backdrop-blur-sm transition-opacity px-0 sm:p-4"
    >
      <div className="bg-white dark:bg-gray-900 w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl shadow-2xl transform transition-transform animate-slide-up flex flex-col max-h-[90vh] overflow-hidden border border-transparent dark:border-gray-800">

        {/* Cabeçalho Fixo e Compacto */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 shrink-0 border-b border-gray-100 dark:border-gray-800">
          {view === 'list' ? (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 bg-purple-50 dark:bg-purple-900/25 text-purple-600 dark:text-purple-400 rounded-xl shrink-0">
                  <Layers size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white leading-tight truncate">
                    Lançamentos do Mês
                  </h3>
                  <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 capitalize">
                    {currentCycleLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openCreateForm('expense')}
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl flex items-center gap-1 shadow-sm active:scale-95 transition-all"
                >
                  <Plus size={15} strokeWidth={2.5} />
                  Novo
                </button>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="p-2 bg-gray-100 dark:bg-gray-800 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 active:scale-95 transition-colors"
                  aria-label="Fechar painel"
                >
                  <X size={18} />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={handleBackToList}
                  className="p-2 -ml-1 bg-gray-100 dark:bg-gray-800 rounded-full text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 active:scale-95 transition-colors shrink-0"
                  aria-label="Voltar para a lista"
                >
                  <ArrowLeft size={18} />
                </button>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white leading-tight truncate">
                    {isEditing ? 'Editar Lançamento' : 'Novo Lançamento'}
                  </h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                    Diluído igualmente nas semanas do mês
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloseModal}
                className="p-2 bg-gray-100 dark:bg-gray-800 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 active:scale-95 transition-colors shrink-0"
                aria-label="Fechar painel"
              >
                <X size={18} />
              </button>
            </>
          )}
        </div>

        {/* Corpo com Rolagem */}
        <div className="overflow-y-auto px-5 sm:px-6 py-4 flex-1">
          {view === 'list' ? (
            <div className="space-y-4 pb-2">

              {/* Faixa Única de Resumo (adaptativa, neutra e sem cards zerados) */}
              {(installments.length > 0 || toCents(totalCommittedInCycle) > 0 || hasExtraSummary) && (
                <div className="bg-gray-50/90 dark:bg-gray-800/50 border border-gray-200/70 dark:border-gray-700/60 rounded-2xl overflow-hidden">
                  {hasExtraSummary ? (
                    <div className="grid grid-cols-2 divide-x divide-gray-200/70 dark:divide-gray-700/60">
                      <div className="px-3.5 py-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />
                          <span className="truncate">Comprometido</span>
                        </div>
                        <p className="text-base sm:text-lg font-bold text-gray-900 dark:text-white tabular-nums mt-0.5 leading-tight">
                          {formatCurrency(totalCommittedInCycle)}
                        </p>
                        {hasFutureDebt && (
                          <p className="text-[10.5px] text-gray-400 dark:text-gray-500 tabular-nums mt-0.5 truncate">
                            Futuro: {formatCurrency(totalFutureInstallmentDebt)}
                          </p>
                        )}
                      </div>

                      <div className="px-3.5 py-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                          <span className="truncate">Extras no mês</span>
                        </div>
                        <p className="text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5 leading-tight">
                          +{formatCurrency(totalMonthlyIncomeInCycle)}
                        </p>
                        {toCents(totalFutureInstallmentReceivable) > 0 && (
                          <p className="text-[10.5px] text-gray-400 dark:text-gray-500 tabular-nums mt-0.5 truncate">
                            A receber: +{formatCurrency(totalFutureInstallmentReceivable)}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : hasFutureDebt ? (
                    <div className="grid grid-cols-2 divide-x divide-gray-200/70 dark:divide-gray-700/60">
                      <div className="px-3.5 py-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />
                          <span className="truncate">Comprometido no mês</span>
                        </div>
                        <p className="text-base sm:text-lg font-bold text-gray-900 dark:text-white tabular-nums mt-0.5 leading-tight">
                          {formatCurrency(totalCommittedInCycle)}
                        </p>
                      </div>

                      <div className="px-3.5 py-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-gray-400 shrink-0" />
                          <span className="truncate">Próximos meses</span>
                        </div>
                        <p className="text-base sm:text-lg font-bold text-gray-700 dark:text-gray-200 tabular-nums mt-0.5 leading-tight">
                          {formatCurrency(totalFutureInstallmentDebt)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between px-4 py-3">
                      <div className="flex items-center gap-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />
                        <span>Comprometido em {formatCycleId(selectedCycleId, 'short')}</span>
                      </div>
                      <span className="text-base font-bold text-gray-900 dark:text-white tabular-nums">
                        {formatCurrency(totalCommittedInCycle)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Abas de Filtro */}
              {installments.length > 0 && (
                <div
                  className={`grid gap-1 bg-gray-100 dark:bg-gray-800/80 p-1 rounded-xl ${
                    paidCount > 0 ? 'grid-cols-3' : 'grid-cols-2'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setFilterTab('current');
                      setConfirmAction(null);
                    }}
                    className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all truncate ${
                      activeFilterTab === 'current'
                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                    }`}
                  >
                    Neste mês ({activeInCycleCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFilterTab('all');
                      setConfirmAction(null);
                    }}
                    className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all truncate ${
                      activeFilterTab === 'all'
                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                    }`}
                  >
                    Todos ({installments.length})
                  </button>
                  {paidCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterTab('finished');
                        setConfirmAction(null);
                      }}
                      className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all truncate ${
                        activeFilterTab === 'finished'
                          ? 'bg-white dark:bg-gray-700 text-emerald-600 dark:text-emerald-400 shadow-sm'
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                      }`}
                    >
                      Concluídos ({paidCount})
                    </button>
                  )}
                </div>
              )}

              {/* Lista Agrupada ou Estado Vazio */}
              {sections.length === 0 ? (
                <div className="py-10 px-4 text-center border border-dashed border-gray-200 dark:border-gray-800 rounded-2xl">
                  <div className="w-11 h-11 bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 rounded-full flex items-center justify-center mx-auto mb-3">
                    <Layers size={20} />
                  </div>
                  <h5 className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                    {installments.length === 0
                      ? 'Nenhum lançamento mensal cadastrado'
                      : 'Nenhum item ativo neste mês'}
                  </h5>
                  <p className="text-xs text-gray-400 dark:text-gray-500 max-w-xs mx-auto mt-1 leading-relaxed">
                    {installments.length === 0
                      ? 'Cadastre parcelamentos, contas fixas ou dinheiro extra para diluir automaticamente nas semanas.'
                      : 'Os registros existentes pertencem a outros ciclos.'}
                  </p>

                  {installments.length === 0 ? (
                    <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                      <button
                        type="button"
                        onClick={() => openCreateForm('expense')}
                        className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all"
                      >
                        <Plus size={14} /> Compra ou conta fixa
                      </button>
                      <button
                        type="button"
                        onClick={() => openCreateForm('income')}
                        className="px-3.5 py-2 bg-emerald-50 dark:bg-emerald-900/25 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/50 text-xs font-bold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all"
                      >
                        <TrendingUp size={14} /> Dinheiro extra
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFilterTab('all')}
                      className="mt-4 px-3.5 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold rounded-xl active:scale-95 transition-all"
                    >
                      Ver todos os lançamentos ({installments.length})
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {sections.map((section) => (
                    <section key={section.key} className="space-y-1.5">
                      {/* Cabeçalho da Seção com Quantidade e Subtotal */}
                      <div className="flex items-center justify-between px-1">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                          {section.title} · {section.items.length}
                        </h4>
                        {section.subtotalLabel && (
                          <span
                            className={`text-xs font-bold tabular-nums ${
                              section.isIncomeGroup
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : section.isMutedHeader
                                  ? 'text-gray-400 dark:text-gray-500 font-semibold'
                                  : 'text-gray-600 dark:text-gray-300'
                            }`}
                          >
                            {section.subtotalLabel}
                          </span>
                        )}
                      </div>

                      {/* Bloco Único de Linhas com Divisores Sutis */}
                      <div className="bg-white dark:bg-gray-800/60 border border-gray-200/70 dark:border-gray-700/60 rounded-2xl overflow-hidden divide-y divide-gray-100 dark:divide-gray-800/90">
                        {section.items.map((item) => {
                          const { cycleInfo } = item;
                          const isExpanded = expandedId === item.id;
                          const isMeal = item.source === 'meal';
                          const isIncomeItem = item.direction === 'income';
                          const isPaid = cycleInfo.isPaid;
                          const isActive = cycleInfo.isActive;
                          const isFuture = cycleInfo.status === 'future';
                          const isSingle = !item.isRecurring && item.installmentCount === 1;
                          const isMultiInstallment = !item.isRecurring && (item.installmentCount || 1) > 1;
                          const canStopRecurring =
                            item.isRecurring &&
                            isActive &&
                            getCycleDifference(item.startCycleId, selectedCycleId) > 0;

                          const percentPaid = isMultiInstallment
                            ? isPaid
                              ? 100
                              : isActive
                                ? Math.min(100, Math.round((cycleInfo.current / item.installmentCount) * 100))
                                : 0
                            : 0;

                          const startShort = formatCycleId(item.startCycleId, 'short');
                          const endShort = cycleInfo.endCycleId
                            ? formatCycleId(cycleInfo.endCycleId, 'short')
                            : null;

                          // Sublinha curta e objetiva no estado recolhido
                          let subtitleText;
                          if (item.isRecurring) {
                            if (isPaid) {
                              subtitleText = `Encerrada em ${endShort || startShort}`;
                            } else if (isFuture) {
                              subtitleText = `${isIncomeItem ? 'Renda fixa' : 'Fixa'} • inicia ${startShort}`;
                            } else if (cycleInfo.isEndedRecurring) {
                              subtitleText = `Fixa • encerra ${endShort}`;
                            } else {
                              subtitleText = isIncomeItem ? 'Renda fixa mensal' : 'Fixa mensal';
                            }
                          } else if (isSingle) {
                            const singleWord = isIncomeItem ? 'Único (1x)' : 'Única (1x)';
                            subtitleText = isFuture
                              ? `${singleWord} • inicia ${startShort}`
                              : `${singleWord} • ${startShort}`;
                          } else if (isPaid) {
                            subtitleText = `${item.installmentCount}/${item.installmentCount} • concluído ${endShort}`;
                          } else if (isFuture) {
                            subtitleText = `${item.installmentCount}x • inicia ${startShort}`;
                          } else {
                            subtitleText = `${cycleInfo.current}/${item.installmentCount} • acaba ${endShort}`;
                          }

                          const displayAmount = isActive ? cycleInfo.amount : item.installmentAmount;
                          const isConfirmingThis = confirmAction?.id === item.id;

                          return (
                            <div
                              key={item.id}
                              className={isPaid ? 'bg-gray-50/40 dark:bg-gray-900/20' : ''}
                            >
                              {/* Linha Compacta Clicável */}
                              <button
                                type="button"
                                onClick={() => toggleRow(item.id)}
                                aria-expanded={isExpanded}
                                className="w-full text-left px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 hover:bg-gray-50/80 dark:hover:bg-gray-800/70 transition-colors"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className={`text-sm font-semibold truncate ${
                                        isPaid
                                          ? 'text-gray-500 dark:text-gray-400'
                                          : 'text-gray-900 dark:text-white'
                                      }`}
                                    >
                                      {item.description}
                                    </span>

                                    {isMeal && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-100/90 dark:bg-orange-900/35 text-orange-700 dark:text-orange-300 shrink-0">
                                        VR
                                      </span>
                                    )}

                                    {isActive && !isSingle && cycleInfo.isLastInstallment && (
                                      <span
                                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                          isIncomeItem
                                            ? 'bg-emerald-100/80 dark:bg-emerald-900/35 text-emerald-700 dark:text-emerald-300'
                                            : 'bg-purple-100/80 dark:bg-purple-900/35 text-purple-700 dark:text-purple-300'
                                        }`}
                                      >
                                        Último mês
                                      </span>
                                    )}

                                    {isFuture && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100/80 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 shrink-0">
                                        Em breve
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2 mt-0.5">
                                    <span className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                      {subtitleText}
                                    </span>

                                    {isMultiInstallment && isActive && (
                                      <div className="w-12 h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden shrink-0">
                                        <div
                                          className={`h-full rounded-full ${
                                            isIncomeItem
                                              ? 'bg-emerald-500'
                                              : 'bg-purple-500 dark:bg-purple-400'
                                          }`}
                                          style={{ width: `${percentPaid}%` }}
                                        />
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={`text-sm font-bold tabular-nums ${
                                      isPaid || isFuture
                                        ? 'text-gray-400 dark:text-gray-500'
                                        : isIncomeItem
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-gray-900 dark:text-white'
                                    }`}
                                  >
                                    {isIncomeItem ? '+' : ''}
                                    {formatCurrency(displayAmount)}
                                  </span>
                                  <span className="text-gray-400 dark:text-gray-500">
                                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                  </span>
                                </div>
                              </button>

                              {/* Detalhes Sob Demanda + Ações */}
                              {isExpanded && (
                                <div className="px-3.5 sm:px-4 pb-3.5 pt-2.5 bg-gray-50/75 dark:bg-gray-900/45 border-t border-gray-100 dark:border-gray-800/80 space-y-3">
                                  {/* Barra de progresso completa para parcelamentos */}
                                  {isMultiInstallment && (
                                    <div>
                                      <div className="flex justify-between text-[11px] text-gray-500 dark:text-gray-400 mb-1">
                                        <span>
                                          {isPaid
                                            ? `${item.installmentCount} de ${item.installmentCount} concluídas`
                                            : isFuture
                                              ? `Inicia em ${cycleInfo.startCycleFormatted}`
                                              : `Parcela ${cycleInfo.current} de ${item.installmentCount}`}
                                        </span>
                                        <span className="font-semibold tabular-nums">
                                          {percentPaid}%
                                        </span>
                                      </div>
                                      <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                        <div
                                          className={`h-full rounded-full transition-all duration-300 ${
                                            isPaid || isIncomeItem
                                              ? 'bg-emerald-500'
                                              : 'bg-purple-600 dark:bg-purple-500'
                                          }`}
                                          style={{ width: `${percentPaid}%` }}
                                        />
                                      </div>
                                    </div>
                                  )}

                                  {/* Grade compacta de metadados */}
                                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                                    {isMultiInstallment ? (
                                      <>
                                        <div>
                                          <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                            Período
                                          </span>
                                          <span className="font-semibold text-gray-700 dark:text-gray-200">
                                            {startShort} → {endShort}
                                          </span>
                                        </div>
                                        <div>
                                          <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                            {isIncomeItem ? 'Total a receber' : 'Valor total'}
                                          </span>
                                          <span className="font-semibold text-gray-700 dark:text-gray-200 tabular-nums">
                                            {formatCurrency(item.totalAmount)}
                                          </span>
                                        </div>
                                        {!isPaid && (
                                          <div>
                                            <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                              {isIncomeItem ? 'Restante a receber' : 'Restante (próx. meses)'}
                                            </span>
                                            <span className="font-semibold text-gray-700 dark:text-gray-200 tabular-nums">
                                              {cycleInfo.remainingAfterThisCycle > 0
                                                ? `${cycleInfo.remainingAfterThisCycle}x · ${formatCurrency(cycleInfo.futureDebt)}`
                                                : 'Quitado após este mês'}
                                            </span>
                                          </div>
                                        )}
                                        <div>
                                          <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                            {isIncomeItem ? 'Destino' : 'Origem'}
                                          </span>
                                          <span className="font-semibold text-gray-700 dark:text-gray-200 inline-flex items-center gap-1">
                                            {isMeal ? <Utensils size={11} className="text-orange-500" /> : <CreditCard size={11} className="text-gray-400" />}
                                            {isMeal ? 'Vale Refeição (VR)' : 'Cartão'}
                                          </span>
                                        </div>
                                      </>
                                    ) : item.isRecurring ? (
                                      <>
                                        <div>
                                          <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                            Início
                                          </span>
                                          <span className="font-semibold text-gray-700 dark:text-gray-200">
                                            {cycleInfo.startCycleFormatted}
                                          </span>
                                        </div>
                                        <div>
                                          <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                            Vigência
                                          </span>
                                          <span className="font-semibold text-gray-700 dark:text-gray-200">
                                            {cycleInfo.isEndedRecurring
                                              ? `Até ${cycleInfo.endCycleFormatted}`
                                              : 'Contínua todo mês'}
                                          </span>
                                        </div>
                                        <div>
                                          <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                            {isIncomeItem ? 'Destino' : 'Origem'}
                                          </span>
                                          <span className="font-semibold text-gray-700 dark:text-gray-200 inline-flex items-center gap-1">
                                            {isMeal ? <Utensils size={11} className="text-orange-500" /> : <CreditCard size={11} className="text-gray-400" />}
                                            {isMeal ? 'Vale Refeição (VR)' : 'Cartão'}
                                          </span>
                                        </div>
                                      </>
                                    ) : (
                                      <>
                                        <div>
                                          <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                            Ciclo aplicado
                                          </span>
                                          <span className="font-semibold text-gray-700 dark:text-gray-200">
                                            {cycleInfo.startCycleFormatted} (1x)
                                          </span>
                                        </div>
                                        <div>
                                          <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                            {isIncomeItem ? 'Destino' : 'Origem'}
                                          </span>
                                          <span className="font-semibold text-gray-700 dark:text-gray-200 inline-flex items-center gap-1">
                                            {isMeal ? <Utensils size={11} className="text-orange-500" /> : <CreditCard size={11} className="text-gray-400" />}
                                            {isMeal ? 'Vale Refeição (VR)' : 'Cartão'}
                                          </span>
                                        </div>
                                      </>
                                    )}
                                  </div>

                                  {/* Ações ou Confirmação Inline */}
                                  {isConfirmingThis ? (
                                    <div className="p-2.5 bg-red-50/90 dark:bg-red-900/20 border border-red-200/70 dark:border-red-900/40 rounded-xl space-y-2">
                                      <p className="text-xs font-medium text-red-800 dark:text-red-200 leading-snug">
                                        {confirmAction.mode === 'stop'
                                          ? `Encerrar a partir de ${formatCycleId(selectedCycleId, 'short')}? Os meses anteriores ficam preservados.`
                                          : 'Excluir este lançamento de todos os ciclos?'}
                                      </p>
                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setConfirmAction(null)}
                                          className="px-2.5 py-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-white/60 dark:hover:bg-gray-800 rounded-lg transition-colors"
                                        >
                                          Cancelar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            confirmAction.mode === 'stop'
                                              ? handleConfirmStop(item)
                                              : handleConfirmDelete(item)
                                          }
                                          className={`px-3 py-1.5 text-xs font-bold text-white rounded-lg active:scale-95 transition-all ${
                                            confirmAction.mode === 'stop'
                                              ? 'bg-purple-600 hover:bg-purple-700'
                                              : 'bg-red-600 hover:bg-red-700'
                                          }`}
                                        >
                                          {confirmAction.mode === 'stop' ? 'Confirmar encerramento' : 'Confirmar exclusão'}
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-200/60 dark:border-gray-800">
                                      <button
                                        type="button"
                                        onClick={() => openEditForm(item)}
                                        className="px-3 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-semibold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all"
                                      >
                                        <Pencil size={13} />
                                        Editar
                                      </button>

                                      <div className="flex items-center gap-1.5">
                                        {canStopRecurring && (
                                          <button
                                            type="button"
                                            onClick={() => setConfirmAction({ id: item.id, mode: 'stop' })}
                                            className="px-2.5 py-1.5 text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900/25 text-xs font-semibold rounded-xl flex items-center gap-1 active:scale-95 transition-colors"
                                            title={`Encerrar a partir de ${currentCycleLabel}`}
                                          >
                                            <PauseCircle size={14} />
                                            Encerrar
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => setConfirmAction({ id: item.id, mode: 'delete' })}
                                          className="px-2.5 py-1.5 text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 text-xs font-semibold rounded-xl flex items-center gap-1 active:scale-95 transition-colors"
                                        >
                                          <Trash2 size={14} />
                                          Excluir
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* Tela Dedicada de Criação / Edição */
            <form onSubmit={handleSubmit} className="space-y-4 pb-2">
              {/* Direção: Despesa ou Dinheiro Extra */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-gray-100 dark:bg-gray-800 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setDirection('expense')}
                  className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 ${
                    !isIncomeDirection
                      ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                  }`}
                >
                  <TrendingDown
                    size={15}
                    className={!isIncomeDirection ? 'text-purple-600 dark:text-purple-400' : ''}
                  />
                  Despesa
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!isIncomeDirection) {
                      setDirection('income');
                      if (!isEditing) setType('single');
                    }
                  }}
                  className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 ${
                    isIncomeDirection
                      ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                  }`}
                >
                  <TrendingUp
                    size={15}
                    className={isIncomeDirection ? 'text-emerald-500 dark:text-emerald-400' : ''}
                  />
                  Dinheiro Extra
                </button>
              </div>

              {/* Modalidade: Único (1x), Parcelado ou Fixo */}
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-gray-100 dark:bg-gray-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setType('single')}
                  className={`py-2 px-2 rounded-lg text-xs font-bold transition-all ${
                    type === 'single'
                      ? isIncomeDirection
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-purple-600 text-white shadow-sm'
                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  Único (1x)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setType('installment');
                    if (parsedInstallmentCount < 2) {
                      setInstallmentCountInput('2');
                      setPreservedTotalAmount(null);
                    }
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-bold transition-all ${
                    type === 'installment'
                      ? isIncomeDirection
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-purple-600 text-white shadow-sm'
                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  Parcelado
                </button>
                <button
                  type="button"
                  onClick={() => setType('recurring')}
                  className={`py-2 px-2 rounded-lg text-xs font-bold transition-all ${
                    type === 'recurring'
                      ? isIncomeDirection
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-purple-600 text-white shadow-sm'
                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  {isIncomeDirection ? 'Renda Fixa' : 'Fixa Mensal'}
                </button>
              </div>

              {/* Card de Valor em Destaque */}
              <div
                className={`rounded-2xl border px-4 py-4 flex flex-col items-center ${
                  isIncomeDirection
                    ? 'bg-emerald-50/70 dark:bg-emerald-900/15 border-emerald-200/70 dark:border-emerald-800/40'
                    : 'bg-gray-50 dark:bg-gray-800/70 border-gray-200/70 dark:border-gray-700/70'
                }`}
              >
                <div className="w-full flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    {type === 'recurring'
                      ? 'Valor mensal'
                      : type === 'single' || parsedInstallmentCount === 1
                        ? isIncomeDirection
                          ? 'Valor extra no mês'
                          : 'Valor único (1x)'
                        : amountMode === 'total'
                          ? isIncomeDirection
                            ? 'Total a receber'
                            : 'Valor total'
                          : 'Valor da parcela'}
                  </span>

                  {/* Alternância compacta Total / Parcela */}
                  {type === 'installment' && parsedInstallmentCount > 1 && (
                    <div className="inline-flex bg-white dark:bg-gray-900/70 border border-gray-200 dark:border-gray-700 p-0.5 rounded-lg">
                      <button
                        type="button"
                        onClick={() => handleToggleAmountMode('total')}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-all ${
                          amountMode === 'total'
                            ? isIncomeDirection
                              ? 'bg-emerald-600 text-white'
                              : 'bg-purple-600 text-white'
                            : 'text-gray-500 dark:text-gray-400'
                        }`}
                      >
                        Total
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleAmountMode('installment')}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-all ${
                          amountMode === 'installment'
                            ? isIncomeDirection
                              ? 'bg-emerald-600 text-white'
                              : 'bg-purple-600 text-white'
                            : 'text-gray-500 dark:text-gray-400'
                        }`}
                      >
                        Parcela
                      </button>
                    </div>
                  )}
                </div>

                <div
                  className={`flex items-center justify-center text-3xl sm:text-4xl font-bold ${
                    isIncomeDirection
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-gray-900 dark:text-white'
                  }`}
                >
                  <span
                    className={`text-xl font-semibold mr-1.5 mt-1 shrink-0 ${
                      isIncomeDirection
                        ? 'text-emerald-500/80 dark:text-emerald-500'
                        : 'text-gray-400 dark:text-gray-500'
                    }`}
                  >
                    {isIncomeDirection ? '+R$' : 'R$'}
                  </span>
                  <CurrencyInput
                    value={amount}
                    onChange={(val) => {
                      setAmount(val);
                      setPreservedTotalAmount(null);
                    }}
                    placeholder="0,00"
                    className="w-48 max-w-full bg-transparent border-0 p-0 text-center focus:ring-0 outline-none placeholder-gray-300 dark:placeholder-gray-600 tabular-nums"
                    required
                    autoFocus={!isEditing}
                  />
                </div>
              </div>

              {/* Origem / Destino (VR sob demanda quando o usuário não usa VR) */}
              {showSourceSelector ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSource('credit')}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold border-2 transition-all ${
                      source === 'credit'
                        ? isIncomeDirection
                          ? 'bg-emerald-50/70 dark:bg-emerald-900/25 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                          : 'bg-purple-50/70 dark:bg-purple-900/25 border-purple-500 text-purple-700 dark:text-purple-300'
                        : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-400'
                    }`}
                  >
                    <CreditCard size={14} /> Cartão
                  </button>
                  <button
                    type="button"
                    onClick={() => setSource('meal')}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold border-2 transition-all ${
                      source === 'meal'
                        ? 'bg-orange-50/70 dark:bg-orange-900/25 border-orange-500 text-orange-600 dark:text-orange-300'
                        : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-400'
                    }`}
                  >
                    <Utensils size={14} /> VR
                  </button>
                </div>
              ) : (
                <div className="flex justify-end -mt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMealSelector(true);
                      setSource('meal');
                    }}
                    className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1"
                  >
                    <Utensils size={12} /> Usar Vale Refeição (VR)
                  </button>
                </div>
              )}

              {/* Descrição */}
              <div>
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                  Descrição
                </label>
                <ClearableTextInput
                  value={description}
                  onChange={setDescription}
                  placeholder={
                    isIncomeDirection
                      ? type === 'single'
                        ? 'Ex: 13º salário, Bônus, Freelance...'
                        : type === 'installment'
                          ? 'Ex: Venda parcelada, Reembolso...'
                          : 'Ex: Auxílio mensal, Bolsa, Aluguel...'
                      : type === 'single'
                        ? 'Ex: IPVA, Seguro, Consulta...'
                        : type === 'installment'
                          ? 'Ex: Notebook, Celular, Sofá...'
                          : 'Ex: Aluguel, Internet, Streaming...'
                  }
                  className={`w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 text-sm font-medium text-gray-900 dark:text-white outline-none focus:ring-2 ${
                    isIncomeDirection ? 'focus:ring-emerald-500' : 'focus:ring-purple-500'
                  }`}
                  required
                />
              </div>

              {/* Parcelas (apenas no modo Parcelado) */}
              {type === 'installment' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Parcelas
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="1"
                        max="72"
                        value={installmentCountInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            setInstallmentCountInput('');
                            if (amountMode === 'installment') setPreservedTotalAmount(null);
                            return;
                          }
                          const n = parseInt(raw, 10);
                          if (!Number.isNaN(n)) {
                            setInstallmentCountInput(String(Math.min(72, Math.max(1, n))));
                            if (amountMode === 'installment') setPreservedTotalAmount(null);
                          }
                        }}
                        onBlur={() => {
                          if (installmentCountInput === '' || parseInt(installmentCountInput, 10) < 1) {
                            setInstallmentCountInput('2');
                          }
                        }}
                        className={`w-16 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-1.5 text-center font-bold text-sm outline-none focus:ring-2 ${
                          isIncomeDirection
                            ? 'text-emerald-700 dark:text-emerald-300 focus:ring-emerald-500'
                            : 'text-purple-700 dark:text-purple-300 focus:ring-purple-500'
                        }`}
                      />
                      <span className="text-xs font-bold text-gray-500">x</span>
                    </div>
                  </div>

                  <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                    {[2, 3, 4, 6, 10, 12, 18, 24].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => {
                          setInstallmentCountInput(String(num));
                          if (amountMode === 'installment') setPreservedTotalAmount(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-all ${
                          parsedInstallmentCount === num && installmentCountInput !== ''
                            ? isIncomeDirection
                              ? 'bg-emerald-600 text-white shadow-sm'
                              : 'bg-purple-600 text-white shadow-sm'
                            : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                        }`}
                      >
                        {num}x
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Mês Inicial */}
              <div>
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                  {type === 'single' || (type === 'installment' && parsedInstallmentCount === 1)
                    ? 'Mês do lançamento'
                    : 'Mês de início'}
                </label>
                <div className="relative">
                  <select
                    value={effectiveStartCycle}
                    onChange={(e) => setCustomStartCycle(e.target.value)}
                    className={`w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 pr-9 text-sm font-semibold text-gray-900 dark:text-white outline-none focus:ring-2 appearance-none cursor-pointer ${
                      isIncomeDirection ? 'focus:ring-emerald-500' : 'focus:ring-purple-500'
                    }`}
                  >
                    {availableCycles.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute right-3 top-3.5 text-gray-400">
                    <Calendar size={16} />
                  </div>
                </div>
              </div>

              {/* Opção de reativação ao editar conta fixa previamente encerrada */}
              {isEditing && editingItem?.isRecurring && editingItem?.endCycleId && type === 'recurring' && (
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-900/15 border border-amber-200/70 dark:border-amber-800/40">
                  <span className="text-xs text-amber-800 dark:text-amber-200 leading-snug">
                    {reactivateRecurring
                      ? 'Voltará a ser lançada todos os meses.'
                      : `Encerrada após ${formatCycleId(editingItem.endCycleId, 'short')}.`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReactivateRecurring((prev) => !prev)}
                    className="px-2.5 py-1 bg-white dark:bg-gray-800 border border-amber-300/70 dark:border-amber-700 text-amber-700 dark:text-amber-300 text-xs font-bold rounded-lg flex items-center gap-1 shrink-0 active:scale-95 transition-all"
                  >
                    <RotateCcw size={12} />
                    {reactivateRecurring ? 'Manter encerrada' : 'Reativar'}
                  </button>
                </div>
              )}

              {/* Prévia Compacta em Tempo Real */}
              {Number(amount) > 0 && (
                <div className="px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/70 border border-gray-200/70 dark:border-gray-700/60 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2 text-gray-700 dark:text-gray-200 font-semibold">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <CheckCircle2
                        size={14}
                        className={`shrink-0 ${
                          isIncomeDirection ? 'text-emerald-500' : 'text-purple-500'
                        }`}
                      />
                      <span className="truncate">
                        {type === 'single' || (type === 'installment' && previewData.count === 1)
                          ? `Único em ${previewData.startShort}: ${isIncomeDirection ? '+' : ''}${formatCurrency(previewData.calculatedTotal)}`
                          : type === 'recurring'
                            ? `Todo mês a partir de ${previewData.startShort}: ${isIncomeDirection ? '+' : ''}${formatCurrency(previewData.calculatedInstallment)}`
                            : `${previewData.count}x de ${isIncomeDirection ? '+' : ''}${formatCurrency(previewData.firstInstallment)}/mês`}
                      </span>
                    </span>

                    {type === 'installment' && previewData.count > 1 && (
                      <span className="text-[11px] text-gray-500 dark:text-gray-400 shrink-0 tabular-nums">
                        Total {formatCurrency(previewData.calculatedTotal)}
                      </span>
                    )}
                  </div>

                  {type === 'installment' && previewData.count > 1 && (
                    <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400 pl-5">
                      <span className="inline-flex items-center gap-1">
                        {previewData.startShort} <ArrowRight size={11} /> {previewData.endShort}
                      </span>
                      {previewData.hasRemainderSplit && (
                        <span className="tabular-nums">
                          Última: {isIncomeDirection ? '+' : ''}{formatCurrency(previewData.lastInstallment)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Botão Principal */}
              <button
                type="submit"
                disabled={!description.trim() || Number(amount) <= 0}
                className={`w-full py-3.5 text-white font-bold text-sm rounded-2xl shadow-lg active:scale-[0.98] transition-all disabled:opacity-40 disabled:pointer-events-none ${
                  isIncomeDirection
                    ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25 dark:shadow-none'
                    : 'bg-purple-600 hover:bg-purple-700 shadow-purple-600/25 dark:shadow-none'
                }`}
              >
                {isEditing
                  ? 'Salvar Alterações'
                  : isIncomeDirection
                    ? 'Adicionar Dinheiro Extra'
                    : 'Adicionar Lançamento'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
