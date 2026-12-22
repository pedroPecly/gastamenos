import { useState } from 'react';
import { Plus, ChevronDown, ChevronUp, History } from 'lucide-react';
import { useFinance } from './contexts/FinanceContext';
import { useToast } from './contexts/ToastContext';
import { useTheme } from './hooks/useTheme';
import { formatCurrency, toCents, fromCents } from './utils/money';
import DashboardHeader from './components/DashboardHeader';
import WeeklyCard from './components/WeeklyCard';
import InitialSetupModal from './components/InitialSetupModal';
import AddExpenseModal from './components/AddExpenseModal';
import PendingIncomesModal from './components/PendingIncomesModal';
import InstallmentsModal from './components/InstallmentsModal';

function App() {
  const { monthlyIncome, weeklyData, addExpense, addExtraIncome, updateTransaction } = useFinance();
  const { showToast } = useToast();
  const { theme, toggleTheme } = useTheme();

  const [isIncomeModalOpen, setIsIncomeModalOpen] = useState(monthlyIncome === 0);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [preselectedWeek, setPreselectedWeek] = useState(null);
  const [isPendingModalOpen, setIsPendingModalOpen] = useState(false);
  const [isInstallmentsModalOpen, setIsInstallmentsModalOpen] = useState(false);
  const [expandedWeek, setExpandedWeek] = useState(null);
  const [showPassedWeeks, setShowPassedWeeks] = useState(false);

  const toggleWeek = (weekNumber) => {
    setExpandedWeek(expandedWeek === weekNumber ? null : weekNumber);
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
          onOpenPending={() => setIsPendingModalOpen(true)}
          onOpenInstallments={() => setIsInstallmentsModalOpen(true)}
        />

        <main className="px-5 py-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">
            {primaryWeeks.map((week) => (
              <div key={week.weekNumber} className="flex h-fit">
                <WeeklyCard 
                  week={week} 
                  isExpanded={expandedWeek === week.weekNumber}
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
                onClick={() => setShowPassedWeeks(prev => !prev)}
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
                  {showPassedWeeks ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </span>
              </button>

              {showPassedWeeks && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
                  {passedWeeks.map((week) => (
                    <div key={week.weekNumber} className="flex h-fit">
                      <WeeklyCard 
                        week={week} 
                        isExpanded={expandedWeek === week.weekNumber}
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
          key={isIncomeModalOpen ? 'open' : 'closed'}
          isOpen={isIncomeModalOpen} 
          onClose={() => setIsIncomeModalOpen(false)} 
          theme={theme}
          toggleTheme={toggleTheme}
        />

        <AddExpenseModal
          key={`${isExpenseModalOpen ? 'open' : 'closed'}-${editingTransaction?.transaction?.id || 'new'}-${preselectedWeek || 'auto'}`}
          isOpen={isExpenseModalOpen}
          onClose={handleCloseExpenseModal}
          onSave={handleTransactionSave}
          weeklyData={weeklyData}
          editingTransaction={editingTransaction}
          initialWeek={preselectedWeek}
        />

        <PendingIncomesModal
          isOpen={isPendingModalOpen}
          onClose={() => setIsPendingModalOpen(false)}
        />

        <InstallmentsModal
          isOpen={isInstallmentsModalOpen}
          onClose={() => setIsInstallmentsModalOpen(false)}
        />
      </div>
    </div>
  );
}

export default App;
