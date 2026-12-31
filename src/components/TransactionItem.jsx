import { Trash2, CreditCard, Utensils, Pencil, Minus, Plus } from 'lucide-react';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import {
  formatCurrency,
  MAX_ITEM_QUANTITY,
  normalizeItemQuantity,
  resolveExpenseUnitAmount
} from '../utils/money';

export default function TransactionItem({ transaction, isPassed, isIncome, onEdit }) {
  const {
    deleteExpense,
    deleteExtraIncome,
    restoreTransaction,
    updateExpenseQuantity
  } = useFinance();
  const { showToast } = useToast();

  const quantity = isIncome ? 1 : normalizeItemQuantity(transaction.quantity);
  const isCountable = !isIncome && (Boolean(transaction.isCountable) || quantity > 1);
  const unitAmount = isIncome ? transaction.amount : resolveExpenseUnitAmount(transaction, quantity);

  const handleEdit = (e) => {
    e.stopPropagation();
    if (onEdit) {
      onEdit(transaction, isIncome);
    }
  };

  const handleQuantityChange = (e, delta) => {
    e.stopPropagation();
    updateExpenseQuantity(transaction.id, delta);
  };

  const handleDelete = (e) => {
    e.stopPropagation();
    if (isIncome) {
      deleteExtraIncome(transaction.id);
    } else {
      deleteExpense(transaction.id);
    }

    const qtySuffix = !isIncome && quantity > 1 ? ` (${quantity}x)` : '';
    showToast({
      message: isIncome
        ? `Receita "${transaction.description}" removida`
        : `Despesa "${transaction.description}"${qtySuffix} removida`,
      type: 'info',
      actionLabel: 'Desfazer',
      onAction: () => {
        restoreTransaction(transaction, isIncome);
        showToast({ message: 'Lançamento restaurado!', type: 'success', duration: 2500 });
      }
    });
  };

  const formattedDate = new Date(transaction.date).toLocaleDateString('pt-BR');
  const isMeal = transaction.source === 'meal';

  const SourceIcon = isMeal ? Utensils : CreditCard;
  const iconColor = isMeal
    ? 'text-orange-500 dark:text-orange-400'
    : 'text-gray-400 dark:text-gray-500';
  const sourceLabel = isMeal ? 'VR' : 'Cartão';

  if (isIncome) {
    return (
      <div
        onClick={handleEdit}
        className={`flex justify-between items-center rounded-xl transition-colors ${onEdit ? 'cursor-pointer' : ''} ${isPassed ? 'bg-emerald-50/60 dark:bg-emerald-900/10 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 p-3 border border-emerald-100/60 dark:border-emerald-900/30' : 'bg-emerald-50 dark:bg-emerald-900/20 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/30 p-3.5 border border-emerald-100 dark:border-emerald-800/50'}`}
      >
        <div className="min-w-0 pr-2">
          <p className={`text-sm font-bold flex items-center gap-1.5 ${isPassed ? 'text-emerald-700 dark:text-emerald-500' : 'text-emerald-800 dark:text-emerald-400'}`}>
            <span className="truncate">{transaction.description}</span>
            <SourceIcon size={12} className={`${iconColor} shrink-0`} />
          </p>
          <p className={`font-medium mt-0.5 ${isPassed ? 'text-[10px] text-emerald-500 dark:text-emerald-600' : 'text-[11px] text-emerald-400 dark:text-emerald-500'}`}>
            {formattedDate} · Receita Extra ({sourceLabel})
          </p>
        </div>
        <div className={`flex items-center shrink-0 ${isPassed ? 'gap-1.5' : 'gap-2'}`}>
          <span className={`font-bold tabular-nums text-emerald-600 dark:text-emerald-400 ${isPassed ? 'text-sm' : 'text-base'}`}>+{formatCurrency(transaction.amount)}</span>
          {onEdit && (
            <button
              type="button"
              onClick={handleEdit}
              className={`text-gray-400 dark:text-gray-500 hover:text-blue-500 dark:hover:text-blue-400 rounded-full hover:bg-blue-50 dark:hover:bg-blue-900/30 active:scale-95 transition ${isPassed ? 'p-1.5' : 'p-2 bg-white dark:bg-gray-800 shadow-sm dark:shadow-none border border-emerald-200/50 dark:border-gray-700'}`}
              title="Editar lançamento"
            >
              <Pencil size={15} />
            </button>
          )}
          <button
            type="button"
            onClick={handleDelete}
            className={`text-gray-400 dark:text-gray-500 hover:text-red-500 dark:hover:text-red-400 rounded-full hover:bg-red-50 dark:hover:bg-red-900/30 active:scale-95 transition ${isPassed ? 'p-1.5' : 'p-2 bg-white dark:bg-gray-800 shadow-sm dark:shadow-none border border-emerald-200/50 dark:border-gray-700'}`}
            title="Excluir lançamento"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    );
  }

  if (!isCountable) {
    return (
      <div
        onClick={handleEdit}
        className={`flex justify-between items-center rounded-xl transition-colors ${onEdit ? 'cursor-pointer' : ''} ${isPassed ? 'bg-gray-100/50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 p-3' : 'bg-gray-50 dark:bg-gray-800/80 hover:bg-gray-100/80 dark:hover:bg-gray-800 p-3.5 border border-gray-100 dark:border-gray-800'}`}
      >
        <div className="min-w-0 pr-2">
          <p className={`text-sm flex items-center gap-1.5 ${isPassed ? 'font-semibold text-gray-700 dark:text-gray-300' : 'font-bold text-gray-800 dark:text-gray-100'}`}>
            <span className="truncate">{transaction.description}</span>
            <SourceIcon size={12} className={`${iconColor} shrink-0`} />
          </p>
          <p className={`font-medium mt-0.5 ${isPassed ? 'text-[10px] text-gray-500 dark:text-gray-500' : 'text-[11px] text-gray-400 dark:text-gray-400'}`}>
            {formattedDate} · {sourceLabel}
          </p>
        </div>
        <div className={`flex items-center shrink-0 ${isPassed ? 'gap-1.5' : 'gap-2'}`}>
          <span className={`font-bold tabular-nums ${isPassed ? 'text-sm text-gray-600 dark:text-gray-400' : 'text-base text-gray-800 dark:text-gray-200'}`}>-{formatCurrency(transaction.amount)}</span>
          {onEdit && (
            <button
              type="button"
              onClick={handleEdit}
              className={`text-gray-400 dark:text-gray-500 hover:text-blue-500 dark:hover:text-blue-400 rounded-full hover:bg-blue-50 dark:hover:bg-blue-900/30 active:scale-95 transition ${isPassed ? 'p-1.5' : 'p-2 bg-white dark:bg-gray-800 shadow-sm dark:shadow-none border border-gray-200/50 dark:border-gray-700'}`}
              title="Editar lançamento"
            >
              <Pencil size={15} />
            </button>
          )}
          <button
            type="button"
            onClick={handleDelete}
            className={`text-gray-400 dark:text-gray-500 hover:text-red-500 dark:hover:text-red-400 rounded-full hover:bg-red-50 dark:hover:bg-red-900/30 active:scale-95 transition ${isPassed ? 'p-1.5' : 'p-2 bg-white dark:bg-gray-800 shadow-sm dark:shadow-none border border-gray-200/50 dark:border-gray-700'}`}
            title="Excluir lançamento"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    );
  }

  const isMulti = quantity > 1;
  const stepperSurface = isPassed
    ? 'bg-white/70 dark:bg-gray-900/50 border-gray-200/70 dark:border-gray-700/70'
    : isMulti
      ? (isMeal
        ? 'bg-orange-50/80 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800/60'
        : 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/60')
      : 'bg-white dark:bg-gray-900/80 border-gray-200/80 dark:border-gray-700';

  const countTextColor = isPassed
    ? 'text-gray-600 dark:text-gray-300'
    : isMulti
      ? (isMeal
        ? 'text-orange-700 dark:text-orange-300'
        : 'text-blue-700 dark:text-blue-300')
      : 'text-gray-700 dark:text-gray-200';

  const plusBtnAccent = isMeal
    ? 'hover:text-orange-600 dark:hover:text-orange-300 hover:bg-orange-100/70 dark:hover:bg-orange-900/40'
    : 'hover:text-blue-600 dark:hover:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-900/40';

  return (
    <div
      onClick={handleEdit}
      className={`rounded-xl transition-colors ${onEdit ? 'cursor-pointer' : ''} ${isPassed ? 'bg-gray-100/50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 p-3' : 'bg-gray-50 dark:bg-gray-800/80 hover:bg-gray-100/80 dark:hover:bg-gray-800 p-3.5 border border-gray-100 dark:border-gray-800'}`}
    >
      {/* Linha principal: descrição + valor total */}
      <div className="flex justify-between items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className={`text-sm flex items-center gap-1.5 ${isPassed ? 'font-semibold text-gray-700 dark:text-gray-300' : 'font-bold text-gray-800 dark:text-gray-100'}`}>
            <span className="truncate">{transaction.description}</span>
            <SourceIcon size={12} className={`${iconColor} shrink-0`} />
          </p>
          <p className={`font-medium mt-0.5 ${isPassed ? 'text-[10px] text-gray-500 dark:text-gray-500' : 'text-[11px] text-gray-400 dark:text-gray-400'}`}>
            {formattedDate} · {sourceLabel}
          </p>
        </div>
        <span className={`font-bold tabular-nums shrink-0 ${isPassed ? 'text-sm text-gray-600 dark:text-gray-400' : 'text-base text-gray-800 dark:text-gray-200'}`}>
          -{formatCurrency(transaction.amount)}
        </span>
      </div>

      {/* Linha de controles: contador inline + ações rápidas */}
      <div className={`flex items-center justify-between gap-2 mt-2.5 pt-2 border-t ${isPassed ? 'border-gray-200/60 dark:border-gray-700/60' : 'border-gray-200/70 dark:border-gray-700/70'}`}>
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-2 min-w-0"
        >
          <div className={`inline-flex items-center rounded-lg border shadow-sm dark:shadow-none overflow-hidden ${stepperSurface}`}>
            <button
              type="button"
              disabled={quantity <= 1}
              onClick={(e) => handleQuantityChange(e, -1)}
              className={`h-7 w-7 flex items-center justify-center transition active:scale-90 ${
                quantity <= 1
                  ? 'text-gray-300 dark:text-gray-600 cursor-not-allowed'
                  : 'text-gray-500 dark:text-gray-300 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30'
              }`}
              aria-label={`Diminuir quantidade de ${transaction.description}`}
              title={quantity <= 1 ? 'Quantidade mínima: 1' : 'Diminuir quantidade'}
            >
              <Minus size={13} strokeWidth={2.5} />
            </button>
            <span
              className={`min-w-[1.6rem] px-1 text-center text-xs font-bold tabular-nums select-none ${countTextColor}`}
              aria-label={`Quantidade: ${quantity}`}
            >
              {quantity}
            </span>
            <button
              type="button"
              disabled={quantity >= MAX_ITEM_QUANTITY}
              onClick={(e) => handleQuantityChange(e, 1)}
              className={`h-7 w-7 flex items-center justify-center transition active:scale-90 ${
                quantity >= MAX_ITEM_QUANTITY
                  ? 'text-gray-300 dark:text-gray-600 cursor-not-allowed'
                  : `text-gray-600 dark:text-gray-200 ${plusBtnAccent}`
              }`}
              aria-label={`Aumentar quantidade de ${transaction.description}`}
              title="Adicionar mais 1 unidade"
            >
              <Plus size={13} strokeWidth={2.5} />
            </button>
          </div>

          {isMulti && (
            <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500 tabular-nums truncate">
              {formatCurrency(unitAmount)}/un
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onEdit && (
            <button
              type="button"
              onClick={handleEdit}
              className={`text-gray-400 dark:text-gray-500 hover:text-blue-500 dark:hover:text-blue-400 rounded-full hover:bg-blue-50 dark:hover:bg-blue-900/30 active:scale-95 transition ${isPassed ? 'p-1.5' : 'p-1.5 bg-white dark:bg-gray-800 shadow-sm dark:shadow-none border border-gray-200/60 dark:border-gray-700'}`}
              title="Editar lançamento"
            >
              <Pencil size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={handleDelete}
            className={`text-gray-400 dark:text-gray-500 hover:text-red-500 dark:hover:text-red-400 rounded-full hover:bg-red-50 dark:hover:bg-red-900/30 active:scale-95 transition ${isPassed ? 'p-1.5' : 'p-1.5 bg-white dark:bg-gray-800 shadow-sm dark:shadow-none border border-gray-200/60 dark:border-gray-700'}`}
            title="Excluir lançamento"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
