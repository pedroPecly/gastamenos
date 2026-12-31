import { useState, useRef, useEffect } from 'react';
import { X, TrendingDown, TrendingUp, CreditCard, Utensils, Minus, Plus } from 'lucide-react';
import { useFinance } from '../contexts/FinanceContext';
import { useModalDismiss } from '../hooks/useModalDismiss';
import CurrencyInput from './CurrencyInput';
import ClearableTextInput from './ClearableTextInput';
import { getTransactionDateForWeek, toMidnightTime } from '../utils/dateEngine';
import {
  formatCurrency,
  toCents,
  fromCents,
  roundCurrency,
  MAX_ITEM_QUANTITY,
  normalizeItemQuantity,
  resolveExpenseUnitAmount
} from '../utils/money';

// Evita abrir o teclado virtual automaticamente no celular ao montar o modal
const shouldAutoFocusInput = () => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
};

const scrollFieldIntoView = (element) => {
  if (!element || typeof element.scrollIntoView !== 'function') return;
  requestAnimationFrame(() => {
    element.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
};

const resolveInitialWeek = (weeklyData, editingTx, initialWeek) => {
  if (!weeklyData || weeklyData.length === 0) return null;
  if (editingTx) {
    const txTime = toMidnightTime(editingTx.date);
    const matchedByDate = weeklyData.find(w => {
      const st = toMidnightTime(w.startDateStr);
      const en = toMidnightTime(w.endDateStr);
      return txTime >= st && txTime <= en;
    });
    if (matchedByDate) return matchedByDate.weekNumber;
    if (editingTx.weekNumber && weeklyData.some(w => w.weekNumber === editingTx.weekNumber)) {
      return editingTx.weekNumber;
    }
  }
  if (initialWeek && weeklyData.some(w => w.weekNumber === initialWeek)) {
    return initialWeek;
  }
  const currentWeek = weeklyData.find(w => w.status === 'current');
  return currentWeek ? currentWeek.weekNumber : weeklyData[0].weekNumber;
};

export default function AddExpenseModal({
  isOpen,
  onClose,
  onSave,
  weeklyData,
  editingTransaction = null,
  initialWeek = null
}) {
  const { hasMeal, recentExpenseDescriptions, recentIncomeDescriptions } = useFinance();
  const { handleBackdropClick } = useModalDismiss(isOpen, onClose);
  const editingTx = editingTransaction?.transaction || null;
  const isEditing = Boolean(editingTx);

  const amountInputRef = useRef(null);
  const descriptionInputRef = useRef(null);

  const [transactionType, setTransactionType] = useState(() =>
    isEditing ? (editingTransaction.isIncome ? 'income' : 'expense') : 'expense'
  ); // 'expense' (despesa) | 'income' (receita)
  const [isCountable, setIsCountable] = useState(() => {
    if (!isEditing || editingTransaction.isIncome) return false;
    return Boolean(editingTx.isCountable) || normalizeItemQuantity(editingTx.quantity) > 1;
  });
  const [quantity, setQuantity] = useState(() =>
    isEditing && !editingTransaction.isIncome
      ? normalizeItemQuantity(editingTx.quantity)
      : 1
  );
  const [amount, setAmount] = useState(() => {
    if (!isEditing) return '';
    if (editingTransaction.isIncome) return Number(editingTx.amount).toFixed(2);
    return resolveExpenseUnitAmount(editingTx).toFixed(2);
  });
  const [description, setDescription] = useState(() =>
    isEditing ? (editingTx.description || '') : ''
  );
  const [selectedWeek, setSelectedWeek] = useState(() =>
    resolveInitialWeek(weeklyData, editingTx, initialWeek)
  );
  const [source, setSource] = useState(() =>
    isEditing ? (editingTx.source === 'meal' ? 'meal' : 'credit') : 'credit'
  ); // 'credit' (cartão/ciclo) | 'meal' (VR)
  const [showMealSelector, setShowMealSelector] = useState(false);

  // Acompanha a área visível real acima do teclado virtual no iOS Safari / Android
  const [viewportBox, setViewportBox] = useState(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return null;
    return {
      height: Math.round(window.visualViewport.height),
      offsetTop: Math.round(window.visualViewport.offsetTop)
    };
  });

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const syncViewport = () => {
      setViewportBox({
        height: Math.round(vv.height),
        offsetTop: Math.round(vv.offsetTop)
      });
    };
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const isIncome = transactionType === 'income';
  const quickSuggestions = isIncome ? recentIncomeDescriptions : recentExpenseDescriptions;
  const showSourceSelector = hasMeal || source === 'meal' || showMealSelector;
  const effectiveWeek =
    selectedWeek && weeklyData.some(w => w.weekNumber === selectedWeek)
      ? selectedWeek
      : (weeklyData.find(w => w.status === 'current')?.weekNumber || weeklyData[0]?.weekNumber || null);

  const handleToggleCountable = () => {
    if (isCountable) {
      // Ao desativar, preserva o valor total já acumulado no campo principal para evitar perda silenciosa
      const unitCents = toCents(amount);
      if (quantity > 1 && unitCents > 0) {
        setAmount(fromCents(unitCents * quantity).toFixed(2));
      }
      setQuantity(1);
      setIsCountable(false);
    } else {
      setQuantity(1);
      setIsCountable(true);
    }
  };

  const handleSelectTransactionType = (nextType) => {
    if (nextType === transactionType) return;
    if (nextType === 'income') {
      if (isCountable && quantity > 1) {
        const unitCents = toCents(amount);
        if (unitCents > 0) {
          setAmount(fromCents(unitCents * quantity).toFixed(2));
        }
      }
      setQuantity(1);
      setIsCountable(false);
    }
    setTransactionType(nextType);
  };

  const unitAmountCents = toCents(amount);
  const safeQuantity = !isIncome && isCountable ? normalizeItemQuantity(quantity) : 1;
  const computedTotalCents = isIncome ? unitAmountCents : unitAmountCents * safeQuantity;
  const hasDescription = description.trim().length > 0;
  const hasValidAmount = unitAmountCents > 0;

  const focusAmountField = () => {
    const el = amountInputRef.current;
    if (!el) return;
    el.focus();
    scrollFieldIntoView(el);
  };

  const focusDescriptionField = () => {
    const el = descriptionInputRef.current;
    if (!el) return;
    el.focus();
    scrollFieldIntoView(el);
  };

  const commitTransaction = () => {
    if (!effectiveWeek) return;
    if (!hasValidAmount) {
      focusAmountField();
      return;
    }
    if (!hasDescription) {
      focusDescriptionField();
      return;
    }

    const targetWeekObj = weeklyData.find(w => w.weekNumber === effectiveWeek);
    const targetDate = targetWeekObj
      ? getTransactionDateForWeek(targetWeekObj)
      : new Date().toISOString();

    if (isIncome) {
      onSave({
        description: description.trim(),
        amount: roundCurrency(amount),
        weekNumber: effectiveWeek,
        type: transactionType,
        source,
        targetDate
      });
    } else {
      onSave({
        description: description.trim(),
        isCountable,
        unitAmount: fromCents(unitAmountCents),
        quantity: safeQuantity,
        amount: fromCents(computedTotalCents),
        weekNumber: effectiveWeek,
        type: transactionType,
        source,
        targetDate
      });
    }

    onClose();
  };

  const handleSave = (e) => {
    e.preventDefault();
    commitTransaction();
  };

  const handleAmountKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!hasValidAmount) return;
    if (!hasDescription) {
      focusDescriptionField();
      return;
    }
    commitTransaction();
  };

  const handleDescriptionKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!hasDescription) return;
    if (!hasValidAmount) {
      focusAmountField();
      return;
    }
    commitTransaction();
  };

  const handleSelectSuggestion = (suggestion) => {
    setDescription(suggestion);
    if (!hasValidAmount) {
      focusAmountField();
    }
  };

  const handleClose = () => {
    onClose();
  };

  const palette = isIncome
    ? {
        bg: 'bg-emerald-50 dark:bg-emerald-900/20',
        border: 'border-emerald-100 dark:border-emerald-900/50',
        amountColor: 'text-emerald-600 dark:text-emerald-400',
        prefixColor: 'text-emerald-400 dark:text-emerald-500',
        pillActive: 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-500 dark:border-emerald-500 text-emerald-700 dark:text-emerald-400 shadow-sm dark:shadow-none',
        pillActiveLabel: 'text-emerald-500 dark:text-emerald-400',
        btnBg: 'bg-emerald-500 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500 shadow-emerald-500/30 dark:shadow-none',
        inputFocus: 'focus:ring-emerald-400',
        labelColor: 'text-gray-500 dark:text-gray-400'
      }
    : {
        bg: 'bg-gray-50 dark:bg-gray-800',
        border: 'border-gray-100 dark:border-gray-700',
        amountColor: 'text-gray-900 dark:text-white',
        prefixColor: 'text-gray-400 dark:text-gray-500',
        pillActive: 'bg-blue-50 dark:bg-blue-900/30 border-blue-500 dark:border-blue-500 text-blue-700 dark:text-blue-400 shadow-sm dark:shadow-none',
        pillActiveLabel: 'text-blue-500 dark:text-blue-400',
        btnBg: 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 shadow-blue-600/30 dark:shadow-none',
        inputFocus: 'focus:ring-blue-500',
        labelColor: 'text-gray-500 dark:text-gray-400'
      };

  return (
    <div
      onClick={handleBackdropClick}
      style={viewportBox ? { top: `${viewportBox.offsetTop}px`, height: `${viewportBox.height}px` } : undefined}
      className="fixed inset-x-0 top-0 h-[100dvh] z-50 flex items-end sm:items-center justify-center bg-black/40 dark:bg-black/60 backdrop-blur-sm transition-opacity px-0 sm:p-4"
    >
      <div className="bg-white dark:bg-gray-900 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl transform transition-transform animate-slide-up flex flex-col max-h-[92%] sm:max-h-[90dvh] overflow-hidden border border-transparent dark:border-gray-800">

        {/* Cabeçalho Fixo */}
        <div className="flex justify-between items-center px-5 sm:px-7 py-4 sm:py-6 shrink-0 border-b border-gray-100 dark:border-gray-800">
          <h3 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white">
            {isEditing
              ? (isIncome ? 'Editar Receita Extra' : 'Editar Despesa')
              : (isIncome ? 'Receita Extra' : 'Nova Despesa')}
          </h3>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 bg-gray-100 dark:bg-gray-800 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 active:scale-95 transition-colors"
            aria-label="Fechar modal"
          >
            <X size={20} />
          </button>
        </div>

        {/* Formulário com Corpo Rolável e Rodapé Fixo */}
        <form onSubmit={handleSave} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="overflow-y-auto px-5 sm:px-7 py-4 sm:py-5 flex-1 space-y-4 sm:space-y-5">
            {/* Alternância entre Despesa e Receita Extra */}
            <div className="flex gap-2 p-1 bg-gray-100 dark:bg-gray-800 rounded-2xl">
              <button
                type="button"
                onClick={() => handleSelectTransactionType('expense')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 sm:py-2.5 px-3 rounded-xl text-sm font-bold transition-all ${
                  !isIncome
                    ? 'bg-white dark:bg-gray-700 text-gray-800 dark:text-white shadow-sm dark:shadow-none'
                    : 'text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300'
                }`}
              >
                <TrendingDown size={16} className={!isIncome ? 'text-red-500 dark:text-red-400' : 'text-gray-400 dark:text-gray-500'} />
                Despesa
              </button>
              <button
                type="button"
                onClick={() => handleSelectTransactionType('income')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 sm:py-2.5 px-3 rounded-xl text-sm font-bold transition-all ${
                  isIncome
                    ? 'bg-white dark:bg-gray-700 text-gray-800 dark:text-white shadow-sm dark:shadow-none'
                    : 'text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300'
                }`}
              >
                <TrendingUp size={16} className={isIncome ? 'text-emerald-500 dark:text-emerald-400' : 'text-gray-400 dark:text-gray-500'} />
                Receita Extra
              </button>
            </div>

            {/* Valor e opção de Item Contável */}
            <div className={`flex flex-col items-center justify-center py-4 sm:py-6 px-4 ${palette.bg} rounded-3xl border ${palette.border}`}>
              <div
                onClick={() => amountInputRef.current?.focus()}
                className="flex flex-col items-center w-full cursor-text"
              >
                <span className={`text-xs sm:text-sm font-medium ${isIncome ? 'text-emerald-500/70 dark:text-emerald-600/70' : 'text-gray-400 dark:text-gray-500'} mb-1.5 sm:mb-2 uppercase tracking-wide`}>
                  {isIncome
                    ? 'Valor recebido'
                    : (isCountable ? 'Valor unitário' : 'Qual o valor?')}
                </span>
                <div className={`flex items-center text-4xl sm:text-5xl font-bold ${palette.amountColor}`}>
                  <span className={`text-xl sm:text-2xl ${palette.prefixColor} mr-2 mt-1.5 sm:mt-2`}>
                    {isIncome ? '+R$' : 'R$'}
                  </span>
                  <CurrencyInput
                    ref={amountInputRef}
                    value={amount}
                    onChange={setAmount}
                    onKeyDown={handleAmountKeyDown}
                    onFocus={(e) => scrollFieldIntoView(e.target)}
                    enterKeyHint={hasDescription ? 'done' : 'next'}
                    className="w-36 sm:w-40 bg-transparent border-0 p-0 text-center focus:ring-0 outline-none placeholder-gray-300 dark:placeholder-gray-600"
                    placeholder="0,00"
                    required
                    autoFocus={!isEditing && shouldAutoFocusInput()}
                  />
                </div>
              </div>

              {!isIncome && (
                <div className="mt-3.5 sm:mt-4 pt-3 w-full border-t border-gray-200/70 dark:border-gray-700/70 space-y-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isCountable}
                    onClick={handleToggleCountable}
                    className="w-full flex items-center justify-between gap-3 px-1 text-left group"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-gray-700 dark:text-gray-200 block leading-tight">
                        Item contável
                      </span>
                      <span className="text-[11px] text-gray-400 dark:text-gray-500 block mt-0.5 leading-tight">
                        {isCountable
                          ? 'Exibe contador − / + direto na semana'
                          : 'Ative para somar unidades iguais (ex: cerveja, café)'}
                      </span>
                    </div>
                    <span
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${
                        isCountable
                          ? 'bg-blue-600 dark:bg-blue-500'
                          : 'bg-gray-300 dark:bg-gray-600'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform duration-200 ${
                          isCountable ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>

                  {isCountable && (
                    <div className="pt-2.5 border-t border-gray-200/60 dark:border-gray-700/60 flex flex-col items-center gap-2">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                          Quantidade inicial
                        </span>
                        <div className="inline-flex items-center rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm dark:shadow-none">
                          <button
                            type="button"
                            disabled={safeQuantity <= 1}
                            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                            className={`h-8 w-8 flex items-center justify-center transition active:scale-90 ${
                              safeQuantity <= 1
                                ? 'text-gray-300 dark:text-gray-600 cursor-not-allowed'
                                : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                            }`}
                            aria-label="Diminuir quantidade"
                          >
                            <Minus size={14} strokeWidth={2.5} />
                          </button>
                          <span className="min-w-[2.25rem] px-1 text-center text-sm font-bold tabular-nums text-gray-900 dark:text-white select-none">
                            {safeQuantity}
                          </span>
                          <button
                            type="button"
                            disabled={safeQuantity >= MAX_ITEM_QUANTITY}
                            onClick={() => setQuantity((q) => Math.min(MAX_ITEM_QUANTITY, q + 1))}
                            className={`h-8 w-8 flex items-center justify-center transition active:scale-90 ${
                              safeQuantity >= MAX_ITEM_QUANTITY
                                ? 'text-gray-300 dark:text-gray-600 cursor-not-allowed'
                                : 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30'
                            }`}
                            aria-label="Aumentar quantidade"
                          >
                            <Plus size={14} strokeWidth={2.5} />
                          </button>
                        </div>
                      </div>

                      {safeQuantity > 1 && unitAmountCents > 0 && (
                        <p className="text-xs font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                          Total: {formatCurrency(fromCents(computedTotalCents))}{' '}
                          <span className="font-medium text-gray-400 dark:text-gray-500">
                            ({safeQuantity}× {formatCurrency(fromCents(unitAmountCents))})
                          </span>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Origem do Dinheiro (oculta seletor quando usuário não usa VR) */}
            {showSourceSelector ? (
              <div>
                <label className={`block text-xs sm:text-sm font-medium ${palette.labelColor} mb-1.5 sm:mb-2 ml-1`}>
                  {isIncome ? 'Destino do Dinheiro' : 'Origem do Pagamento'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSource('credit')}
                    className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl text-xs sm:text-sm font-bold border-2 transition-all ${
                      source === 'credit'
                        ? palette.pillActive
                        : 'bg-white dark:bg-gray-800 border-gray-100 dark:border-gray-700 text-gray-400 dark:text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                    }`}
                  >
                    <CreditCard size={18} className="mb-1" />
                    <span className="truncate">Cartão</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSource('meal')}
                    className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl text-xs sm:text-sm font-bold border-2 transition-all ${
                      source === 'meal'
                        ? 'bg-orange-50 dark:bg-orange-900/30 border-orange-500 dark:border-orange-500 text-orange-700 dark:text-orange-400 shadow-sm dark:shadow-none'
                        : 'bg-white dark:bg-gray-800 border-gray-100 dark:border-gray-700 text-gray-400 dark:text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                    }`}
                  >
                    <Utensils size={18} className="mb-1" />
                    <span className="truncate">VR</span>
                  </button>
                </div>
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
              <label className={`block text-xs sm:text-sm font-medium ${palette.labelColor} mb-1.5 sm:mb-2 ml-1`}>
                {isIncome ? 'Origem do valor' : 'Descrição'}
              </label>
              <ClearableTextInput
                ref={descriptionInputRef}
                value={description}
                onChange={setDescription}
                onKeyDown={handleDescriptionKeyDown}
                onFocus={(e) => scrollFieldIntoView(e.target)}
                enterKeyHint={hasValidAmount ? 'done' : 'next'}
                className={`w-full bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl p-3.5 sm:p-4 focus:ring-2 ${palette.inputFocus} outline-none text-base font-medium text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 transition-all`}
                placeholder={isIncome ? 'Ex: Freelance, Venda, Bônus...' : 'Ex: Almoço, Uber, Mercado...'}
                required
              />
              {quickSuggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {quickSuggestions.map((suggestion) => {
                    const isSelectedChip =
                      description.trim().toLocaleLowerCase('pt-BR') ===
                      suggestion.toLocaleLowerCase('pt-BR');
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => handleSelectSuggestion(suggestion)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all active:scale-95 ${
                          isSelectedChip
                            ? (isIncome
                              ? 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-400 text-emerald-700 dark:text-emerald-300'
                              : 'bg-blue-50 dark:bg-blue-900/30 border-blue-400 text-blue-700 dark:text-blue-300')
                            : 'bg-gray-50 dark:bg-gray-800/80 border-gray-200/80 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                        }`}
                      >
                        {suggestion}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Seletor de Semana */}
            <div>
              <label className={`block text-xs sm:text-sm font-medium ${palette.labelColor} mb-1.5 sm:mb-2 ml-1`}>
                {isIncome ? 'Semana de entrada' : 'Semana de Lançamento'}
              </label>
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                {weeklyData.map((week) => {
                  const isSelected = effectiveWeek === week.weekNumber;
                  return (
                    <button
                      key={week.weekNumber}
                      type="button"
                      onClick={() => setSelectedWeek(week.weekNumber)}
                      className={`flex-shrink-0 py-2.5 sm:py-3 px-3 rounded-xl text-sm font-bold border-2 transition-all ${
                        isSelected
                          ? palette.pillActive
                          : 'bg-white dark:bg-gray-800 border-gray-100 dark:border-gray-700 text-gray-400 dark:text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                      }`}
                      style={{ minWidth: '72px' }}
                    >
                      <div className="block leading-tight">Sem. {week.weekNumber}</div>
                      <div className={`text-[10px] font-medium mt-1 truncate ${isSelected ? palette.pillActiveLabel : 'text-gray-400 dark:text-gray-500'}`}>
                        {week.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Rodapé Fixo com Botão de Ação */}
          <div className="px-5 sm:px-7 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-5 shrink-0 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900">
            <button
              type="submit"
              className={`w-full ${palette.btnBg} text-white font-bold text-base sm:text-lg py-3.5 sm:py-4 rounded-2xl shadow-lg active:scale-[0.98] transition-all`}
            >
              {isEditing
                ? 'Salvar Alterações'
                : (isIncome ? '＋ Registrar Receita' : 'Salvar Despesa')}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}
