import { useState, useEffect, useMemo } from 'react';
import { Plus, ChevronDown, ChevronUp, History } from 'lucide-react';
import { useFinance } from './contexts/FinanceContext';
import { useToast } from './contexts/ToastContext';
import { useTheme } from './hooks/useTheme';
import { formatCurrency, toCents, fromCents } from './utils/money';
import { toMidnightTime } from './utils/dateEngine';
import DashboardHeader from './components/DashboardHeader';
import WeeklyCard from './components/WeeklyCard';
import InitialSetupModal from './components/InitialSetupModal';
import AddExpenseModal from './components/AddExpenseModal';
import PendingIncomesModal from './components/PendingIncomesModal';
import InstallmentsModal from './components/InstallmentsModal';
import SearchModal from './components/SearchModal';

function App() {
  const {
    monthlyIncome,
    weeklyData,
    selectedCycleId,
    goToCycle,
    addExpense,
    addExtraIncome,
    updateTransaction
  } = useFinance();
  const { showToast } = useToast();
  const { theme, toggleTheme } = useTheme();

  const [isIncomeModalOpen, setIsIncomeModalOpen] = useState(monthlyIncome === 0);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [preselectedWeek, setPreselectedWeek] = useState(null);
  const [isPendingModalOpen, setIsPendingModalOpen] = useState(false);
  const [focusedPendingId, setFocusedPendingId] = useState(null);
  const [isInstallmentsModalOpen, setIsInstallmentsModalOpen] = useState(false);
  const [focusedInstallmentId, setFocusedInstallmentId] = useState(null);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [expandedWeek, setExpandedWeek] = useState(null);
  const [showPassedWeeks, setShowPassedWeeks] = useState(false);
  const [jumpTarget, setJumpTarget] = useState(null); // { cycleId, txDate, fallbackWeekNumber }

  // Atalho global de teclado (Ctrl+K / Cmd+K ou "/" fora de campos de texto) para abrir a busca
  useEffect(() => {
    const anyModalOpen =
      isIncomeModalOpen ||
      isExpenseModalOpen ||
      isPendingModalOpen ||
      isInstallmentsModalOpen ||
      isSearchModalOpen;

    const handleKeyDown = (e) => {
      if (anyModalOpen) return;
      const tag = document.activeElement?.tagName;
      const isEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        document.activeElement?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchModalOpen(true);
        return;
      }

      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditable) {
        e.preventDefault();
        setIsSearchModalOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isIncomeModalOpen,
    isExpenseModalOpen,
    isPendingModalOpen,
    isInstallmentsModalOpen,
    isSearchModalOpen
  ]);

  // Resolve a semana de destino quando o usuário salta a partir da busca global
  const resolvedJumpWeek = useMemo(() => {
    if (!jumpTarget || jumpTarget.cycleId !== selectedCycleId) return null;
    if (jumpTarget.txDate) {
      const txTime = toMidnightTime(jumpTarget.txDate);
      const matched = weeklyData.find((w) => {
        const st = toMidnightTime(w.startDateStr);
        const en = toMidnightTime(w.endDateStr);
        return txTime >= st && txTime <= en;
      });
      if (matched) return matched;
    }
    if (jumpTarget.fallbackWeekNumber) {
      return weeklyData.find((w) => w.weekNumber === jumpTarget.fallbackWeekNumber) || null;
    }
    return null;
  }, [jumpTarget, selectedCycleId, weeklyData]);

  const effectiveExpandedWeek = expandedWeek ?? resolvedJumpWeek?.weekNumber ?? null;
  const effectiveShowPassedWeeks =
    showPassedWeeks || resolvedJumpWeek?.status === 'passed';

  const toggleWeek = (weekNumber) => {
    if (resolvedJumpWeek?.status === 'passed') {
      setShowPassedWeeks(true);
    }
    setJumpTarget(null);
    setExpandedWeek(effectiveExpandedWeek === weekNumber ? null : weekNumber);
  };

  const handleTogglePassedWeeks = () => {
    const nextState = !effectiveShowPassedWeeks;
    setJumpTarget(null);
    setShowPassedWeeks(nextState);
  };

  const handleNavigateFromSearchTransaction = ({ rawItem, cycleId, isIncome, mode }) => {
    if (cycleId && cycleId !== selectedCycleId) {
      goToCycle(cycleId);
    }

    if (mode === 'edit') {
      setJumpTarget(null);
      setEditingTransaction({ transaction: rawItem, isIncome });
      setPreselectedWeek(null);
      setIsExpenseModalOpen(true);
      return;
    }

    setExpandedWeek(null);
    setJumpTarget({
      cycleId: cycleId || selectedCycleId,
      txDate: rawItem.date,
      fallbackWeekNumber: rawItem.weekNumber || null
    });
  };

  const handleNavigateFromSearchInstallment = (installmentId) => {
    setFocusedInstallmentId(installmentId);
    setIsInstallmentsModalOpen(true);
  };

  const handleNavigateFromSearchPending = (pendingId) => {
    setFocusedPendingId(pendingId);
    setIsPendingModalOpen(true);
  };

  const handleOpenNewTransaction = () => {
    setEditingTransaction(null);
    setPreselectedWeek(null);
    setIsExpenseModalOpen(true);
  };

  const handleQuickAddWeek = (weekNumber) => {
    setEditingTransaction(null);
    setPreselectedWeek(weekNumber);
    setIsExpenseModalOpen(true);
  };

  const handleEditTransaction = (transaction, isIncome) => {
    setEditingTransaction({ transaction, isIncome });
    setPreselectedWeek(null);
    setIsExpenseModalOpen(true);
  };

  const handleCloseExpenseModal = () => {
    setIsExpenseModalOpen(false);
    setEditingTransaction(null);
    setPreselectedWeek(null);
  };

  const handleTransactionSave = (transaction) => {
    if (editingTransaction?.transaction) {
      updateTransaction(
        editingTransaction.transaction.id,
        editingTransaction.isIncome ? 'income' : 'expense',
        transaction
      );
      showToast({ message: 'Lançamento atualizado!', type: 'success', duration: 2500 });
      return;
    }

    if (transaction.type === 'income') {
      addExtraIncome(transaction);
    } else {
      addExpense(transaction);
    }
  };

  // Prioriza semanas ativas no topo e recolhe semanas encerradas quando há semana atual/futura
  const passedWeeks = weeklyData.filter(w => w.status === 'passed');
  const activeWeeks = weeklyData.filter(w => w.status !== 'passed');
  const shouldCollapsePassed = passedWeeks.length > 0 && activeWeeks.length > 0;
  const primaryWeeks = shouldCollapsePassed ? activeWeeks : weeklyData;

  const passedTotalSpent = fromCents(
    passedWeeks.reduce((acc, w) => acc + toCents(w.totalSpent), 0)
  );
  const passedTotalExtraIncome = fromCents(
    passedWeeks.reduce((acc, w) => acc + toCents(w.totalExtraIncome), 0)
  );

  return (
    <div className="min-h-screen bg-[#F2F2F7] dark:bg-gray-950 font-sans transition-colors duration-300 relative">
      <div className="max-w-5xl mx-auto pb-28">
        
        <DashboardHeader 
          onOpenSettings={() => setIsIncomeModalOpen(true)} 
          onOpenPending={() => {
            setFocusedPendingId(null);
            setIsPendingModalOpen(true);
          }}
          onOpenInstallments={() => {
            setFocusedInstallmentId(null);
            setIsInstallmentsModalOpen(true);
          }}
          onOpenSearch={() => setIsSearchModalOpen(true)}
        />

        <main className="px-5 py-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">
            {primaryWeeks.map((week) => (
              <div key={week.weekNumber} className="flex h-fit">
                <WeeklyCard 
                  week={week} 
                  isExpanded={effectiveExpandedWeek === week.weekNumber}
                  toggleWeek={toggleWeek}
                  onEditTransaction={handleEditTransaction}
                  onQuickAdd={handleQuickAddWeek}
                />
              </div>
            ))}
          </div>

          {shouldCollapsePassed && (
            <section className="space-y-4">
              <button
                type="button"
                onClick={handleTogglePassedWeeks}
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-white/70 dark:bg-gray-900/70 hover:bg-white dark:hover:bg-gray-900 border border-gray-200/80 dark:border-gray-800 text-left transition-all active:scale-[0.99]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 shrink-0">
                    <History size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-700 dark:text-gray-200 leading-tight">
                      {passedWeeks.length} {passedWeeks.length === 1 ? 'semana encerrada' : 'semanas encerradas'}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                      Gasto: <strong className="text-gray-700 dark:text-gray-200">{formatCurrency(passedTotalSpent)}</strong>
                      {toCents(passedTotalExtraIncome) > 0 && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {' '}• +{formatCurrency(passedTotalExtraIncome)} extra
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <span className="text-gray-400 dark:text-gray-500 shrink-0">
                  {effectiveShowPassedWeeks ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </span>
              </button>

              {effectiveShowPassedWeeks && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
                  {passedWeeks.map((week) => (
                    <div key={week.weekNumber} className="flex h-fit">
                      <WeeklyCard 
                        week={week} 
                        isExpanded={effectiveExpandedWeek === week.weekNumber}
                        toggleWeek={toggleWeek}
                        onEditTransaction={handleEditTransaction}
                        onQuickAdd={handleQuickAddWeek}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </main>

        {/* Botão de Ação Flutuante */}
        <button 
          type="button"
          onClick={handleOpenNewTransaction}
          className="fixed bottom-8 right-6 md:right-12 xl:right-auto xl:left-[calc(50%+400px)] z-10 p-4 bg-blue-600 text-white rounded-full shadow-[0_8px_16px_rgba(37,99,235,0.4)] hover:bg-blue-700 hover:scale-105 active:scale-95 transition-all duration-200 flex items-center justify-center"
          aria-label="Adicionar despesa ou receita extra"
        >
          <Plus size={32} strokeWidth={2.5} />
        </button>

        {/* Modais */}
        <InitialSetupModal 
          key={`setup-${isIncomeModalOpen ? 'open' : 'closed'}`}
          isOpen={isIncomeModalOpen} 
          onClose={() => setIsIncomeModalOpen(false)} 
          theme={theme}
          toggleTheme={toggleTheme}
        />

        <AddExpenseModal
          key={`expense-${isExpenseModalOpen ? 'open' : 'closed'}-${selectedCycleId}-${editingTransaction?.transaction?.id || 'new'}-${preselectedWeek || 'auto'}`}
          isOpen={isExpenseModalOpen}
          onClose={handleCloseExpenseModal}
          onSave={handleTransactionSave}
          weeklyData={weeklyData}
          editingTransaction={editingTransaction}
          initialWeek={preselectedWeek}
        />

        <PendingIncomesModal
          key={`pending-${isPendingModalOpen ? 'open' : 'closed'}-${focusedPendingId || 'default'}`}
          isOpen={isPendingModalOpen}
          onClose={() => {
            setIsPendingModalOpen(false);
            setFocusedPendingId(null);
          }}
          initialFocusId={focusedPendingId}
        />

        <InstallmentsModal
          key={`installments-${isInstallmentsModalOpen ? 'open' : 'closed'}-${focusedInstallmentId || 'default'}`}
          isOpen={isInstallmentsModalOpen}
          onClose={() => {
            setIsInstallmentsModalOpen(false);
            setFocusedInstallmentId(null);
          }}
          initialFocusId={focusedInstallmentId}
        />

        <SearchModal
          isOpen={isSearchModalOpen}
          onClose={() => setIsSearchModalOpen(false)}
          onNavigateToTransaction={handleNavigateFromSearchTransaction}
          onNavigateToInstallment={handleNavigateFromSearchInstallment}
          onNavigateToPending={handleNavigateFromSearchPending}
        />
      </div>
    </div>
  );
}

export default App;
