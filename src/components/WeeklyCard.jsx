import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import TransactionItem from './TransactionItem';
import { formatCurrency, toCents, fromCents } from '../utils/money';

const calculateProgress = (balanceCents, effectivePoolCents) => {
  if (balanceCents <= 0 || effectivePoolCents <= 0) return 0;
  return Math.min(100, (balanceCents / effectivePoolCents) * 100);
};

export default function WeeklyCard({ week, isExpanded, toggleWeek, onEditTransaction, onQuickAdd }) {
  const {
    weekNumber,
    label,
    budget,
    balance,
    status,
    activeDays = 0,
    adjustment = 0,
    passedAdjustment = 0,
    cascadeAdjustment = 0,
    totalSpent,
    expensesList,
    extraIncomeList,
    totalExtraIncome
  } = week;

  // Unifica despesas e receitas extras na mesma ordem cronológica (com desempate pela ordem de criação)
  const combinedTransactions = [
    ...expensesList.map((item) => ({ item, isIncome: false })),
    ...extraIncomeList.map((item) => ({ item, isIncome: true }))
  ].sort((a, b) => {
    const dateDiff = new Date(a.item.date || 0).getTime() - new Date(b.item.date || 0).getTime();
    if (dateDiff !== 0) return dateDiff;
    const createdA = new Date(a.item.createdAt || a.item.date || 0).getTime();
    const createdB = new Date(b.item.createdAt || b.item.date || 0).getTime();
    return createdA - createdB;
  });

  if (status === 'passed') {
    return (
      <div 
        onClick={() => toggleWeek(weekNumber)}
        className="w-full bg-transparent border border-gray-200 dark:border-gray-800 rounded-2xl p-4 opacity-80 relative overflow-hidden flex flex-col cursor-pointer transition-all hover:bg-gray-50 dark:hover:bg-gray-800/50"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-gray-600 dark:text-gray-300 flex items-center gap-2">
              Semana {weekNumber}
              <span className="text-[10px] bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded-md uppercase">Encerrada</span>
            </h2>
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mt-1">
              {label}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-0.5">Gasto Total</p>
              <span className="text-lg font-bold text-gray-700 dark:text-gray-200 block leading-none">
                {formatCurrency(totalSpent)}
              </span>
              {toCents(totalExtraIncome) > 0 && (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 block mt-0.5">
                  +{formatCurrency(totalExtraIncome)} extra
                </span>
              )}
            </div>
            {isExpanded ? <ChevronUp size={20} className="text-gray-400 dark:text-gray-500" /> : <ChevronDown size={20} className="text-gray-400 dark:text-gray-500" />}
          </div>
        </div>

        {isExpanded && (
          <div className="mt-4 pt-3 border-t border-gray-200/50 dark:border-gray-800 space-y-2">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                Lançamentos da Semana
              </span>
              {onQuickAdd && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickAdd(weekNumber);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-gray-200/80 dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-300/80 dark:hover:bg-gray-700 active:scale-95 transition-all"
                >
                  <Plus size={12} /> Lançar
                </button>
              )}
            </div>
            {combinedTransactions.length === 0 ? (
              <p className="text-xs text-center text-gray-400 dark:text-gray-500 py-2">Nenhum lançamento nesta semana.</p>
            ) : (
              combinedTransactions.map(({ item, isIncome }) => (
                <TransactionItem
                  key={`${isIncome ? 'inc' : 'exp'}-${item.id}`}
                  transaction={item}
                  isPassed={true}
                  isIncome={isIncome}
                  onEdit={onEditTransaction}
                />
              ))
            )}
          </div>
        )}
      </div>
    );
  }

  // Considera orçamento + receitas extras como base total disponível da semana
  const balanceCents = toCents(balance);
  const effectivePoolCents = toCents(budget) + toCents(totalExtraIncome);
  const isNegative = balanceCents < 0;
  const isZero = balanceCents === 0;
  const isEmptyUnconfigured = isZero && effectivePoolCents <= 0;
  const isWarning =
    !isNegative &&
    !isEmptyUnconfigured &&
    (isZero || (effectivePoolCents > 0 && balanceCents < effectivePoolCents * 0.2));
  const progress = calculateProgress(balanceCents, effectivePoolCents);
  const isCurrent = status === 'current';

  // Explica ao usuário por que o orçamento desta semana diferiu do valor base
  const adjustmentCents = toCents(adjustment);
  const passedAdjCents = toCents(passedAdjustment);
  const cascadeAdjCents = toCents(cascadeAdjustment);
  let adjustmentLabel = null;
  if (adjustmentCents !== 0) {
    if (cascadeAdjCents < 0 && passedAdjCents === 0) {
      adjustmentLabel = `-${formatCurrency(Math.abs(cascadeAdjustment))} da semana atual`;
    } else if (adjustmentCents > 0) {
      adjustmentLabel = `+${formatCurrency(adjustment)} de sobras anteriores`;
    } else if (passedAdjCents < 0 && cascadeAdjCents === 0) {
      adjustmentLabel = `-${formatCurrency(Math.abs(passedAdjustment))} de semanas anteriores`;
    } else {
      adjustmentLabel = `${adjustmentCents > 0 ? '+' : '-'}${formatCurrency(Math.abs(adjustment))} de ajuste acumulado`;
    }
  }

  // Referência diária segura (piso em centavos para nunca estourar o saldo)
  const dailyAllowance =
    isCurrent && activeDays > 0 && balanceCents > 0
      ? fromCents(Math.floor(balanceCents / activeDays))
      : null;

  let textColor = "text-green-500 dark:text-green-400";
  let barColor = "bg-green-500 dark:bg-green-400";
  
  if (isNegative) {
    textColor = "text-red-500 dark:text-red-400";
    barColor = "bg-red-500 dark:bg-red-500";
  } else if (isEmptyUnconfigured) {
    textColor = "text-gray-400 dark:text-gray-500";
    barColor = "bg-gray-300 dark:bg-gray-700";
  } else if (isWarning) {
    textColor = "text-orange-500 dark:text-orange-400";
    barColor = "bg-orange-500 dark:bg-orange-500";
  }

  return (
    <div 
      onClick={() => toggleWeek(weekNumber)}
      className={`w-full bg-white dark:bg-gray-900 rounded-2xl p-4 sm:p-5 shadow-sm dark:shadow-none border ${isCurrent ? 'border-blue-400 ring-2 ring-blue-50 dark:ring-blue-900/30 dark:border-blue-500' : 'border-gray-100 dark:border-gray-800'} relative overflow-hidden transition-all cursor-pointer hover:shadow-md dark:hover:bg-gray-800/80`}
    >
      <div className="absolute top-0 right-0 bg-gray-50 dark:bg-gray-800 px-3 py-1 text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider rounded-bl-xl border-l border-b border-gray-100 dark:border-gray-800 flex items-center gap-1">
        {isCurrent && <span className="text-blue-500 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/50 px-1.5 py-0.5 rounded mr-1">ATUAL</span>}
        {label}
      </div>

      <div className="flex justify-between items-end gap-2 mb-3 mt-3.5">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
            Semana {weekNumber}
          </h2>
          <p className="text-xs font-medium text-gray-400 dark:text-gray-500 mt-0.5">
            Orçamento: {formatCurrency(budget)}
          </p>
          {adjustmentLabel && (
            <p className={`text-[11px] font-semibold mt-0.5 ${
              adjustmentCents > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}>
              {adjustmentLabel}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="text-right">
            <span className={`text-2xl sm:text-3xl font-bold tracking-tight ${textColor} block leading-none`}>
              {formatCurrency(balance)}
            </span>
          </div>
          <div className="bg-gray-50 dark:bg-gray-800 p-1 rounded-full text-gray-400 dark:text-gray-500">
            {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </div>
        </div>
      </div>
      
      <div className="relative w-full h-2.5 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden mt-4">
        <div 
          className={`absolute left-0 top-0 h-full rounded-full transition-all duration-500 ease-out ${isNegative ? 'w-full bg-red-500 opacity-20' : barColor}`}
          style={{ width: isNegative ? '100%' : `${progress}%` }}
        />
      </div>
      
      <div className="flex justify-between items-center mt-2">
        <p className={`text-xs font-medium ${isZero && !isEmptyUnconfigured ? 'text-orange-500 dark:text-orange-400' : 'text-gray-400 dark:text-gray-500'}`}>
          {isNegative
            ? 'Orçamento estourado!'
            : isZero && !isEmptyUnconfigured
              ? 'Orçamento zerado'
              : `${progress.toFixed(0)}% restante`}
        </p>
        <div className="flex items-center gap-2">
          {totalExtraIncome > 0 && (
            <p className="text-[11px] text-emerald-500 dark:text-emerald-400 font-semibold">
              +{formatCurrency(totalExtraIncome)}
            </p>
          )}
          {totalSpent > 0 && (
            <p className="text-[11px] text-gray-400 dark:text-gray-500 font-semibold">
              -{formatCurrency(totalSpent)}
            </p>
          )}
        </div>
      </div>

      {dailyAllowance !== null && (
        <div className="mt-2.5 pt-2 border-t border-gray-100/80 dark:border-gray-800/80 flex items-center justify-between text-[11px]">
          <span className="text-gray-400 dark:text-gray-500 font-medium">
            Média livre ({activeDays === 1 ? 'hoje' : `próx. ${activeDays} dias`})
          </span>
          <span className="font-bold text-blue-600 dark:text-blue-400">
            ~{formatCurrency(dailyAllowance)}/dia
          </span>
        </div>
      )}

      {isExpanded && (
        <div className="mt-5 pt-4 border-t border-gray-100 dark:border-gray-800 space-y-2">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h4 className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Lançamentos da Semana</h4>
              {(expensesList.length > 0 || extraIncomeList.length > 0) && (
                <span className="text-[10px] text-gray-400 dark:text-gray-500 block">Toque em um item para editar</span>
              )}
            </div>
            {onQuickAdd && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickAdd(weekNumber);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 border border-blue-100 dark:border-blue-800/40 active:scale-95 transition-all shrink-0"
              >
                <Plus size={13} /> Lançar
              </button>
            )}
          </div>
          {combinedTransactions.length === 0 ? (
            <p className="text-sm text-center text-gray-400 dark:text-gray-500 py-3 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-dashed border-gray-200 dark:border-gray-700">
              Nenhum lançamento nesta semana.
            </p>
          ) : (
            combinedTransactions.map(({ item, isIncome }) => (
              <TransactionItem
                key={`${isIncome ? 'inc' : 'exp'}-${item.id}`}
                transaction={item}
                isPassed={false}
                isIncome={isIncome}
                onEdit={onEditTransaction}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}
