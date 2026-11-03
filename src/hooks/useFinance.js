import { useState, useEffect, useMemo } from 'react';
import { getCycleId, calculateCycleInfoFromId, calculateWeeklyData, getCurrentCycleId, getPreviousCycleId, getCycleDifference, getCycleInstallmentInfo } from '../utils/dateEngine';

const STORAGE_KEY = '@financeApp:state';

export function useFinance() {
  const [state, setState] = useState(() => {
    const savedState = localStorage.getItem(STORAGE_KEY);
    if (savedState) {
      const parsed = JSON.parse(savedState);
      
      // Migration to cycleSettings
      if (parsed.monthlyIncome !== undefined && !parsed.cycleSettings) {
        const currentId = getCycleId(new Date(), parsed.closingDay);
        parsed.cycleSettings = {
          [currentId]: {
            monthlyIncome: parsed.monthlyIncome || 0,
            initialBill: parsed.initialBill || 0,
            savingsGoal: parsed.savingsGoal || 0
          }
        };
        delete parsed.monthlyIncome;
        delete parsed.initialBill;
        delete parsed.savingsGoal;
      }

      // Migração: se closingDay era global, move para o cycleSettings de cada ciclo
      if (parsed.closingDay && parsed.cycleSettings) {
        const legacyClosingDay = parsed.closingDay;
        const migratedSettings = {};
        for (const [id, settings] of Object.entries(parsed.cycleSettings)) {
          migratedSettings[id] = {
            ...settings,
            closingDay: settings.closingDay ?? legacyClosingDay
          };
        }
        parsed.cycleSettings = migratedSettings;
        delete parsed.closingDay;
      }

      return {
        ...parsed,
        initialBankBalance: parsed.initialBankBalance || 0,
        initialMealBalance: parsed.initialMealBalance || 0,
        extraIncome: parsed.extraIncome || [],
        pendingIncomes: parsed.pendingIncomes || [],
        cycleSettings: parsed.cycleSettings || {},
        installments: parsed.installments || [],
        budgetMode: parsed.budgetMode || 'equal'
      };
    }
    return {
      initialBankBalance: 0,
      initialMealBalance: 0,
      expenses: [],
      extraIncome: [],
      pendingIncomes: [],
      cycleSettings: {},
      installments: [],
      budgetMode: 'equal'
    };
  });

  const [selectedCycleId, setSelectedCycleId] = useState(() =>
    getCurrentCycleId(state.cycleSettings, new Date())
  );

  const getFallbackSettings = (cycleSettings, targetId) => {
    const sortedIds = Object.keys(cycleSettings).sort();
    const pastIds = sortedIds.filter(id => id < targetId);
    if (pastIds.length > 0) {
      const lastSettings = cycleSettings[pastIds[pastIds.length - 1]];
      return {
        monthlyIncome: lastSettings.monthlyIncome,
        initialBill: 0,
        savingsGoal: lastSettings.savingsGoal,
        closingDay: lastSettings.closingDay ?? null,
        initialBankBalance: lastSettings.initialBankBalance,
        initialMealBalance: lastSettings.initialMealBalance
      };
    }
    return { monthlyIncome: 0, initialBill: 0, savingsGoal: 0, closingDay: null, initialBankBalance: undefined, initialMealBalance: undefined };
  };

  const fallbackSettings = getFallbackSettings(state.cycleSettings, selectedCycleId);
  
  const currentSettings = useMemo(() => {
    const cycleSetting = state.cycleSettings[selectedCycleId] || {};
    return {
      monthlyIncome: cycleSetting.monthlyIncome ?? fallbackSettings.monthlyIncome ?? 0,
      initialBill: cycleSetting.initialBill ?? fallbackSettings.initialBill ?? 0,
      savingsGoal: cycleSetting.savingsGoal ?? fallbackSettings.savingsGoal ?? 0,
      closingDay: cycleSetting.closingDay ?? fallbackSettings.closingDay ?? null,
      initialBankBalance: cycleSetting.initialBankBalance ?? fallbackSettings.initialBankBalance ?? state.initialBankBalance ?? 0,
      initialMealBalance: cycleSetting.initialMealBalance ?? fallbackSettings.initialMealBalance ?? state.initialMealBalance ?? 0
    };
  }, [state.cycleSettings, selectedCycleId, fallbackSettings, state.initialBankBalance, state.initialMealBalance]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const updateMonthlyIncome = (newIncome, newInitialBill = 0, newClosingDay = null, newSavingsGoal = 0, newBankBalance = 0, newBudgetMode = 'equal', newMealBalance = 0) => {
    setState((prevState) => ({
      ...prevState,
      initialBankBalance: newBankBalance,
      initialMealBalance: newMealBalance,
      budgetMode: newBudgetMode,
      cycleSettings: {
        ...prevState.cycleSettings,
        [selectedCycleId]: {
          monthlyIncome: newIncome,
          initialBill: newInitialBill,
          savingsGoal: newSavingsGoal,
          closingDay: newClosingDay,      // closingDay salvo por ciclo
          initialBankBalance: newBankBalance,
          initialMealBalance: newMealBalance
        }
      }
    }));
  };

  const changeCycle = (direction) => {
    const [yearStr, monthStr] = selectedCycleId.split('-');
    let year = parseInt(yearStr, 10);
    let month = parseInt(monthStr, 10) + direction;
    if (month > 12) {
      month = 1;
      year++;
    } else if (month < 1) {
      month = 12;
      year--;
    }
    setSelectedCycleId(`${year}-${String(month).padStart(2, '0')}`);
  };

  // ----- DESPESAS -----

  const addExpense = (expenseData) => {
    const newItems = Array.isArray(expenseData) ? expenseData : [expenseData];
    const preparedItems = newItems.map(expense => ({
      ...expense,
      id: expense.id || crypto.randomUUID(),
      date: expense.targetDate || expense.date || new Date().toISOString(),
      source: expense.source || 'credit' // Fallback para manter retrocompatibilidade
    }));

    setState((prevState) => ({
      ...prevState,
      expenses: [...prevState.expenses, ...preparedItems]
    }));
  };

  const deleteExpense = (id) => {
    setState((prevState) => ({
      ...prevState,
      expenses: prevState.expenses.filter((expense) => expense.id !== id)
    }));
  };

  const deleteExpenseGroup = (groupId, onlyRemaining = true, currentInstallment = 1) => {
    setState((prevState) => ({
      ...prevState,
      expenses: prevState.expenses.filter((expense) => {
        if (expense.installment?.groupId === groupId) {
          return onlyRemaining ? expense.installment.current < currentInstallment : false;
        }
        return true;
      })
    }));
  };

  // ----- PARCELAMENTOS & CONTAS FIXAS MENSAIS -----

  const addInstallment = (installmentData) => {
    const newItem = {
      ...installmentData,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString()
    };
    setState((prevState) => ({
      ...prevState,
      installments: [...(prevState.installments || []), newItem]
    }));
  };

  const deleteInstallment = (id) => {
    setState((prevState) => ({
      ...prevState,
      installments: (prevState.installments || []).filter((item) => item.id !== id)
    }));
  };

  // ----- RECEITAS EXTRAS -----

  const addExtraIncome = (income) => {
    setState((prevState) => ({
      ...prevState,
      extraIncome: [
        ...prevState.extraIncome,
        {
          ...income,
          id: crypto.randomUUID(),
          date: income.targetDate || new Date().toISOString(),
          source: income.source || 'credit'
        }
      ]
    }));
  };

  const deleteExtraIncome = (id) => {
    setState((prevState) => ({
      ...prevState,
      extraIncome: prevState.extraIncome.filter((income) => income.id !== id)
    }));
  };

  // ----- DINHEIRO PENDENTE (A RECEBER) -----

  const addPendingIncome = (income) => {
    setState((prevState) => ({
      ...prevState,
      pendingIncomes: [
        ...prevState.pendingIncomes,
        {
          ...income,
          id: crypto.randomUUID(),
          date: income.date || new Date().toISOString()
        }
      ]
    }));
  };

  const deletePendingIncome = (id) => {
    setState((prevState) => ({
      ...prevState,
      pendingIncomes: prevState.pendingIncomes.filter((income) => income.id !== id)
    }));
  };

  const receivePendingIncome = (id, targetWeek, targetSource = 'credit') => {
    setState((prevState) => {
      const pendingItem = prevState.pendingIncomes.find((item) => item.id === id);
      if (!pendingItem) return prevState;

      return {
        ...prevState,
        pendingIncomes: prevState.pendingIncomes.filter((item) => item.id !== id),
        extraIncome: [
          ...prevState.extraIncome,
          {
            description: pendingItem.description,
            amount: pendingItem.amount,
            weekNumber: targetWeek,
            type: 'income',
            source: targetSource,
            id: crypto.randomUUID(),
            date: new Date().toISOString()
          }
        ]
      };
    });
  };

  // ----- MOTOR DO CICLO FINANCEIRO -----

  const prevCycleId = useMemo(() => getPreviousCycleId(selectedCycleId), [selectedCycleId]);
  const prevCycleSetting = state.cycleSettings[prevCycleId];
  const prevClosingDay = prevCycleSetting?.closingDay ?? fallbackSettings.closingDay ?? currentSettings.closingDay;

  const cycleInfo = useMemo(() => {
    // Usa o closingDay específico deste ciclo e do ciclo anterior para fazer a transição perfeita de datas
    return calculateCycleInfoFromId(selectedCycleId, currentSettings.closingDay, prevClosingDay);
  }, [selectedCycleId, currentSettings.closingDay, prevClosingDay]);

  const currentCycleExpenses = useMemo(() => {
    return state.expenses.filter(exp => {
      const expDate = new Date(exp.date);
      const expDateMidnight = new Date(expDate.getFullYear(), expDate.getMonth(), expDate.getDate());
      return expDateMidnight >= cycleInfo.start && expDateMidnight <= cycleInfo.end;
    });
  }, [state.expenses, cycleInfo]);

  const currentCycleExtraIncome = useMemo(() => {
    return state.extraIncome.filter(inc => {
      const incDate = new Date(inc.date);
      const incDateMidnight = new Date(incDate.getFullYear(), incDate.getMonth(), incDate.getDate());
      return incDateMidnight >= cycleInfo.start && incDateMidnight <= cycleInfo.end;
    });
  }, [state.extraIncome, cycleInfo]);

  // ----- PARCELAMENTOS & COMPROMISSOS FIXOS DO CICLO -----
  const installmentsWithCycleInfo = useMemo(() => {
    const list = state.installments || [];
    return list.map(inst => {
      const info = getCycleInstallmentInfo(inst, selectedCycleId);
      return {
        ...inst,
        cycleInfo: info
      };
    });
  }, [state.installments, selectedCycleId]);

  const creditCommitmentsInCycle = useMemo(() => {
    return installmentsWithCycleInfo
      .filter(inst => (inst.source || 'credit') === 'credit' && inst.cycleInfo.isActive)
      .reduce((sum, inst) => sum + (inst.cycleInfo.amount || 0), 0);
  }, [installmentsWithCycleInfo]);

  const bankCommitmentsInCycle = useMemo(() => {
    return installmentsWithCycleInfo
      .filter(inst => inst.source === 'bank' && inst.cycleInfo.isActive)
      .reduce((sum, inst) => sum + (inst.cycleInfo.amount || 0), 0);
  }, [installmentsWithCycleInfo]);

  const mealCommitmentsInCycle = useMemo(() => {
    return installmentsWithCycleInfo
      .filter(inst => inst.source === 'meal' && inst.cycleInfo.isActive)
      .reduce((sum, inst) => sum + (inst.cycleInfo.amount || 0), 0);
  }, [installmentsWithCycleInfo]);

  const totalCommittedInCycle = useMemo(() => {
    return installmentsWithCycleInfo
      .filter(inst => inst.cycleInfo.isActive)
      .reduce((sum, inst) => sum + (inst.cycleInfo.amount || 0), 0);
  }, [installmentsWithCycleInfo]);

  const totalFutureInstallmentDebt = useMemo(() => {
    return (state.installments || []).reduce((sum, inst) => {
      if (inst.isRecurring) return sum;
      const diff = getCycleDifference(inst.startCycleId, selectedCycleId);
      const paidCount = Math.max(0, Math.min(diff, inst.installmentCount));
      const remainingCount = Math.max(0, inst.installmentCount - paidCount);
      return sum + (remainingCount * inst.installmentAmount);
    }, 0);
  }, [state.installments, selectedCycleId]);

  const netMealCycleBudget = Math.max(0, (currentSettings.initialMealBalance || 0) - mealCommitmentsInCycle);

  const weeklyData = useMemo(() => {
    return calculateWeeklyData({
      monthlyIncome: currentSettings.monthlyIncome,
      initialBill: currentSettings.initialBill,
      savingsGoal: currentSettings.savingsGoal,
      budgetMode: state.budgetMode,
      currentCycleExpenses,
      currentCycleExtraIncome,
      cycleInfo,
      fixedCommitments: creditCommitmentsInCycle,
      mealBalance: netMealCycleBudget
    });
  }, [currentSettings, state.budgetMode, currentCycleExpenses, currentCycleExtraIncome, cycleInfo, creditCommitmentsInCycle, netMealCycleBudget]);

  // ----- CÁLCULOS GERAIS -----

  // Filtramos os gastos e rendimentos apenas do cartão/ciclo (ignoramos conta e vale refeição)
  const totalExpensesCredit = currentCycleExpenses
    .filter(e => e.source !== 'bank' && e.source !== 'meal')
    .reduce((acc, curr) => acc + curr.amount, 0);

  const totalExtraIncomeCredit = currentCycleExtraIncome
    .filter(i => i.source !== 'bank' && i.source !== 'meal')
    .reduce((acc, curr) => acc + curr.amount, 0);

  // totalSpent: total de saídas do ciclo do cartão (gastos avulsos + fatura passada + parcelas do cartão - receitas extras no cartão)
  const totalSpent = totalExpensesCredit + currentSettings.initialBill + creditCommitmentsInCycle - totalExtraIncomeCredit;

  // availableOverall: renda livre após abater a fatura já liquidada e os compromissos
  const rawAvailable = currentSettings.monthlyIncome - totalSpent;
  const availableOverall = rawAvailable - currentSettings.savingsGoal;

  // Economia Blindada
  const safeSavings = Math.max(0, currentSettings.savingsGoal + Math.min(0, availableOverall));
  const isSavingsCorroded = currentSettings.savingsGoal > 0 && safeSavings < currentSettings.savingsGoal;

  // ----- CÁLCULOS DA CONTA BANCÁRIA -----
  const bankExpensesSum = currentCycleExpenses
    .filter(e => e.source === 'bank')
    .reduce((acc, curr) => acc + curr.amount, 0);

  const bankIncomesSum = currentCycleExtraIncome
    .filter(i => i.source === 'bank')
    .reduce((acc, curr) => acc + curr.amount, 0);

  const currentBankBalance = currentSettings.initialBankBalance - bankExpensesSum - bankCommitmentsInCycle + bankIncomesSum;

  // ----- CÁLCULOS DO VALE REFEIÇÃO (VR) -----
  const mealExpensesSum = currentCycleExpenses
    .filter(e => e.source === 'meal')
    .reduce((acc, curr) => acc + curr.amount, 0);

  const mealIncomesSum = currentCycleExtraIncome
    .filter(i => i.source === 'meal')
    .reduce((acc, curr) => acc + curr.amount, 0);

  const currentMealBalance = currentSettings.initialMealBalance - mealExpensesSum - mealCommitmentsInCycle + mealIncomesSum;
  const totalAvailableWithMeal = availableOverall + currentMealBalance;

  return {
    monthlyIncome: currentSettings.monthlyIncome,
    initialBill: currentSettings.initialBill,
    savingsGoal: currentSettings.savingsGoal,
    closingDay: currentSettings.closingDay,
    initialBankBalance: currentSettings.initialBankBalance,
    budgetMode: state.budgetMode,
    currentBankBalance,
    initialMealBalance: currentSettings.initialMealBalance,
    currentMealBalance,
    mealExpensesSum,
    availableOverall,
    totalAvailableWithMeal,
    safeSavings,
    isSavingsCorroded,
    totalSpent,
    totalExtraIncomeSum: totalExtraIncomeCredit,
    expenses: currentCycleExpenses,
    extraIncome: currentCycleExtraIncome,
    pendingIncomes: state.pendingIncomes,
    updateMonthlyIncome,
    addExpense,
    deleteExpense,
    addExtraIncome,
    deleteExtraIncome,
    addPendingIncome,
    deletePendingIncome,
    receivePendingIncome,
    weeklyData,
    cycleInfo,
    selectedCycleId,
    changeCycle,
    cycleSettings: state.cycleSettings,
    installments: installmentsWithCycleInfo,
    activeInstallmentsCount: installmentsWithCycleInfo.filter(i => i.cycleInfo.isActive).length,
    totalCommittedInCycle,
    totalFutureInstallmentDebt,
    creditCommitmentsInCycle,
    addInstallment,
    deleteInstallment,
    deleteExpenseGroup
  };
}
