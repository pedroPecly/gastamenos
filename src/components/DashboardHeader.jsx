import { Settings, Calendar, AlertTriangle, PiggyBank, ChevronLeft, ChevronRight, HandCoins, Utensils, Layers, CreditCard } from 'lucide-react';
import { useFinance } from '../contexts/FinanceContext';
import { formatCurrency, toCents, fromCents } from '../utils/money';

export default function DashboardHeader({ onOpenSettings, onOpenPending, onOpenInstallments }) {
  const {
    availableOverall,
    initialBill,
    savingsGoal,
    isSavingsCorroded,
    safeSavings,
    cycleInfo,
    totalExtraIncomeSum,
    closingDay,
    hasMeal,
    currentMealBalance,
    mealExpensesSum,
    mealCommitmentsInCycle,
    totalSpent,
    isViewingCurrentCycle,
    changeCycle,
    goToCurrentCycle,
    pendingIncomes,
    activeInstallmentsCount,
    totalCommittedInCycle,
    totalAvailableWithMeal
  } = useFinance();

  const pendingTotal = fromCents(pendingIncomes.reduce((acc, curr) => acc + toCents(curr.amount), 0));
  const isCreditNegative = toCents(availableOverall) < 0;
  const isMealNegative = toCents(currentMealBalance) < 0;
  const mealTotalOutCents = toCents(mealExpensesSum) + toCents(mealCommitmentsInCycle);

  return (
    <>
      <header className="bg-white dark:bg-gray-900 transition-colors duration-300 pt-14 pb-6 px-6 shadow-[0_1px_3px_rgba(0,0,0,0.05)] dark:shadow-none sm:rounded-b-3xl dark:border-b dark:border-gray-800">
        <div className="flex justify-between items-start">
          <div>
            <p className="text-xs sm:text-sm font-semibold text-gray-500 dark:text-gray-400 tracking-wide uppercase mb-1">
              {hasMeal ? 'Total Livre (Cartão + VR)' : 'Livre no Cartão'}
            </p>
            <h1 className={`text-3xl sm:text-4xl font-bold tracking-tight ${
              toCents(hasMeal ? totalAvailableWithMeal : availableOverall) < 0 
                ? 'text-red-500 dark:text-red-400' 
                : 'text-gray-900 dark:text-white'
            }`}>
              {formatCurrency(hasMeal ? totalAvailableWithMeal : availableOverall)}
            </h1>
            
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {hasMeal && (
                <div 
                  className={`flex items-center gap-1.5 text-xs sm:text-sm font-semibold w-fit px-2.5 py-1 rounded-lg border ${
                    isCreditNegative
                      ? 'text-red-700 dark:text-red-300 bg-red-50/80 dark:bg-red-900/30 border-red-200 dark:border-red-800/50'
                      : 'text-purple-700 dark:text-purple-300 bg-purple-50/80 dark:bg-purple-900/30 border-purple-100/70 dark:border-purple-800/40'
                  }`}
                  title="Valor livre no Cartão de Crédito"
                >
                  <CreditCard size={14} className={isCreditNegative ? 'text-red-500 dark:text-red-400' : 'text-purple-600 dark:text-purple-400'} />
                  Cartão: {formatCurrency(availableOverall)}
                </div>
              )}
              {hasMeal && (
                <div 
                  className={`flex items-center gap-1.5 text-xs sm:text-sm font-semibold w-fit px-2.5 py-1 rounded-lg border ${
                    isMealNegative
                      ? 'text-red-700 dark:text-red-300 bg-red-50/80 dark:bg-red-900/30 border-red-200 dark:border-red-800/50'
                      : 'text-orange-700 dark:text-orange-400 bg-orange-50/80 dark:bg-orange-900/30 border-orange-100/70 dark:border-orange-800/40'
                  }`}
                  title="Saldo no Vale Refeição"
                >
                  <Utensils size={14} className={isMealNegative ? 'text-red-500 dark:text-red-400' : 'text-orange-500'} />
                  VR: {formatCurrency(currentMealBalance)}
                </div>
              )}
              {pendingTotal > 0 && (
                <button
                  type="button"
                  onClick={onOpenPending}
                  className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-amber-700 dark:text-amber-400 bg-amber-50/70 dark:bg-amber-900/30 hover:bg-amber-100/80 dark:hover:bg-amber-900/50 w-fit px-2.5 py-1 rounded-lg border border-amber-100/50 dark:border-amber-800/30 active:scale-95 transition-all"
                  title="Abrir Dinheiro a Receber"
                >
                  <HandCoins size={14} className="text-amber-500" />
                  Dívidas: {formatCurrency(pendingTotal)}
                </button>
              )}
            </div>
          </div>
          
          <div className="flex flex-col items-end gap-3 shrink-0">
            <div className="flex items-start gap-2">
              <button 
                type="button"
                onClick={onOpenInstallments}
                className="flex flex-col items-center gap-1 group active:scale-95 transition-transform"
                title="Parcelamentos, Contas Fixas & Dinheiro Extra do Mês"
              >
                <span className="p-2.5 sm:p-3 bg-purple-50 dark:bg-purple-900/20 rounded-full text-purple-600 dark:text-purple-400 group-hover:bg-purple-100 dark:group-hover:bg-purple-900/40 transition shadow-sm dark:shadow-none relative">
                  <Layers size={19} />
                  {activeInstallmentsCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-purple-600 text-[9px] font-bold text-white border-2 border-white dark:border-gray-900">
                      {activeInstallmentsCount}
                    </span>
                  )}
                </span>
                <span className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 leading-none">Mensal</span>
              </button>

              <button 
                type="button"
                onClick={onOpenPending}
                className="flex flex-col items-center gap-1 group active:scale-95 transition-transform"
                title="Dinheiro a Receber"
              >
                <span className="p-2.5 sm:p-3 bg-amber-50 dark:bg-amber-900/20 rounded-full text-amber-500 group-hover:bg-amber-100 dark:group-hover:bg-amber-900/40 transition shadow-sm dark:shadow-none relative">
                  <HandCoins size={19} />
                  {pendingTotal > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-3.5 w-3.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-amber-500 border-2 border-white dark:border-gray-900"></span>
                    </span>
                  )}
                </span>
                <span className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 leading-none">Receber</span>
              </button>

              <button 
                type="button"
                onClick={onOpenSettings}
                className="flex flex-col items-center gap-1 group active:scale-95 transition-transform"
                title="Configurações, Tema e Backup"
              >
                <span className="p-2.5 sm:p-3 bg-gray-100 dark:bg-gray-800 rounded-full text-blue-600 dark:text-blue-400 group-hover:bg-gray-200 dark:group-hover:bg-gray-700 transition shadow-sm dark:shadow-none">
                  <Settings size={19} />
                </span>
                <span className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 leading-none">Ajustes</span>
              </button>
            </div>

            {savingsGoal > 0 && (
              <button
                type="button"
                onClick={onOpenSettings}
                className={`flex flex-col items-end active:scale-95 transition-transform ${isSavingsCorroded ? 'text-red-500 dark:text-red-400' : 'text-emerald-500 dark:text-emerald-400'}`}
                title="Ver ou editar Meta de Economia"
              >
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider mb-0.5">
                  {isSavingsCorroded ? <AlertTriangle size={12} /> : <PiggyBank size={12} />}
                  Salvo
                </div>
                <span className="font-bold text-sm bg-gray-50 dark:bg-gray-800 px-2 py-0.5 rounded-md border border-gray-100 dark:border-gray-700/50">
                  {formatCurrency(safeSavings)}
                </span>
              </button>
            )}
          </div>
        </div>
        
        <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between text-sm gap-y-3">
          <div className="text-gray-500 dark:text-gray-400 font-medium flex flex-wrap items-center gap-1.5">
            <Calendar size={16} className="text-blue-500 dark:text-blue-400" />
            <div className="flex items-center gap-1 mx-0.5 bg-gray-50 dark:bg-gray-800/50 rounded-lg px-1 py-0.5 border border-gray-100 dark:border-gray-700/50">
              <button type="button" onClick={() => changeCycle(-1)} className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-md transition-colors text-gray-500 dark:text-gray-400 active:scale-95" aria-label="Ciclo anterior">
                <ChevronLeft size={14} />
              </button>
              <span className="min-w-[70px] text-center font-bold text-gray-700 dark:text-gray-200 capitalize">
                {cycleInfo.referenceMonthName.substring(0, 3)}/{cycleInfo.referenceYear.toString().substring(2)}
              </span>
              <button type="button" onClick={() => changeCycle(1)} className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-md transition-colors text-gray-500 dark:text-gray-400 active:scale-95" aria-label="Próximo ciclo">
                <ChevronRight size={14} />
              </button>
            </div>
            {!isViewingCurrentCycle && (
              <button
                type="button"
                onClick={goToCurrentCycle}
                className="px-2 py-1 text-[11px] font-bold bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg border border-blue-100 dark:border-blue-800/40 active:scale-95 transition-all"
                title="Voltar para o ciclo atual"
              >
                Hoje
              </button>
            )}
            <span className="text-gray-300 dark:text-gray-600 mx-0.5">•</span>
            {toCents(totalSpent) < 0 ? (
              <span className="text-xs sm:text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                Crédito: +{formatCurrency(Math.abs(totalSpent))}
              </span>
            ) : (
              <span className="text-xs sm:text-sm">
                Gasto: <strong className="text-gray-800 dark:text-gray-200">{formatCurrency(totalSpent)}</strong>
              </span>
            )}
            {hasMeal && mealTotalOutCents > 0 && (
              <>
                <span className="text-gray-300 dark:text-gray-600 mx-0.5">•</span>
                <span className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                  VR: -{formatCurrency(mealExpensesSum + mealCommitmentsInCycle)}
                </span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {toCents(initialBill) > 0 && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/40 px-3 py-1 rounded-full text-xs border border-red-100 dark:border-red-800/30 flex items-center gap-1 active:scale-95 transition-all"
                title="Fatura inicial (gasto anterior ao app) abatida neste ciclo"
              >
                Fatura inicial: {formatCurrency(initialBill)}
              </button>
            )}
            {toCents(totalCommittedInCycle) > 0 && (
              <button
                type="button"
                onClick={onOpenInstallments}
                className="font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-900/30 hover:bg-purple-100 dark:hover:bg-purple-900/50 px-3 py-1 rounded-full text-xs border border-purple-100 dark:border-purple-800/30 flex items-center gap-1 active:scale-95 transition-all"
                title="Ver parcelamentos e contas fixas do mês"
              >
                <Layers size={12} /> {formatCurrency(totalCommittedInCycle)} comprometido
              </button>
            )}
            {toCents(totalExtraIncomeSum) > 0 && (
              <button
                type="button"
                onClick={onOpenInstallments}
                className="font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 px-3 py-1 rounded-full text-xs border border-emerald-100 dark:border-emerald-800/30 flex items-center gap-1 active:scale-95 transition-all"
                title="Total de receitas extras no ciclo (semanais e mensais)"
              >
                ＋{formatCurrency(totalExtraIncomeSum)}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenSettings}
              className="font-semibold text-gray-800 dark:text-gray-200 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 px-3 py-1 rounded-full text-xs active:scale-95 transition-all"
              title="Alterar dia de fechamento nas configurações"
            >
              {closingDay && closingDay !== 1 ? `Fecha dia ${closingDay}` : 'Mês Civil'}
            </button>
          </div>
        </div>
      </header>

      {isSavingsCorroded && (
        <div className="mx-5 md:mx-0 md:mt-6 mt-4 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/30 p-4 rounded-2xl flex gap-3 items-start shadow-sm dark:shadow-none">
          <AlertTriangle className="text-red-500 dark:text-red-400 shrink-0 mt-0.5" size={20} />
          <div>
            <h4 className="text-sm font-bold text-red-800 dark:text-red-400">Cuidado!</h4>
            <p className="text-xs text-red-600 dark:text-red-300 mt-1 font-medium">
              {hasMeal && toCents(totalAvailableWithMeal) >= 0 && isCreditNegative
                ? `Você estourou o saldo livre do Cartão/Ciclo (${formatCurrency(availableOverall)}) e está consumindo sua Meta de Economia (o saldo do VR não cobre gastos fora do benefício).`
                : 'Você estourou seu orçamento e está gastando o dinheiro que havia separado para economizar.'}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
