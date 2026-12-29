import { useState } from 'react';
import {
  Settings, AlertTriangle, PiggyBank, ChevronLeft, ChevronRight,
  ChevronDown, ChevronUp, HandCoins, Utensils, Layers, CreditCard, Search
} from 'lucide-react';
import { useFinance } from '../contexts/FinanceContext';
import { formatCurrency, toCents, fromCents } from '../utils/money';

export default function DashboardHeader({
  onOpenSettings,
  onOpenPending,
  onOpenInstallments,
  onOpenSearch
}) {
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

  const [showCycleDetails, setShowCycleDetails] = useState(false);

  const pendingTotal = fromCents(pendingIncomes.reduce((acc, curr) => acc + toCents(curr.amount), 0));
  const isCreditNegative = toCents(availableOverall) < 0;
  const isMealNegative = toCents(currentMealBalance) < 0;
  const mealTotalOutCents = toCents(mealExpensesSum) + toCents(mealCommitmentsInCycle);
  const spentIsCredit = toCents(totalSpent) < 0;

  // Detalhes secundários do ciclo exibidos sob demanda (1 toque) para manter o topo compacto
  const detailMetrics = [];

  if (toCents(initialBill) > 0) {
    detailMetrics.push({
      id: 'initialBill',
      label: 'Fatura inicial',
      value: formatCurrency(initialBill),
      dotClass: 'bg-rose-400',
      valueClass: 'text-gray-900 dark:text-gray-100',
      onClick: onOpenSettings,
      title: 'Fatura inicial (gasto anterior ao app) abatida neste ciclo'
    });
  }

  if (toCents(totalCommittedInCycle) > 0) {
    detailMetrics.push({
      id: 'committed',
      label: 'Comprometido',
      value: formatCurrency(totalCommittedInCycle),
      dotClass: 'bg-purple-400',
      valueClass: 'text-gray-900 dark:text-gray-100',
      onClick: onOpenInstallments,
      title: 'Ver parcelamentos e contas fixas do mês'
    });
  }

  if (toCents(totalExtraIncomeSum) > 0) {
    detailMetrics.push({
      id: 'extra',
      label: 'Extras no ciclo',
      value: `+${formatCurrency(totalExtraIncomeSum)}`,
      dotClass: 'bg-emerald-400',
      valueClass: 'text-emerald-600 dark:text-emerald-400',
      onClick: onOpenInstallments,
      title: 'Total de receitas extras no ciclo (semanais e mensais)'
    });
  }

  if (hasMeal && mealTotalOutCents > 0) {
    detailMetrics.push({
      id: 'mealOut',
      label: 'Saídas no VR',
      value: `-${formatCurrency(fromCents(mealTotalOutCents))}`,
      dotClass: 'bg-orange-400',
      valueClass: 'text-orange-600 dark:text-orange-400',
      onClick: onOpenSettings,
      title: 'Total gasto e comprometido no Vale Refeição neste ciclo'
    });
  }

  detailMetrics.push({
    id: 'closing',
    label: 'Fechamento',
    value: closingDay && closingDay !== 1 ? `Dia ${closingDay}` : 'Mês Civil',
    dotClass: 'bg-gray-400',
    valueClass: 'text-gray-700 dark:text-gray-200',
    onClick: onOpenSettings,
    title: 'Alterar dia de fechamento nas configurações'
  });

  const detailsCount = detailMetrics.length;
  const detailsGridCols =
    detailsCount === 1
      ? 'grid-cols-1'
      : detailsCount === 2
        ? 'grid-cols-2'
        : detailsCount === 3
          ? 'grid-cols-2 sm:grid-cols-3'
          : detailsCount === 4
            ? 'grid-cols-2 sm:grid-cols-4'
            : 'grid-cols-2 sm:grid-cols-5';
  const spanLastOnMobile = detailsCount === 3 || detailsCount === 5;
  const hasSecondaryChips = hasMeal || savingsGoal > 0 || pendingTotal > 0;

  return (
    <>
      <header className="bg-white dark:bg-gray-900 transition-colors duration-300 pt-8 sm:pt-10 pb-4 px-5 sm:px-6 shadow-[0_1px_3px_rgba(0,0,0,0.05)] dark:shadow-none rounded-b-3xl border-b border-gray-200/60 dark:border-gray-800">
        <div className="flex justify-between items-start gap-3">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-gray-500 dark:text-gray-400 tracking-wide uppercase mb-0.5">
              {hasMeal ? 'Total Livre (Cartão + VR)' : 'Livre no Cartão'}
            </p>
            <h1 className={`text-3xl sm:text-4xl font-bold tracking-tight leading-none ${
              toCents(hasMeal ? totalAvailableWithMeal : availableOverall) < 0 
                ? 'text-red-500 dark:text-red-400' 
                : 'text-gray-900 dark:text-white'
            }`}>
              {formatCurrency(hasMeal ? totalAvailableWithMeal : availableOverall)}
            </h1>
            
            {hasSecondaryChips && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {savingsGoal > 0 && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className={`flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-lg border active:scale-95 transition-all ${
                      isSavingsCorroded
                        ? 'text-red-600 dark:text-red-400 bg-red-50/80 dark:bg-red-900/25 border-red-200 dark:border-red-800/40'
                        : 'text-emerald-700 dark:text-emerald-400 bg-emerald-50/80 dark:bg-emerald-900/25 border-emerald-200/70 dark:border-emerald-800/40'
                    }`}
                    title="Ver ou editar Meta de Economia"
                  >
                    {isSavingsCorroded ? <AlertTriangle size={12} /> : <PiggyBank size={12} />}
                    Salvo: {formatCurrency(safeSavings)}
                  </button>
                )}
                {hasMeal && (
                  <div 
                    className={`flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-lg border ${
                      isCreditNegative
                        ? 'text-red-700 dark:text-red-300 bg-red-50/80 dark:bg-red-900/30 border-red-200 dark:border-red-800/50'
                        : 'text-purple-700 dark:text-purple-300 bg-purple-50/80 dark:bg-purple-900/30 border-purple-100/70 dark:border-purple-800/40'
                    }`}
                    title="Valor livre no Cartão de Crédito"
                  >
                    <CreditCard size={12} className={isCreditNegative ? 'text-red-500 dark:text-red-400' : 'text-purple-600 dark:text-purple-400'} />
                    Cartão: {formatCurrency(availableOverall)}
                  </div>
                )}
                {hasMeal && (
                  <div 
                    className={`flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-lg border ${
                      isMealNegative
                        ? 'text-red-700 dark:text-red-300 bg-red-50/80 dark:bg-red-900/30 border-red-200 dark:border-red-800/50'
                        : 'text-orange-700 dark:text-orange-400 bg-orange-50/80 dark:bg-orange-900/30 border-orange-100/70 dark:border-orange-800/40'
                    }`}
                    title="Saldo no Vale Refeição"
                  >
                    <Utensils size={12} className={isMealNegative ? 'text-red-500 dark:text-red-400' : 'text-orange-500'} />
                    VR: {formatCurrency(currentMealBalance)}
                  </div>
                )}
                {pendingTotal > 0 && (
                  <button
                    type="button"
                    onClick={onOpenPending}
                    className="flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-50/70 dark:bg-amber-900/30 hover:bg-amber-100/80 dark:hover:bg-amber-900/50 px-2 py-0.5 rounded-lg border border-amber-100/50 dark:border-amber-800/30 active:scale-95 transition-all"
                    title="Abrir Dinheiro a Receber"
                  >
                    <HandCoins size={12} className="text-amber-500" />
                    Dívidas: {formatCurrency(pendingTotal)}
                  </button>
                )}
              </div>
            )}
          </div>
          
          <div className="flex items-start gap-1.5 sm:gap-2 shrink-0">
            <button 
              type="button"
              onClick={onOpenInstallments}
              className="flex flex-col items-center gap-1 group active:scale-95 transition-transform"
              title="Parcelamentos, Contas Fixas & Dinheiro Extra do Mês"
            >
              <span className="p-2.5 bg-purple-50 dark:bg-purple-900/20 rounded-full text-purple-600 dark:text-purple-400 group-hover:bg-purple-100 dark:group-hover:bg-purple-900/40 transition shadow-sm dark:shadow-none relative">
                <Layers size={18} />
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
              <span className="p-2.5 bg-amber-50 dark:bg-amber-900/20 rounded-full text-amber-500 group-hover:bg-amber-100 dark:group-hover:bg-amber-900/40 transition shadow-sm dark:shadow-none relative">
                <HandCoins size={18} />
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
              <span className="p-2.5 bg-gray-100 dark:bg-gray-800 rounded-full text-blue-600 dark:text-blue-400 group-hover:bg-gray-200 dark:group-hover:bg-gray-700 transition shadow-sm dark:shadow-none">
                <Settings size={18} />
              </span>
              <span className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 leading-none">Ajustes</span>
            </button>
          </div>
        </div>
        
        {/* Barra única compacta de ciclo + resumo expansível em 1 toque */}
        <div className="mt-3.5 pt-3 border-t border-gray-100 dark:border-gray-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-0.5 bg-gray-50 dark:bg-gray-800/60 rounded-lg px-1 py-0.5 border border-gray-100 dark:border-gray-700/60">
                <button type="button" onClick={() => changeCycle(-1)} className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-md transition-colors text-gray-500 dark:text-gray-400 active:scale-95" aria-label="Ciclo anterior">
                  <ChevronLeft size={14} />
                </button>
                <span className="min-w-[64px] text-center font-bold text-gray-700 dark:text-gray-200 capitalize text-xs sm:text-sm">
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
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenSearch}
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-gray-50/90 dark:bg-gray-800/60 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-100 dark:border-gray-700/60 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-all active:scale-95"
                aria-label="Pesquisar no sistema (Ctrl+K)"
                title="Pesquisar gastos, valores e cobranças (Ctrl+K)"
              >
                <Search size={14} />
                <span className="hidden sm:inline font-medium">Buscar</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCycleDetails(prev => !prev)}
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-gray-50/90 dark:bg-gray-800/60 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-100 dark:border-gray-700/60 text-xs transition-all active:scale-95"
                aria-expanded={showCycleDetails}
                title="Ver detalhes do ciclo (fatura inicial, comprometido, extras e fechamento)"
              >
                <span className="text-gray-500 dark:text-gray-400 font-medium">
                  {spentIsCredit ? 'Crédito' : 'Gasto'}
                </span>
                <strong className={`tabular-nums ${spentIsCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-900 dark:text-gray-100'}`}>
                  {spentIsCredit ? `+${formatCurrency(Math.abs(totalSpent))}` : formatCurrency(totalSpent)}
                </strong>
                {showCycleDetails ? (
                  <ChevronUp size={14} className="text-gray-400 dark:text-gray-500" />
                ) : (
                  <ChevronDown size={14} className="text-gray-400 dark:text-gray-500" />
                )}
              </button>
            </div>
          </div>

          {/* Detalhamento expansível (sob demanda) */}
          {showCycleDetails && (
            <div className={`rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-800/90 bg-gray-100 dark:bg-gray-800/80 grid gap-px ${detailsGridCols}`}>
              {detailMetrics.map((metric, index) => {
                const isLastFullRow = spanLastOnMobile && index === detailsCount - 1;
                return (
                  <button
                    key={metric.id}
                    type="button"
                    onClick={metric.onClick}
                    title={metric.title}
                    className={`group text-left px-3 py-2 bg-gray-50/95 dark:bg-gray-900/75 hover:bg-gray-100/90 dark:hover:bg-gray-800/70 active:bg-gray-200/70 dark:active:bg-gray-800 transition-colors ${
                      isLastFullRow ? 'col-span-2 sm:col-span-1 flex sm:block items-center justify-between' : ''
                    }`}
                  >
                    {isLastFullRow ? (
                      <>
                        <span className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${metric.dotClass}`} />
                          {metric.label}
                        </span>
                        <span className={`text-xs sm:text-sm font-bold tracking-tight tabular-nums sm:block sm:mt-0.5 ${metric.valueClass}`}>
                          {metric.value}
                        </span>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-1">
                          <span className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400 truncate">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${metric.dotClass}`} />
                            <span className="truncate">{metric.label}</span>
                          </span>
                          <ChevronRight size={11} className="text-gray-400/60 group-hover:text-gray-600 dark:group-hover:text-gray-200 shrink-0 transition-colors" />
                        </div>
                        <span className={`text-xs sm:text-sm font-bold tracking-tight tabular-nums block mt-0.5 ${metric.valueClass}`}>
                          {metric.value}
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          )}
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
