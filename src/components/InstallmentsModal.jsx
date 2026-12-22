import { useState, useMemo } from 'react';
import { 
  X, Layers, CreditCard, Utensils, Trash2, Plus, 
  CheckCircle2, Info, Calendar, Clock, 
  CalendarCheck, ArrowRight, Flag, Calculator,
  TrendingDown, TrendingUp
} from 'lucide-react';
import { useFinance } from '../contexts/FinanceContext';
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

export default function InstallmentsModal({ isOpen, onClose }) {
  const { 
    installments, 
    totalCommittedInCycle, 
    totalFutureInstallmentDebt,
    totalMonthlyIncomeInCycle,
    totalFutureInstallmentReceivable,
    hasMeal,
    selectedCycleId,
    addInstallment,
    deleteInstallment,
    stopRecurringInstallment
  } = useFinance();
  const { handleBackdropClick } = useModalDismiss(isOpen, onClose);

  const [isAdding, setIsAdding] = useState(false);
  const [direction, setDirection] = useState('expense'); // 'expense' (saída) | 'income' (dinheiro extra)
  const [description, setDescription] = useState('');
  const [type, setType] = useState('installment'); // 'single' (1x) | 'installment' (parcelada) | 'recurring' (conta fixa)
  const [source, setSource] = useState('credit'); // 'credit' (cartão) | 'meal' (VR)
  const [showMealSelector, setShowMealSelector] = useState(false);
  const [amountMode, setAmountMode] = useState('total'); // 'total' (valor total) | 'installment' (valor da parcela)
  const [amount, setAmount] = useState('');
  const [preservedTotalAmount, setPreservedTotalAmount] = useState(null);
  const [installmentCountInput, setInstallmentCountInput] = useState('12');
  const [customStartCycle, setCustomStartCycle] = useState('');
  const [filterTab, setFilterTab] = useState('current'); // 'current' (neste mês) | 'all' (todos) | 'finished' (concluídos)
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  const effectiveStartCycle = customStartCycle || selectedCycleId;
  const parsedInstallmentCount = Math.min(72, Math.max(1, parseInt(installmentCountInput, 10) || 1));
  const isIncomeDirection = direction === 'income';
  const showSourceSelector = hasMeal || source === 'meal' || showMealSelector;

  const openAddForm = (initialDirection = 'expense') => {
    setDirection(initialDirection);
    setType(initialDirection === 'income' ? 'single' : 'installment');
    setSource('credit');
    setShowMealSelector(false);
    setAmountMode('total');
    setAmount('');
    setPreservedTotalAmount(null);
    setInstallmentCountInput('12');
    setCustomStartCycle('');
    setIsAdding(true);
  };

  const handleResetForm = () => {
    setIsAdding(false);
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
  };

  const handleToggleAmountMode = (newMode) => {
    if (newMode === amountMode) return;
    const num = Number(amount);
    const count = parsedInstallmentCount;
    if (num > 0) {
      if (newMode === 'installment') {
        setPreservedTotalAmount(amount);
        setAmount(fromCents(Math.round(toCents(num) / count)).toFixed(2));
      } else {
        if (preservedTotalAmount !== null) {
          setAmount(preservedTotalAmount);
          setPreservedTotalAmount(null);
        } else {
          setAmount(fromCents(toCents(num) * count).toFixed(2));
        }
      }
    }
    setAmountMode(newMode);
  };

  const handleCreate = (e) => {
    e.preventDefault();
    const rawVal = Number(amount);
    if (!description.trim() || rawVal <= 0) return;

    let finalTotalAmount, finalInstallmentAmount;
    if (type === 'recurring' || type === 'single' || parsedInstallmentCount === 1) {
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

    addInstallment({
      description: description.trim(),
      direction,
      totalAmount: finalTotalAmount,
      installmentAmount: finalInstallmentAmount,
      installmentCount: type === 'recurring' ? null : (type === 'single' ? 1 : parsedInstallmentCount),
      isRecurring: type === 'recurring',
      source,
      startCycleId: effectiveStartCycle
    });

    handleResetForm();
  };

  // Gera opções de ciclos para seleção do mês inicial (em torno do ciclo atual)
  const availableCycles = useMemo(() => {
    if (!selectedCycleId) return [];
    const [yearStr, monthStr] = selectedCycleId.split('-');
    const baseYear = parseInt(yearStr, 10);
    const baseMonth = parseInt(monthStr, 10);
    
    const cycles = [];
    for (let offset = -2; offset <= 12; offset++) {
      const totalMonths = (baseYear * 12 + (baseMonth - 1)) + offset;
      const y = Math.floor(totalMonths / 12);
      const m = (totalMonths % 12) + 1;
      const cycleId = `${y}-${String(m).padStart(2, '0')}`;
      cycles.push({
        id: cycleId,
        label: formatCycleId(cycleId) + (cycleId === selectedCycleId ? ' (Mês Atual do Painel)' : ''),
        isCurrent: cycleId === selectedCycleId
      });
    }
    return cycles;
  }, [selectedCycleId]);

  // Cálculos dinâmicos em tempo real para o formulário
  const previewData = useMemo(() => {
    const rawVal = Number(amount) || 0;
    const count = type === 'single' ? 1 : parsedInstallmentCount;
    const endCycleId = getEndCycleId(effectiveStartCycle, count);

    const calculatedTotal = (type === 'recurring' || type === 'single' || count === 1)
      ? roundCurrency(rawVal)
      : (amountMode === 'total' ? roundCurrency(rawVal) : fromCents(toCents(rawVal) * count));

    const schedule = (type === 'installment' && count > 1)
      ? getInstallmentScheduleCents(calculatedTotal, count)
      : [toCents(calculatedTotal)];
    const firstInstallment = fromCents(schedule[0] ?? 0);
    const lastInstallment = fromCents(schedule[schedule.length - 1] ?? 0);

    const calculatedInstallment = (type === 'recurring' || type === 'single' || count === 1)
      ? roundCurrency(rawVal)
      : (amountMode === 'total' ? firstInstallment : roundCurrency(rawVal));

    return {
      calculatedTotal,
      calculatedInstallment,
      firstInstallment,
      lastInstallment,
      hasRemainderSplit: firstInstallment !== lastInstallment,
      startCycleFormatted: formatCycleId(effectiveStartCycle),
      endCycleFormatted: formatCycleId(endCycleId),
      count
    };
  }, [amount, parsedInstallmentCount, amountMode, type, effectiveStartCycle]);

  // Contagens para as abas
  const activeInCycleCount = useMemo(() => {
    return installments.filter(item => item.cycleInfo.isActive).length;
  }, [installments]);

  const paidCount = useMemo(() => {
    return installments.filter(item => item.cycleInfo.isPaid).length;
  }, [installments]);

  // Filtragem e ordenação inteligente da lista
  const filteredInstallments = useMemo(() => {
    let list = [...installments];
    if (filterTab === 'current') {
      list = list.filter(item => item.cycleInfo.isActive);
    } else if (filterTab === 'finished') {
      list = list.filter(item => item.cycleInfo.isPaid);
    }

    return list.sort((a, b) => {
      // 1. Ativas no ciclo atual vêm primeiro
      if (a.cycleInfo.isActive && !b.cycleInfo.isActive) return -1;
      if (!a.cycleInfo.isActive && b.cycleInfo.isActive) return 1;
      // 2. Futuras antes de quitadas
      if (a.cycleInfo.status === 'future' && b.cycleInfo.status === 'paid') return -1;
      if (a.cycleInfo.status === 'paid' && b.cycleInfo.status === 'future') return 1;
      // 3. Ordem decrescente de início
      return (b.startCycleId || '').localeCompare(a.startCycleId || '');
    });
  }, [installments, filterTab]);

  if (!isOpen) return null;

  return (
    <div
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 dark:bg-black/60 backdrop-blur-sm transition-opacity px-0 sm:p-4"
    >
      <div className="bg-white dark:bg-gray-900 w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-2xl transform transition-transform animate-slide-up flex flex-col max-h-[90vh] overflow-hidden border border-transparent dark:border-gray-800">

        {/* Cabeçalho Fixo */}
        <div className="flex justify-between items-center p-6 sm:p-8 pb-5 shrink-0 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 rounded-2xl">
              <Layers size={22} />
            </div>
            <div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white leading-tight">
                Parcelamentos & Lançamentos do Mês
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Custos ou dinheiro extra aplicados ao mês inteiro e diluídos em todas as semanas.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 bg-gray-100 dark:bg-gray-800 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 active:scale-95 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Corpo com Rolagem */}
        <div className="overflow-y-auto p-6 sm:p-8 pt-6 flex-1 space-y-6">

          {/* Cards de Resumo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="bg-purple-50/70 dark:bg-purple-900/20 border border-purple-100 dark:border-purple-800/40 rounded-2xl p-4 flex flex-col justify-between">
              <span className="text-xs font-semibold text-purple-700 dark:text-purple-300 uppercase tracking-wider mb-1">
                Comprometido em {formatCycleId(selectedCycleId)}
              </span>
              <span className="text-2xl font-bold text-purple-900 dark:text-purple-100">
                {formatCurrency(totalCommittedInCycle)}
              </span>
              <span className="text-[11px] text-purple-600/80 dark:text-purple-400/80 mt-1 flex items-center gap-1">
                <Info size={12} />{' '}
                {toCents(totalFutureInstallmentDebt) > 0
                  ? `Dívida nos próx. meses: ${formatCurrency(totalFutureInstallmentDebt)}`
                  : 'Deduzido e distribuído nas semanas do mês'}
              </span>
            </div>

            <div className="bg-emerald-50/70 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-800/40 rounded-2xl p-4 flex flex-col justify-between">
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider mb-1">
                Dinheiro Extra em {formatCycleId(selectedCycleId)}
              </span>
              <span className="text-2xl font-bold text-emerald-700 dark:text-emerald-200">
                +{formatCurrency(totalMonthlyIncomeInCycle)}
              </span>
              <span className="text-[11px] text-emerald-600/90 dark:text-emerald-400/90 mt-1 flex items-center gap-1">
                <TrendingUp size={12} />{' '}
                {toCents(totalFutureInstallmentReceivable) > 0
                  ? `A receber nos próx. meses: ${formatCurrency(totalFutureInstallmentReceivable)}`
                  : 'Somado ao mês e diluído em todas as semanas'}
              </span>
            </div>
          </div>

          {/* Formulário de Cadastro */}
          {isAdding ? (
            <div className={`${
              isIncomeDirection
                ? 'bg-emerald-50/40 dark:bg-emerald-900/10 border-emerald-200 dark:border-emerald-800/50'
                : 'bg-purple-50/40 dark:bg-purple-900/10 border-purple-200 dark:border-purple-800/50'
            } border-2 rounded-3xl p-5 sm:p-6 space-y-5 animate-slide-up`}>
              <div className="flex justify-between items-center">
                <h4 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
                  isIncomeDirection
                    ? 'text-emerald-900 dark:text-emerald-200'
                    : 'text-purple-900 dark:text-purple-200'
                }`}>
                  {isIncomeDirection ? <TrendingUp size={16} /> : <Plus size={16} />}
                  {isIncomeDirection ? 'Novo Dinheiro Extra no Mês' : 'Nova Compra ou Despesa Mensal'}
                </h4>
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="text-xs font-semibold text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                >
                  Cancelar
                </button>
              </div>

              <form onSubmit={handleCreate} className="space-y-4">
                {/* Direção: Despesa / Compra ou Dinheiro Extra no Mês */}
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
                  <button
                    type="button"
                    onClick={() => setDirection('expense')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                      !isIncomeDirection
                        ? 'bg-purple-600 text-white shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                    }`}
                  >
                    <TrendingDown size={14} />
                    Despesa / Compra
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isIncomeDirection) {
                        setDirection('income');
                        setType('single');
                      }
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                      isIncomeDirection
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                    }`}
                  >
                    <TrendingUp size={14} />
                    Dinheiro Extra no Mês
                  </button>
                </div>

                {/* Modalidade: 1x, Parcelado(a) ou Fixo(a) Mensal */}
                <div className={`grid grid-cols-3 gap-1.5 p-1 bg-white dark:bg-gray-800 rounded-xl border ${
                  isIncomeDirection
                    ? 'border-emerald-100 dark:border-emerald-800/50'
                    : 'border-purple-100 dark:border-purple-800/50'
                }`}>
                  <button
                    type="button"
                    onClick={() => setType('single')}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition-all ${
                      type === 'single'
                        ? (isIncomeDirection ? 'bg-emerald-600 text-white shadow-sm' : 'bg-purple-600 text-white shadow-sm')
                        : 'text-gray-500 dark:text-gray-400'
                    }`}
                  >
                    {isIncomeDirection ? 'Extra no Mês (1x)' : 'Compra em 1x'}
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
                        ? (isIncomeDirection ? 'bg-emerald-600 text-white shadow-sm' : 'bg-purple-600 text-white shadow-sm')
                        : 'text-gray-500 dark:text-gray-400'
                    }`}
                  >
                    {isIncomeDirection ? 'Parcelado' : 'Parcelada'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('recurring')}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition-all ${
                      type === 'recurring'
                        ? (isIncomeDirection ? 'bg-emerald-600 text-white shadow-sm' : 'bg-purple-600 text-white shadow-sm')
                        : 'text-gray-500 dark:text-gray-400'
                    }`}
                  >
                    {isIncomeDirection ? 'Renda Fixa' : 'Conta Fixa'}
                  </button>
                </div>

                {/* Descrição */}
                <div>
                  <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                    {isIncomeDirection ? 'Origem / Descrição do Valor Extra' : 'Descrição do Produto / Conta'}
                  </label>
                  <ClearableTextInput
                    value={description}
                    onChange={setDescription}
                    placeholder={
                      isIncomeDirection
                        ? (
                          type === 'single'
                            ? 'Ex: 13º salário, Bônus, PLR, Freelance...'
                            : type === 'installment'
                              ? 'Ex: Venda parcelada, Reembolso em vezes...'
                              : 'Ex: Bolsa, Auxílio mensal, Aluguel recebido...'
                        )
                        : (
                          type === 'single'
                            ? 'Ex: IPVA à vista, Seguro, Consulta, Compra 1x...'
                            : type === 'installment'
                              ? 'Ex: Notebook Dell, Celular, Sofá...'
                              : 'Ex: Aluguel, Netflix, Internet...'
                        )
                    }
                    className={`w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 text-sm font-medium text-gray-900 dark:text-white outline-none focus:ring-2 ${
                      isIncomeDirection ? 'focus:ring-emerald-500' : 'focus:ring-purple-500'
                    }`}
                    required
                  />
                </div>

                {/* Modo de Entrada de Valor (Total vs Parcela) */}
                {type === 'installment' && parsedInstallmentCount > 1 && (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Como deseja informar o valor?
                    </label>
                    <div className="grid grid-cols-2 gap-2 p-1 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
                      <button
                        type="button"
                        onClick={() => handleToggleAmountMode('total')}
                        className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                          amountMode === 'total'
                            ? (isIncomeDirection ? 'bg-emerald-600 text-white shadow-sm' : 'bg-purple-600 text-white shadow-sm')
                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                        }`}
                      >
                        <Calculator size={13} />
                        {isIncomeDirection ? 'Valor Total a Receber' : 'Valor Total da Compra'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleAmountMode('installment')}
                        className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                          amountMode === 'installment'
                            ? (isIncomeDirection ? 'bg-emerald-600 text-white shadow-sm' : 'bg-purple-600 text-white shadow-sm')
                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                        }`}
                      >
                        <Layers size={13} />
                        Valor de Cada Parcela
                      </button>
                    </div>
                  </div>
                )}

                {/* Input de Valor Principal */}
                <div>
                  <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                    {isIncomeDirection
                      ? (
                        type === 'recurring'
                          ? 'Valor Mensal da Entrada Fixa'
                          : type === 'single' || parsedInstallmentCount === 1
                            ? 'Valor Extra no Mês (1x)'
                            : (amountMode === 'total' ? 'Valor Total a Receber' : 'Valor de Cada Parcela')
                      )
                      : (
                        type === 'recurring'
                          ? 'Valor Mensal da Conta'
                          : type === 'single' || parsedInstallmentCount === 1
                            ? 'Valor da Compra (1x)'
                            : (amountMode === 'total' ? 'Valor Total da Compra' : 'Valor de Cada Parcela')
                      )}
                  </label>
                  <div className="relative">
                    <span className={`absolute left-3.5 top-3 font-semibold text-sm ${
                      isIncomeDirection ? 'text-emerald-500' : 'text-gray-400'
                    }`}>
                      {isIncomeDirection ? '+R$' : 'R$'}
                    </span>
                    <CurrencyInput
                      value={amount}
                      onChange={(val) => {
                        setAmount(val);
                        setPreservedTotalAmount(null);
                      }}
                      placeholder="0,00"
                      className={`w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 ${
                        isIncomeDirection ? 'pl-12 text-emerald-700 dark:text-emerald-300 focus:ring-emerald-500' : 'pl-10 text-gray-900 dark:text-white focus:ring-purple-500'
                      } text-base font-bold outline-none focus:ring-2`}
                      required
                    />
                  </div>
                </div>

                {/* Opções de Parcelamento (Se for lançamento parcelado) */}
                {type === 'installment' && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">
                        Quantidade de Parcelas:
                      </span>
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
                              setInstallmentCountInput('1');
                            }
                          }}
                          className={`w-16 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-1.5 text-center font-bold text-sm outline-none focus:ring-2 ${
                            isIncomeDirection
                              ? 'text-emerald-900 dark:text-emerald-200 focus:ring-emerald-500'
                              : 'text-purple-900 dark:text-purple-200 focus:ring-purple-500'
                          }`}
                        />
                        <span className="text-xs font-bold text-gray-500">x</span>
                      </div>
                    </div>

                    {/* Presets rápidos */}
                    <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                      {[1, 2, 3, 4, 6, 10, 12, 18, 24].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => {
                            setInstallmentCountInput(String(num));
                            if (amountMode === 'installment') setPreservedTotalAmount(null);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                            parsedInstallmentCount === num && installmentCountInput !== ''
                              ? (isIncomeDirection ? 'bg-emerald-600 text-white shadow-sm' : 'bg-purple-600 text-white shadow-sm')
                              : (isIncomeDirection
                                ? 'bg-white dark:bg-gray-800 text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-800/60 hover:bg-emerald-50 dark:hover:bg-emerald-900/30'
                                : 'bg-white dark:bg-gray-800 text-purple-700 dark:text-purple-300 border border-purple-100 dark:border-purple-800/60 hover:bg-purple-50 dark:hover:bg-purple-900/30')
                          }`}
                        >
                          {num}x
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Mês Inicial do Lançamento */}
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      {type === 'single' || (type === 'installment' && parsedInstallmentCount === 1)
                        ? (isIncomeDirection ? 'Mês do Recebimento' : 'Mês da Cobrança')
                        : (isIncomeDirection ? 'Mês da 1ª Entrada (Início)' : 'Mês da 1ª Parcela (Início)')}
                    </label>
                    <span className={`text-[11px] font-semibold ${
                      isIncomeDirection ? 'text-emerald-600 dark:text-emerald-400' : 'text-purple-600 dark:text-purple-400'
                    }`}>
                      {type === 'single' || (type === 'installment' && parsedInstallmentCount === 1)
                        ? 'Diluído nas semanas do mês escolhido'
                        : 'Começa no mês registrado'}
                    </span>
                  </div>
                  <div className="relative">
                    <select
                      value={effectiveStartCycle}
                      onChange={(e) => setCustomStartCycle(e.target.value)}
                      className={`w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 text-sm font-semibold text-gray-900 dark:text-white outline-none focus:ring-2 appearance-none cursor-pointer ${
                        isIncomeDirection ? 'focus:ring-emerald-500' : 'focus:ring-purple-500'
                      }`}
                    >
                      {availableCycles.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute right-3.5 top-3.5 text-gray-400">
                      <Calendar size={16} />
                    </div>
                  </div>
                </div>

                {/* Banner de Cálculo Dinâmico e Previsão de Término */}
                {Number(amount) > 0 && (
                  <div className={`p-3.5 rounded-2xl border space-y-2 ${
                    isIncomeDirection
                      ? 'bg-emerald-100/70 dark:bg-emerald-900/30 border-emerald-200/70 dark:border-emerald-800/60'
                      : 'bg-purple-100/70 dark:bg-purple-900/30 border-purple-200/70 dark:border-purple-800/60'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-bold flex items-center gap-1.5 ${
                        isIncomeDirection
                          ? 'text-emerald-950 dark:text-emerald-100'
                          : 'text-purple-950 dark:text-purple-100'
                      }`}>
                        <CheckCircle2 size={14} className={isIncomeDirection ? 'text-emerald-600 dark:text-emerald-400' : 'text-purple-600 dark:text-purple-400'} />
                        {type === 'single' || (type === 'installment' && previewData.count === 1) ? (
                          isIncomeDirection
                            ? `Entrada única de +${formatCurrency(previewData.calculatedTotal)} em ${previewData.startCycleFormatted} (diluída nas semanas)`
                            : `Cobrança única de ${formatCurrency(previewData.calculatedTotal)} em ${previewData.startCycleFormatted} (diluída nas semanas)`
                        ) : type === 'installment' ? (
                          amountMode === 'total'
                            ? (
                              previewData.hasRemainderSplit
                                ? `${previewData.count}x de ${isIncomeDirection ? '+' : ''}${formatCurrency(previewData.firstInstallment)} /mês (ajuste final de ${isIncomeDirection ? '+' : ''}${formatCurrency(previewData.lastInstallment)} • Total ${formatCurrency(previewData.calculatedTotal)})`
                                : `Cálculo: ${previewData.count}x de ${isIncomeDirection ? '+' : ''}${formatCurrency(previewData.calculatedInstallment)} /mês`
                            )
                            : `Total Calculado: ${isIncomeDirection ? '+' : ''}${formatCurrency(previewData.calculatedTotal)}`
                        ) : (
                          isIncomeDirection
                            ? `Entrada fixa mensal: +${formatCurrency(previewData.calculatedInstallment)}`
                            : `Custo mensal fixo: ${formatCurrency(previewData.calculatedInstallment)}`
                        )}
                      </span>
                    </div>

                    {type === 'installment' && previewData.count > 1 && (
                      <div className={`pt-2 border-t flex flex-wrap items-center justify-between text-xs gap-1 ${
                        isIncomeDirection
                          ? 'border-emerald-200/50 dark:border-emerald-800/40 text-emerald-800 dark:text-emerald-300'
                          : 'border-purple-200/50 dark:border-purple-800/40 text-purple-800 dark:text-purple-300'
                      }`}>
                        <span className="flex items-center gap-1">
                          <Calendar size={13} className={isIncomeDirection ? 'text-emerald-500' : 'text-purple-500'} />
                          Início: <strong>{previewData.startCycleFormatted}</strong>
                        </span>
                        <ArrowRight size={13} className={isIncomeDirection ? 'text-emerald-400' : 'text-purple-400'} />
                        <span className={`flex items-center gap-1 font-bold ${
                          isIncomeDirection ? 'text-emerald-950 dark:text-emerald-100' : 'text-purple-950 dark:text-purple-100'
                        }`}>
                          <Flag size={13} className={isIncomeDirection ? 'text-emerald-600 dark:text-emerald-400' : 'text-purple-600 dark:text-purple-400'} />
                          Término em: <strong>{previewData.endCycleFormatted}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Origem / Destino (oculta quando o usuário não utiliza VR) */}
                {showSourceSelector ? (
                  <div>
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                      {isIncomeDirection ? 'Onde entra esse dinheiro?' : 'Onde é cobrado?'}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSource('credit')}
                        className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold border-2 transition-all ${
                          source === 'credit'
                            ? (isIncomeDirection
                              ? 'bg-white dark:bg-gray-700 border-emerald-500 text-emerald-700 dark:text-emerald-300 shadow-sm'
                              : 'bg-white dark:bg-gray-700 border-purple-500 text-purple-700 dark:text-purple-300 shadow-sm')
                            : 'bg-white dark:bg-gray-800 border-gray-100 dark:border-gray-700 text-gray-400'
                        }`}
                      >
                        <CreditCard size={14} /> Cartão
                      </button>
                      <button
                        type="button"
                        onClick={() => setSource('meal')}
                        className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold border-2 transition-all ${
                          source === 'meal'
                            ? 'bg-white dark:bg-gray-700 border-orange-500 text-orange-600 dark:text-orange-300 shadow-sm'
                            : 'bg-white dark:bg-gray-800 border-gray-100 dark:border-gray-700 text-gray-400'
                        }`}
                      >
                        <Utensils size={14} /> VR
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-end">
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

                <button
                  type="submit"
                  className={`w-full py-3.5 text-white font-bold text-sm rounded-xl shadow-lg active:scale-[0.98] transition-all ${
                    isIncomeDirection
                      ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/30'
                      : 'bg-purple-600 hover:bg-purple-700 shadow-purple-600/30'
                  }`}
                >
                  {isIncomeDirection ? 'Confirmar Dinheiro Extra no Mês' : 'Confirmar e Cadastrar'}
                </button>
              </form>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                onClick={() => openAddForm('expense')}
                className="w-full py-3.5 px-4 bg-purple-50 dark:bg-purple-900/20 hover:bg-purple-100 dark:hover:bg-purple-900/30 border border-purple-200 dark:border-purple-800/40 text-purple-700 dark:text-purple-300 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition-all"
              >
                <Plus size={18} /> Nova Compra ou Conta Fixa
              </button>
              <button
                onClick={() => openAddForm('income')}
                className="w-full py-3.5 px-4 bg-emerald-50 dark:bg-emerald-900/20 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition-all"
              >
                <TrendingUp size={18} /> Dinheiro Extra no Mês
              </button>
            </div>
          )}

          {/* Seção da Lista de Lançamentos Mensais */}
          <div className="space-y-3.5 pt-2">
            
            {/* Cabeçalho da Lista com Abas de Filtro */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 dark:border-gray-800 pb-3">
              <div>
                <h4 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider ml-1">
                  Compras, Contas & Extras Cadastrados
                </h4>
              </div>

              {installments.length > 0 && (
                <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setFilterTab('current')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                      filterTab === 'current'
                        ? 'bg-white dark:bg-gray-700 text-purple-700 dark:text-purple-300 shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                    }`}
                  >
                    Neste Mês ({activeInCycleCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterTab('all')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                      filterTab === 'all'
                        ? 'bg-white dark:bg-gray-700 text-purple-700 dark:text-purple-300 shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                    }`}
                  >
                    Todos ({installments.length})
                  </button>
                  {paidCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setFilterTab('finished')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                        filterTab === 'finished'
                          ? 'bg-white dark:bg-gray-700 text-emerald-600 dark:text-emerald-400 shadow-sm'
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                      }`}
                    >
                      Concluídos ({paidCount})
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Lista de Lançamentos */}
            {filteredInstallments.length === 0 ? (
              <div className="py-10 px-4 text-center border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-3xl">
                <div className="w-12 h-12 bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 rounded-full flex items-center justify-center mx-auto mb-3">
                  <Layers size={22} />
                </div>
                <h5 className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                  {filterTab === 'current'
                    ? 'Nenhum lançamento mensal ativo neste ciclo'
                    : 'Nenhum lançamento mensal cadastrado'}
                </h5>
                <p className="text-xs text-gray-400 dark:text-gray-500 max-w-sm mx-auto mt-1 leading-relaxed">
                  {filterTab === 'current'
                    ? 'Não há cobranças ou entradas mensais incidentes neste ciclo. Alterne para a aba "Todos" para ver registros de outros períodos.'
                    : 'Cadastre compras parceladas, contas fixas ou dinheiro extra no mês inteiro para que o valor seja diluído nas semanas do ciclo.'}
                </p>
              </div>
            ) : (
              filteredInstallments.map((item) => {
                const isMeal = item.source === 'meal';
                const SourceIcon = isMeal ? Utensils : CreditCard;
                const sourceName = isMeal ? 'VR' : 'Cartão';
                const isIncomeItem = item.direction === 'income';

                const { cycleInfo } = item;
                const isPaid = cycleInfo.isPaid;
                const isActive = cycleInfo.isActive;
                const isFuture = cycleInfo.status === 'future';
                const isSingle = !item.isRecurring && item.installmentCount === 1;
                const canStopRecurring =
                  item.isRecurring &&
                  cycleInfo.isActive &&
                  getCycleDifference(item.startCycleId, selectedCycleId) > 0;

                const percentPaid = item.installmentCount
                  ? (isPaid
                    ? 100
                    : isActive
                      ? Math.min(100, Math.round((cycleInfo.current / item.installmentCount) * 100))
                      : 0)
                  : 0;

                return (
                  <div
                    key={item.id}
                    className={`bg-white dark:bg-gray-800/80 border ${
                      isPaid 
                        ? 'opacity-65 border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40' 
                        : isIncomeItem
                          ? 'border-emerald-200/80 dark:border-emerald-800/60 shadow-sm'
                          : 'border-gray-100 dark:border-gray-700/80 shadow-sm'
                    } rounded-2xl p-4 sm:p-5 space-y-3.5 transition-all`}
                  >
                    {/* Cabeçalho do Card */}
                    <div className="flex justify-between items-start gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h5 className="text-base font-bold text-gray-900 dark:text-white leading-tight">
                            {item.description}
                          </h5>
                          {isIncomeItem && (
                            <span className="text-[10px] font-bold flex items-center gap-1 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-md">
                              <TrendingUp size={10} /> Extra Mensal
                            </span>
                          )}
                          <span className="text-[10px] font-semibold flex items-center gap-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded-md">
                            <SourceIcon size={10} /> {sourceName}
                          </span>

                          {/* Indicadores de Status */}
                          {isPaid && (
                            <span className="text-[10px] bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                              <CheckCircle2 size={11} /> {item.isRecurring ? 'Encerrada' : (isIncomeItem ? 'Concluído' : 'Quitado')}
                            </span>
                          )}
                          {isFuture && (
                            <span className="text-[10px] bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                              <Clock size={11} /> Inicia no Futuro
                            </span>
                          )}
                          {isActive && isSingle && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 ${
                              isIncomeItem
                                ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                                : 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300'
                            }`}>
                              <Flag size={11} /> {isIncomeItem ? 'Extra Único (1x)' : 'Parcela Única (1x)'}
                            </span>
                          )}
                          {isActive && !isSingle && cycleInfo.isLastInstallment && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 ${
                              isIncomeItem
                                ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                                : 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300'
                            }`}>
                              <Flag size={11} /> {item.isRecurring ? 'Último Mês Ativo' : 'Última Parcela!'}
                            </span>
                          )}
                        </div>

                        {/* Mês de Início Organizado */}
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 flex items-center gap-1">
                          <Calendar size={12} className="text-gray-400" />
                          {item.isRecurring
                            ? (isIncomeItem
                              ? (cycleInfo.isEndedRecurring
                                ? `Renda fixa (${cycleInfo.startCycleFormatted} até ${cycleInfo.endCycleFormatted})`
                                : 'Renda extra fixa mensal')
                              : (cycleInfo.isEndedRecurring
                                ? `Conta fixa (${cycleInfo.startCycleFormatted} até ${cycleInfo.endCycleFormatted})`
                                : 'Conta fixa mensal contínua'))
                            : isSingle
                              ? (isIncomeItem
                                ? `Extra em 1x em ${cycleInfo.startCycleFormatted || item.startCycleId}`
                                : `Compra em 1x em ${cycleInfo.startCycleFormatted || item.startCycleId}`)
                              : `Início em ${cycleInfo.startCycleFormatted || item.startCycleId} (${item.installmentCount} parcelas)`}
                        </p>
                      </div>

                      {/* Valor do Mês */}
                      <div className="text-right shrink-0">
                        <span className={`text-sm font-bold block ${
                          isIncomeItem
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-gray-900 dark:text-white'
                        }`}>
                          {isIncomeItem ? '+' : ''}{formatCurrency(isActive ? cycleInfo.amount : item.installmentAmount)}
                          <span className="text-xs font-normal text-gray-400 dark:text-gray-500">{isSingle ? ' (1x)' : ' /mês'}</span>
                        </span>
                        {!item.isRecurring && (
                          <span className={`text-[11px] font-semibold ${
                            isIncomeItem
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-purple-600 dark:text-purple-400'
                          }`}>
                            {isSingle
                              ? (isActive
                                ? (isIncomeItem ? 'Recebido neste mês' : 'Cobrada neste mês')
                                : isPaid
                                  ? (isIncomeItem ? 'Concluído (1x)' : 'Quitada (1x)')
                                  : `Agendada para ${cycleInfo.startCycleFormatted}`)
                              : (isActive 
                                ? `Parcela ${cycleInfo.current} de ${item.installmentCount}`
                                : isPaid 
                                  ? (isIncomeItem
                                    ? `${item.installmentCount} de ${item.installmentCount} recebidas`
                                    : `${item.installmentCount} de ${item.installmentCount} pagas`)
                                  : `Começa em ${cycleInfo.startCycleFormatted}`)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Barra de Progresso (se parcelado em 2x+) */}
                    {!item.isRecurring && !isSingle && (
                      <div>
                        <div className="flex justify-between text-[11px] text-gray-400 dark:text-gray-500 font-medium mb-1.5">
                          <span>{isIncomeItem ? 'Progresso do recebimento' : 'Progresso da quitação'}</span>
                          <span>
                            {isPaid
                              ? (isIncomeItem ? '100% recebido' : '100% quitado')
                              : isFuture
                                ? '0% lançado'
                                : `${percentPaid}% lançado (${cycleInfo.current}/${item.installmentCount})`}
                          </span>
                        </div>
                        <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isPaid || isIncomeItem ? 'bg-emerald-500' : 'bg-purple-600 dark:bg-purple-500'
                            }`}
                            style={{ width: `${isPaid ? 100 : percentPaid}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* DESTAQUE DE TÉRMINO DO LANÇAMENTO */}
                    <div className={`border rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
                      isIncomeItem
                        ? 'bg-emerald-50/60 dark:bg-emerald-900/20 border-emerald-100/80 dark:border-emerald-800/40'
                        : 'bg-purple-50/60 dark:bg-purple-900/20 border-purple-100/80 dark:border-purple-800/40'
                    }`}>
                      <div className={`flex items-center gap-2 ${
                        isIncomeItem ? 'text-emerald-900 dark:text-emerald-200' : 'text-purple-900 dark:text-purple-200'
                      }`}>
                        <CalendarCheck size={16} className={`shrink-0 ${
                          isIncomeItem ? 'text-emerald-600 dark:text-emerald-400' : 'text-purple-600 dark:text-purple-400'
                        }`} />
                        <div>
                          <span className={`font-semibold block text-[10px] uppercase tracking-wider ${
                            isIncomeItem ? 'text-emerald-600 dark:text-emerald-400' : 'text-purple-600 dark:text-purple-400'
                          }`}>
                            {isSingle ? (isIncomeItem ? 'Mês do Recebimento' : 'Mês da Cobrança') : 'Previsão de Término'}
                          </span>
                          <span className="font-bold text-sm">
                            {item.isRecurring
                              ? (cycleInfo.isEndedRecurring
                                ? cycleInfo.endCycleFormatted
                                : (isIncomeItem ? 'Sem data de término (Entrada Contínua)' : 'Sem data de término (Conta Contínua)'))
                              : cycleInfo.endCycleFormatted}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        {!item.isRecurring ? (
                          <span className={`text-[11px] font-medium ${
                            isIncomeItem ? 'text-emerald-700 dark:text-emerald-300' : 'text-purple-700 dark:text-purple-300'
                          }`}>
                            {isSingle
                              ? (isPaid
                                ? (isIncomeItem ? 'Recebimento concluído' : '🎉 Compra quitada')
                                : isFuture
                                  ? `Inicia em ${cycleInfo.startCycleFormatted}`
                                  : (isIncomeItem ? 'Entrada única neste ciclo' : 'Cobrança única neste ciclo'))
                              : (isPaid 
                                ? (isIncomeItem ? 'Recebimento concluído' : '🎉 Contrato quitado')
                                : cycleInfo.isLastInstallment
                                  ? (isIncomeItem ? 'Último mês de entrada!' : 'Último mês de cobrança!')
                                  : isFuture
                                    ? `Inicia em ${cycleInfo.startCycleFormatted}`
                                    : (isIncomeItem
                                      ? `Restam ${cycleInfo.remainingAfterThisCycle} parcelas a receber após este mês`
                                      : `Restam ${cycleInfo.remainingAfterThisCycle} parcelas após este mês`))}
                          </span>
                        ) : (
                          <span className={`text-[11px] ${
                            isIncomeItem ? 'text-emerald-600 dark:text-emerald-400' : 'text-purple-600 dark:text-purple-400'
                          }`}>
                            {cycleInfo.isEndedRecurring
                              ? (isPaid
                                ? (isIncomeItem ? 'Renda fixa encerrada' : 'Assinatura encerrada')
                                : cycleInfo.isLastInstallment
                                  ? 'Último mês ativo antes do encerramento'
                                  : `Encerra após ${cycleInfo.endCycleFormatted}`)
                              : 'Recorrente todo mês'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Rodapé com detalhes de valores e Ação */}
                    <div className="flex flex-wrap items-center justify-between pt-2 border-t border-gray-50 dark:border-gray-700/50 gap-2">
                      <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
                        {!item.isRecurring ? (
                          <>
                            <span>
                              {isIncomeItem ? 'Total a receber: ' : 'Total da compra: '}
                              <strong>{formatCurrency(item.totalAmount)}</strong>
                            </span>
                            <span>•</span>
                            <span>
                              Neste mês:{' '}
                              <strong className={isIncomeItem ? 'text-emerald-600 dark:text-emerald-400' : 'text-purple-700 dark:text-purple-300'}>
                                {isActive ? `${isIncomeItem ? '+' : ''}${formatCurrency(cycleInfo.amount)}` : 'R$ 0,00'}
                              </strong>
                            </span>
                          </>
                        ) : (
                          <span>
                            {isPaid
                              ? 'Encerrada neste ciclo (histórico preservado)'
                              : (isIncomeItem ? 'Renda extra fixa mensal' : 'Custo fixo lançado todo mês')}
                          </span>
                        )}
                      </div>

                      <button
                        onClick={() => setDeleteConfirmId(item.id)}
                        className="p-1.5 text-gray-400 hover:text-red-500 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 active:scale-95 transition-colors"
                        title="Excluir ou encerrar este lançamento"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    {/* Confirmação de exclusão / encerramento */}
                    {deleteConfirmId === item.id && (
                      <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-2">
                        <span className="text-xs font-semibold text-red-800 dark:text-red-300">
                          {canStopRecurring
                            ? `Deseja encerrar ${isIncomeItem ? 'esta renda fixa' : 'esta conta fixa'} a partir de ${formatCycleId(selectedCycleId)} (preservando os meses passados) ou excluir de todo o histórico?`
                            : 'Excluir este lançamento de todos os ciclos?'}
                        </span>
                        <div className="flex flex-wrap gap-2 shrink-0">
                          {canStopRecurring && (
                            <button
                              onClick={() => {
                                stopRecurringInstallment(item.id, selectedCycleId);
                                setDeleteConfirmId(null);
                              }}
                              className={`py-1 px-2.5 text-white text-xs font-bold rounded-lg transition ${
                                isIncomeItem
                                  ? 'bg-emerald-600 hover:bg-emerald-700'
                                  : 'bg-purple-600 hover:bg-purple-700'
                              }`}
                            >
                              Encerrar neste mês
                            </button>
                          )}
                          <button
                            onClick={() => {
                              deleteInstallment(item.id);
                              setDeleteConfirmId(null);
                            }}
                            className="py-1 px-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg transition"
                          >
                            {canStopRecurring ? 'Excluir tudo' : 'Excluir'}
                          </button>
                          <button
                            onClick={() => setDeleteConfirmId(null)}
                            className="py-1 px-2.5 text-gray-500 hover:text-gray-700 text-xs font-bold rounded-lg"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
