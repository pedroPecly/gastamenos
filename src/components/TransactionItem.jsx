import { Trash2, CreditCard, Utensils, Pencil } from 'lucide-react';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import { formatCurrency } from '../utils/money';

export default function TransactionItem({ transaction, isPassed, isIncome, onEdit }) {
  const { deleteExpense, deleteExtraIncome, restoreTransaction } = useFinance();
  const { showToast } = useToast();

  const handleEdit = (e) => {
    e.stopPropagation();
    if (onEdit) {
      onEdit(transaction, isIncome);
    }
  };

  const handleDelete = (e) => {
    e.stopPropagation();
    if (isIncome) {
      deleteExtraIncome(transaction.id);
    } else {
      deleteExpense(transaction.id);
    }

    showToast({
      message: isIncome
        ? `Receita "${transaction.description}" removida`
        : `Despesa "${transaction.description}" removida`,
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
          <span className={`font-bold text-emerald-600 dark:text-emerald-400 ${isPassed ? 'text-sm' : 'text-base'}`}>+{formatCurrency(transaction.amount)}</span>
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
        <span className={`font-bold ${isPassed ? 'text-sm text-gray-600 dark:text-gray-400' : 'text-base text-gray-800 dark:text-gray-200'}`}>-{formatCurrency(transaction.amount)}</span>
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
