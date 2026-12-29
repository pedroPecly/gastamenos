import { useState, useMemo, useCallback } from 'react';
import {
  X, HandCoins, CheckCircle2, Trash2, Plus, Pencil,
  ChevronDown, ChevronUp, ArrowLeft, CreditCard, Utensils, Calendar
} from 'lucide-react';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import { useModalDismiss } from '../hooks/useModalDismiss';
import { formatCurrency, toCents, fromCents } from '../utils/money';
import CurrencyInput from './CurrencyInput';
import ClearableTextInput from './ClearableTextInput';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

const toInputDateValue = (isoString) => {
  if (!isoString) return '';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getPendingDateMeta = (isoString) => {
  const parsed = isoString ? new Date(isoString) : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const formattedDate = safeDate.toLocaleDateString('pt-BR');

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const itemMidnight = new Date(
    safeDate.getFullYear(),
    safeDate.getMonth(),
    safeDate.getDate()
  ).getTime();
  const diffDays = Math.round((todayMidnight - itemMidnight) / MS_PER_DAY);

  let subtitle;
  let statusText;

  if (diffDays === 0) {
    subtitle = 'Hoje';
    statusText = 'Registrado hoje';
  } else if (diffDays === 1) {
    subtitle = 'Ontem';
    statusText = 'Em aberto há 1 dia';
  } else if (diffDays > 1) {
    subtitle = `${formattedDate} • há ${diffDays} dias`;
    statusText = `Em aberto há ${diffDays} dias`;
  } else if (diffDays === -1) {
    subtitle = `${formattedDate} • amanhã`;
    statusText = 'Previsto para amanhã';
  } else {
    const daysAhead = Math.abs(diffDays);
    subtitle = `${formattedDate} • em ${daysAhead} dias`;
    statusText = `Previsto em ${daysAhead} dias`;
  }

  return {
    formattedDate,
    subtitle,
    statusText,
    timestamp: itemMidnight
  };
};

export default function PendingIncomesModal({ isOpen, onClose, initialFocusId = null }) {
  const {
    pendingIncomes,
    addPendingIncome,
    updatePendingIncome,
    deletePendingIncome,
    restorePendingIncome,
    receivePendingIncome,
    weeklyData,
    hasMeal
  } = useFinance();
  const { showToast } = useToast();

  // Navegação interna do modal: 'list' (consulta) | 'form' (criação ou edição)
  const [view, setView] = useState('list');
  const [editingId, setEditingId] = useState(null);
  const [expandedId, setExpandedId] = useState(() => initialFocusId || null);
  const [rowMode, setRowMode] = useState('details'); // 'details' | 'receive' | 'delete'

  // Campos do formulário de cadastro/edição
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');

  // Campos do fluxo inline de recebimento
  const [receiveWeek, setReceiveWeek] = useState('');
  const [receiveSource, setReceiveSource] = useState('credit');
  const [showMealSelector, setShowMealSelector] = useState(false);

  const resetFormState = useCallback(() => {
    setEditingId(null);
    setDescription('');
    setAmount('');
    setDate('');
  }, []);

  const resetReceiveState = useCallback(() => {
    setReceiveWeek('');
    setReceiveSource('credit');
    setShowMealSelector(false);
  }, []);

  const handleClose = useCallback(() => {
    setView('list');
    setExpandedId(null);
    setRowMode('details');
    resetFormState();
    resetReceiveState();
    onClose();
  }, [onClose, resetFormState, resetReceiveState]);

  const { handleBackdropClick } = useModalDismiss(isOpen, handleClose);

  const editingItem = useMemo(
    () => (editingId ? pendingIncomes.find((item) => item.id === editingId) || null : null),
    [editingId, pendingIncomes]
  );

  const isEditing = Boolean(editingItem);
  const showSourceSelector = hasMeal || receiveSource === 'meal' || showMealSelector;

  const defaultWeek =
    weeklyData.find((w) => w.status === 'current')?.weekNumber ||
    weeklyData[0]?.weekNumber ||
    1;

  const effectiveReceiveWeek =
    receiveWeek === 'month'
      ? 'month'
      : receiveWeek && weeklyData.some((w) => w.weekNumber === Number(receiveWeek))
        ? receiveWeek
        : defaultWeek;

  const pendingTotal = useMemo(
    () => fromCents(pendingIncomes.reduce((acc, curr) => acc + toCents(curr.amount), 0)),
    [pendingIncomes]
  );

  // Ordena da mais recente para a mais antiga e pré-calcula metadados de data
  const sortedPendingItems = useMemo(() => {
    return pendingIncomes
      .map((item) => ({
        ...item,
        dateMeta: getPendingDateMeta(item.date)
      }))
      .sort((a, b) => {
        if (b.dateMeta.timestamp !== a.dateMeta.timestamp) {
          return b.dateMeta.timestamp - a.dateMeta.timestamp;
        }
        return (a.description || '').localeCompare(b.description || '', 'pt-BR');
      });
  }, [pendingIncomes]);

  const oldestDateLabel = useMemo(() => {
    if (sortedPendingItems.length <= 1) return null;
    const oldest = sortedPendingItems[sortedPendingItems.length - 1];
    return oldest?.dateMeta?.formattedDate || null;
  }, [sortedPendingItems]);

  if (!isOpen) return null;

  const openCreateForm = () => {
    resetFormState();
    setRowMode('details');
    setView('form');
  };

  const openEditForm = (item) => {
    setEditingId(item.id);
    setDescription(item.description || '');
    setAmount(Number(item.amount).toFixed(2));
    setDate(toInputDateValue(item.date));
    setRowMode('details');
    setView('form');
  };

  const handleBackToList = () => {
    setView('list');
    resetFormState();
  };

  const toggleRow = (id) => {
    setExpandedId((prev) => (prev === id ? null : id));
    setRowMode('details');
    resetReceiveState();
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!description.trim() || numericAmount <= 0) return;

    // Usa 12:00 local para evitar que o fuso horário desloque a data em 1 dia
    const resolvedDate = date ? new Date(`${date}T12:00:00`).toISOString() : undefined;

    if (isEditing && editingItem) {
      updatePendingIncome(editingItem.id, {
        description: description.trim(),
        amount: numericAmount,
        date: resolvedDate || editingItem.date
      });
      setExpandedId(editingItem.id);
      showToast({ message: 'Pendência atualizada.', type: 'success' });
    } else {
      addPendingIncome({
        description: description.trim(),
        amount: numericAmount,
        date: resolvedDate
      });
      showToast({ message: 'Valor a receber registrado.', type: 'success' });
    }

    handleBackToList();
  };

  const handleReceiveSubmit = (e, item) => {
    e.preventDefault();
    if (!effectiveReceiveWeek) return;

    const targetAllocation =
      effectiveReceiveWeek === 'month' ? 'month' : Number(effectiveReceiveWeek);
    receivePendingIncome(item.id, targetAllocation, receiveSource);

    showToast({
      message:
        targetAllocation === 'month'
          ? `"${item.description}" recebido e diluído no mês!`
          : `"${item.description}" recebido na Semana ${targetAllocation}!`,
      type: 'success',
      duration: 3500
    });

    setExpandedId(null);
    setRowMode('details');
    resetReceiveState();
  };

  const handleConfirmDelete = (item) => {
    const snapshot = {
      id: item.id,
      description: item.description,
      amount: item.amount,
      date: item.date
    };
    deletePendingIncome(item.id);
    setExpandedId(null);
    setRowMode('details');
    showToast({
      message: `"${item.description}" removido.`,
      type: 'info',
      actionLabel: 'Desfazer',
      onAction: () => restorePendingIncome(snapshot)
    });
  };

  const previewDateText = date
    ? new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR')
    : isEditing && editingItem
      ? getPendingDateMeta(editingItem.date).formattedDate
      : 'Hoje';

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
                <div className="p-2 bg-amber-50 dark:bg-amber-900/25 text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
                  <HandCoins size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white leading-tight truncate">
                    Dinheiro a Receber
                  </h3>
                  <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 truncate">
                    {pendingIncomes.length === 0
                      ? 'Empréstimos e valores pendentes'
                      : `${pendingIncomes.length} ${pendingIncomes.length === 1 ? 'pendência em aberto' : 'pendências em aberto'}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl flex items-center gap-1 shadow-sm active:scale-95 transition-all"
                >
                  <Plus size={15} strokeWidth={2.5} />
                  Novo
                </button>
                <button
                  type="button"
                  onClick={handleClose}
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
                    {isEditing ? 'Editar Pendência' : 'Novo Valor a Receber'}
                  </h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                    Só entra no orçamento quando você confirmar o recebimento
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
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

              {/* Faixa Única de Resumo (neutra e compacta) */}
              {pendingIncomes.length > 0 && (
                <div className="bg-gray-50/90 dark:bg-gray-800/50 border border-gray-200/70 dark:border-gray-700/60 rounded-2xl overflow-hidden">
                  <div className="grid grid-cols-2 divide-x divide-gray-200/70 dark:divide-gray-700/60">
                    <div className="px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                        <span className="truncate">Total a receber</span>
                      </div>
                      <p className="text-base sm:text-lg font-bold text-gray-900 dark:text-white tabular-nums mt-0.5 leading-tight">
                        {formatCurrency(pendingTotal)}
                      </p>
                    </div>

                    <div className="px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-gray-400 shrink-0" />
                        <span className="truncate">Pendências</span>
                      </div>
                      <p className="text-base sm:text-lg font-bold text-gray-700 dark:text-gray-200 tabular-nums mt-0.5 leading-tight">
                        {pendingIncomes.length}{' '}
                        <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                          {pendingIncomes.length === 1 ? 'registro' : 'registros'}
                        </span>
                      </p>
                      {oldestDateLabel && (
                        <p className="text-[10.5px] text-gray-400 dark:text-gray-500 tabular-nums mt-0.5 truncate">
                          Mais antiga: {oldestDateLabel}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Lista de Pendências ou Estado Vazio */}
              {sortedPendingItems.length === 0 ? (
                <div className="py-10 px-4 text-center border border-dashed border-gray-200 dark:border-gray-800 rounded-2xl">
                  <div className="w-11 h-11 bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 rounded-full flex items-center justify-center mx-auto mb-3">
                    <HandCoins size={20} />
                  </div>
                  <h5 className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                    Nenhum valor pendente
                  </h5>
                  <p className="text-xs text-gray-400 dark:text-gray-500 max-w-xs mx-auto mt-1 leading-relaxed">
                    Ninguém está te devendo dinheiro no momento. Registre valores emprestados ou reembolsos para acompanhar até receber.
                  </p>
                  <button
                    type="button"
                    onClick={openCreateForm}
                    className="mt-4 px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 active:scale-95 transition-all"
                  >
                    <Plus size={14} /> Registrar valor a receber
                  </button>
                </div>
              ) : (
                <section className="space-y-1.5">
                  {/* Cabeçalho da Seção */}
                  <div className="flex items-center justify-between px-1">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                      Pendências · {sortedPendingItems.length}
                    </h4>
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      {formatCurrency(pendingTotal)}
                    </span>
                  </div>

                  {/* Bloco Único de Linhas com Divisores Sutis */}
                  <div className="bg-white dark:bg-gray-800/60 border border-gray-200/70 dark:border-gray-700/60 rounded-2xl overflow-hidden divide-y divide-gray-100 dark:divide-gray-800/90">
                    {sortedPendingItems.map((item) => {
                      const isExpanded = expandedId === item.id;
                      const isReceiving = isExpanded && rowMode === 'receive';
                      const isDeleting = isExpanded && rowMode === 'delete';

                      return (
                        <div key={item.id}>
                          {/* Linha Compacta Clicável */}
                          <button
                            type="button"
                            onClick={() => toggleRow(item.id)}
                            aria-expanded={isExpanded}
                            className="w-full text-left px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 hover:bg-gray-50/80 dark:hover:bg-gray-800/70 transition-colors"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="text-sm font-semibold text-gray-900 dark:text-white truncate block">
                                {item.description}
                              </span>
                              <span className="text-[11px] text-gray-500 dark:text-gray-400 truncate block mt-0.5">
                                {item.dateMeta.subtitle}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                                {formatCurrency(item.amount)}
                              </span>
                              <span className="text-gray-400 dark:text-gray-500">
                                {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                              </span>
                            </div>
                          </button>

                          {/* Detalhes Sob Demanda + Fluxos de Recebimento e Ações */}
                          {isExpanded && (
                            <div className="px-3.5 sm:px-4 pb-3.5 pt-2.5 bg-gray-50/75 dark:bg-gray-900/45 border-t border-gray-100 dark:border-gray-800/80 space-y-3">
                              {isReceiving ? (
                                <form
                                  onSubmit={(e) => handleReceiveSubmit(e, item)}
                                  className="space-y-3"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-gray-700 dark:text-gray-200">
                                      Confirmar recebimento
                                    </span>
                                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                      +{formatCurrency(item.amount)}
                                    </span>
                                  </div>

                                  {/* Onde aplicar (mês inteiro ou semana específica) */}
                                  <div>
                                    <div className="flex items-center justify-between mb-1">
                                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                        Onde aplicar
                                      </label>
                                      {!showSourceSelector && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setShowMealSelector(true);
                                            setReceiveSource('meal');
                                          }}
                                          className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1"
                                        >
                                          <Utensils size={11} /> Receber no VR
                                        </button>
                                      )}
                                    </div>
                                    <select
                                      value={effectiveReceiveWeek}
                                      onChange={(e) => setReceiveWeek(e.target.value)}
                                      className="w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                                    >
                                      <option value="month">Mês inteiro (diluído nas semanas)</option>
                                      {weeklyData.map((w) => (
                                        <option key={w.weekNumber} value={w.weekNumber}>
                                          Semana {w.weekNumber} ({w.label}){w.status === 'current' ? ' • Atual' : ''}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  {/* Destino: Cartão ou VR (apenas quando usuário usa ou selecionou VR) */}
                                  {showSourceSelector && (
                                    <div>
                                      <label className="block text-[10.5px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                                        Destino
                                      </label>
                                      <div className="grid grid-cols-2 gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setReceiveSource('credit')}
                                          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border-2 transition-all ${
                                            receiveSource === 'credit'
                                              ? 'bg-emerald-50/70 dark:bg-emerald-900/25 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                                              : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-400'
                                          }`}
                                        >
                                          <CreditCard size={13} /> Cartão
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setReceiveSource('meal')}
                                          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border-2 transition-all ${
                                            receiveSource === 'meal'
                                              ? 'bg-orange-50/70 dark:bg-orange-900/25 border-orange-500 text-orange-600 dark:text-orange-300'
                                              : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-400'
                                          }`}
                                        >
                                          <Utensils size={13} /> VR
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  <div className="flex items-center justify-end gap-2 pt-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRowMode('details');
                                        resetReceiveState();
                                      }}
                                      className="px-3 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-gray-800 rounded-xl transition-colors"
                                    >
                                      Cancelar
                                    </button>
                                    <button
                                      type="submit"
                                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all"
                                    >
                                      <CheckCircle2 size={14} /> Confirmar recebimento
                                    </button>
                                  </div>
                                </form>
                              ) : isDeleting ? (
                                <div className="p-2.5 bg-red-50/90 dark:bg-red-900/20 border border-red-200/70 dark:border-red-900/40 rounded-xl space-y-2">
                                  <p className="text-xs font-medium text-red-800 dark:text-red-200 leading-snug">
                                    Excluir esta pendência da lista a receber?
                                  </p>
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setRowMode('details')}
                                      className="px-2.5 py-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-white/60 dark:hover:bg-gray-800 rounded-lg transition-colors"
                                    >
                                      Cancelar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleConfirmDelete(item)}
                                      className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg active:scale-95 transition-all"
                                    >
                                      Confirmar exclusão
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  {/* Grade compacta de metadados */}
                                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                                    <div>
                                      <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                        Data da dívida
                                      </span>
                                      <span className="font-semibold text-gray-700 dark:text-gray-200 inline-flex items-center gap-1 tabular-nums">
                                        <Calendar size={11} className="text-gray-400" />
                                        {item.dateMeta.formattedDate}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-[10.5px] text-gray-400 dark:text-gray-500 block">
                                        Situação
                                      </span>
                                      <span className="font-semibold text-gray-700 dark:text-gray-200">
                                        {item.dateMeta.statusText}
                                      </span>
                                    </div>
                                  </div>

                                  {/* Barra de ações limpa */}
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-200/60 dark:border-gray-800">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        resetReceiveState();
                                        setRowMode('receive');
                                      }}
                                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                                    >
                                      <CheckCircle2 size={14} />
                                      Receber
                                    </button>

                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => openEditForm(item)}
                                        className="px-3 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-semibold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all"
                                      >
                                        <Pencil size={13} />
                                        Editar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setRowMode('delete')}
                                        className="px-2.5 py-1.5 text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 text-xs font-semibold rounded-xl flex items-center gap-1 active:scale-95 transition-colors"
                                      >
                                        <Trash2 size={14} />
                                        Excluir
                                      </button>
                                    </div>
                                  </div>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          ) : (
            /* Tela Dedicada de Criação / Edição */
            <form onSubmit={handleFormSubmit} className="space-y-4 pb-2">
              {/* Card de Valor em Destaque */}
              <div className="rounded-2xl border px-4 py-4 flex flex-col items-center bg-amber-50/60 dark:bg-amber-900/15 border-amber-200/70 dark:border-amber-800/40">
                <div className="w-full flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Valor a receber
                  </span>
                </div>

                <div className="flex items-center justify-center text-3xl sm:text-4xl font-bold text-amber-600 dark:text-amber-400">
                  <span className="text-xl font-semibold mr-1.5 mt-1 text-amber-500/80 dark:text-amber-500 shrink-0">
                    R$
                  </span>
                  <CurrencyInput
                    value={amount}
                    onChange={(val) => setAmount(val)}
                    placeholder="0,00"
                    className="w-48 max-w-full bg-transparent border-0 p-0 text-center focus:ring-0 outline-none placeholder-gray-300 dark:placeholder-gray-600 tabular-nums"
                    required
                    autoFocus={!isEditing}
                  />
                </div>
              </div>

              {/* Descrição */}
              <div>
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                  Descrição
                </label>
                <ClearableTextInput
                  value={description}
                  onChange={setDescription}
                  className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 text-sm font-medium text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500"
                  placeholder="Ex: perilo como sempre"
                  required
                />
              </div>

              {/* Data da Dívida (com contenção para Safari/WebKit iOS) */}
              <div className="min-w-0">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Data da dívida{' '}
                    <span className="text-[10px] text-gray-400 dark:text-gray-500 normal-case font-normal">
                      (opcional)
                    </span>
                  </label>
                  {date && (
                    <button
                      type="button"
                      onClick={() => setDate('')}
                      className="text-[11px] font-semibold text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
                    >
                      Limpar data
                    </button>
                  )}
                </div>
                <div className="relative min-w-0 overflow-hidden rounded-xl">
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="block w-full min-w-0 max-w-full box-border appearance-none min-h-[46px] bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 focus:ring-2 focus:ring-amber-500 outline-none text-sm font-medium text-gray-900 dark:text-white dark:[color-scheme:dark]"
                  />
                </div>
              </div>

              {/* Prévia Compacta em Tempo Real */}
              {Number(amount) > 0 && (
                <div className="px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/70 border border-gray-200/70 dark:border-gray-700/60 text-xs flex items-center justify-between gap-2 text-gray-700 dark:text-gray-200">
                  <span className="flex items-center gap-1.5 font-semibold min-w-0">
                    <CheckCircle2 size={14} className="text-amber-500 shrink-0" />
                    <span className="truncate">
                      A receber: {formatCurrency(Number(amount))}
                    </span>
                  </span>
                  <span className="text-[11px] text-gray-500 dark:text-gray-400 shrink-0 tabular-nums">
                    {previewDateText}
                  </span>
                </div>
              )}

              {/* Botão Principal */}
              <button
                type="submit"
                disabled={!description.trim() || Number(amount) <= 0}
                className="w-full py-3.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm rounded-2xl shadow-lg shadow-amber-500/25 dark:shadow-none active:scale-[0.98] transition-all disabled:opacity-40 disabled:pointer-events-none"
              >
                {isEditing ? 'Salvar Alterações' : 'Registrar Valor a Receber'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
