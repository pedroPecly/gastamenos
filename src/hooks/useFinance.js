import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  getCycleId,
  calculateCycleInfoFromId,
  calculateWeeklyData,
  getCurrentCycleId,
  getPreviousCycleId,
  getNextCycleId,
  getCycleDifference,
  getCycleInstallmentInfo,
  getTransactionDateForWeek,
  normalizeClosingDay
} from '../utils/dateEngine';
import {
  toCents,
  fromCents,
  roundCurrency,
  MAX_ITEM_QUANTITY,
  normalizeItemQuantity,
  resolveExpenseUnitCents
} from '../utils/money';

const STORAGE_KEY = '@financeApp:state';

const hasOwnClosingDay = (setting) =>
  Boolean(setting) && Object.prototype.hasOwnProperty.call(setting, 'closingDay');

const hasOwnInitialMeal = (setting) =>
  Boolean(setting) &&
  Object.prototype.hasOwnProperty.call(setting, 'initialMealBalance') &&
  setting.initialMealBalance !== undefined;

const resolveClosingDayForCycle = (cycleSettings, targetCycleId) => {
  const own = cycleSettings[targetCycleId];
  if (hasOwnClosingDay(own)) {
    return normalizeClosingDay(own.closingDay);
  }
  const pastIds = Object.keys(cycleSettings).sort().filter(id => id < targetCycleId);
  if (pastIds.length > 0) {
    const last = cycleSettings[pastIds[pastIds.length - 1]];
    if (hasOwnClosingDay(last)) {
      return normalizeClosingDay(last.closingDay);
    }
  }
  return null;
};

const resolvePrevClosingDayForCycle = (cycleSettings, targetCycleId, currentResolvedClosing) => {
  const prevId = getPreviousCycleId(targetCycleId);
  const pastOrPrevIds = Object.keys(cycleSettings).sort().filter(id => id <= prevId);
  if (pastOrPrevIds.length > 0) {
    const nearestPrev = cycleSettings[pastOrPrevIds[pastOrPrevIds.length - 1]];
    return hasOwnClosingDay(nearestPrev)
      ? normalizeClosingDay(nearestPrev.closingDay)
      : currentResolvedClosing;
  }
  return currentResolvedClosing;
};

const computeCycleMealFlowsCents = (cycleId, cycleSettings, expenses, extraIncome, installments) => {
  const closing = resolveClosingDayForCycle(cycleSettings, cycleId);
  const prevClosing = resolvePrevClosingDayForCycle(cycleSettings, cycleId, closing);
  const cInfo = calculateCycleInfoFromId(cycleId, closing, prevClosing);

  const mealExpCents = (expenses || [])
    .filter(exp => {
      if (exp.source !== 'meal') return false;
      const d = new Date(exp.date);
      const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      return m >= cInfo.start && m <= cInfo.end;
    })
    .reduce((acc, curr) => acc + toCents(curr.amount), 0);

  const weeklyMealIncCents = (extraIncome || [])
    .filter(inc => {
      if (inc.source !== 'meal') return false;
      const d = new Date(inc.date);
      const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      return m >= cInfo.start && m <= cInfo.end;
    })
    .reduce((acc, curr) => acc + toCents(curr.amount), 0);

  // Separa compromissos mensais (saídas) de receitas extras mensais (entradas) no VR
  let mealCommCents = 0;
  let mealMonthlyIncCents = 0;
  (installments || []).forEach(inst => {
    if (inst.source !== 'meal') return;
    const info = getCycleInstallmentInfo(inst, cycleId);
    if (!info.isActive) return;
    if (inst.direction === 'income') {
      mealMonthlyIncCents += toCents(info.amount);
    } else {
      mealCommCents += toCents(info.amount);
    }
  });

  return {
    mealExpCents,
    mealIncCents: weeklyMealIncCents + mealMonthlyIncCents,
    mealCommCents
  };
};

const resolveInitialMealBalanceForCycle = (targetCycleId, cycleSettings, expenses, extraIncome, installments) => {
  if (hasOwnInitialMeal(cycleSettings[targetCycleId])) {
    return fromCents(toCents(cycleSettings[targetCycleId].initialMealBalance));
  }

  const anchorIds = Object.keys(cycleSettings)
    .sort()
    .filter(id => id < targetCycleId && hasOwnInitialMeal(cycleSettings[id]));

  let startId;
  let startCents;

  if (anchorIds.length > 0) {
    startId = anchorIds[anchorIds.length - 1];
    startCents = toCents(cycleSettings[startId].initialMealBalance);
  } else {
    const weeklyMealIncomeCycleIds = (extraIncome || [])
      .filter(inc => inc.source === 'meal')
      .map(inc => {
        const incDate = new Date(inc.date);
        const provisionalId = getCycleId(incDate, null);
        const closing = resolveClosingDayForCycle(cycleSettings, provisionalId);
        return getCycleId(incDate, closing);
      });

    const monthlyMealIncomeCycleIds = (installments || [])
      .filter(inst => inst.source === 'meal' && inst.direction === 'income' && inst.startCycleId)
      .map(inst => inst.startCycleId);

    const mealIncomeCycleIds = [...weeklyMealIncomeCycleIds, ...monthlyMealIncomeCycleIds]
      .filter(cid => cid < targetCycleId)
      .sort();

    if (mealIncomeCycleIds.length === 0) {
      return 0;
    }
    startId = mealIncomeCycleIds[0];
    startCents = 0;
  }

  if (getCycleDifference(startId, targetCycleId) > 240) {
    return 0;
  }

  let cid = startId;
  while (cid < targetCycleId) {
    const { mealExpCents, mealIncCents, mealCommCents } = computeCycleMealFlowsCents(
      cid,
      cycleSettings,
      expenses,
      extraIncome,
      installments
    );
    const endCents = startCents - mealExpCents - mealCommCents + mealIncCents;
    cid = getNextCycleId(cid);
    if (hasOwnInitialMeal(cycleSettings[cid])) {
      startCents = toCents(cycleSettings[cid].initialMealBalance);
    } else {
      startCents = Math.max(0, endCents);
    }
  }

  return fromCents(startCents);
};

// Extrai as descrições mais frequentes e recentes do histórico para sugestões rápidas
const extractTopDescriptions = (items, limit = 5) => {
  const stats = new Map();
  (items || []).forEach((item) => {
    const label = typeof item?.description === 'string' ? item.description.trim() : '';
    if (!label) return;
    const key = label.toLocaleLowerCase('pt-BR');
    const ts = new Date(item.date || 0).getTime() || 0;
    const prev = stats.get(key);
    if (!prev) {
      stats.set(key, { label, count: 1, lastTs: ts });
    } else {
      stats.set(key, {
        label: ts >= prev.lastTs ? label : prev.label,
        count: prev.count + 1,
        lastTs: Math.max(prev.lastTs, ts)
      });
    }
  });

  return Array.from(stats.values())
    .sort((a, b) => b.count - a.count || b.lastTs - a.lastTs)
    .slice(0, limit)
    .map((entry) => entry.label);
};

export function useFinance() {
  const [state, setState] = useState(() => {
    const savedState = localStorage.getItem(STORAGE_KEY);
    if (savedState) {
      const parsed = JSON.parse(savedState);
      
      // Migração para cycleSettings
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

      // Migração: remove initialBankBalance legado de cycleSettings, propaga budgetMode por ciclo e normaliza fontes 'bank' -> 'credit'
      const legacyBudgetMode = parsed.budgetMode === 'daily' ? 'daily' : 'equal';
      const normalizedCycleSettings = {};
      for (const [id, settings] of Object.entries(parsed.cycleSettings || {})) {
        if (settings && typeof settings === 'object') {
          const rest = { ...settings };
          delete rest.initialBankBalance;
          if (!rest.budgetMode) {
            rest.budgetMode = legacyBudgetMode;
          }
          normalizedCycleSettings[id] = rest;
        }
      }
      delete parsed.initialBankBalance;

      // Migração: move initialMealBalance legado da raiz para o ciclo configurado mais antigo (evita vazamento retroativo)
      const legacyMeal = roundCurrency(parsed.initialMealBalance || 0);
      const hasAnyCycleMeal = Object.values(normalizedCycleSettings).some(s => hasOwnInitialMeal(s));
      if (legacyMeal > 0 && !hasAnyCycleMeal) {
        const sortedIds = Object.keys(normalizedCycleSettings).sort();
        const anchorId = sortedIds.length > 0 ? sortedIds[0] : getCurrentCycleId(normalizedCycleSettings, new Date());
        normalizedCycleSettings[anchorId] = {
          ...(normalizedCycleSettings[anchorId] || {}),
          initialMealBalance: legacyMeal
        };
      }
      delete parsed.initialMealBalance;

      const normalizeSource = (src) => (src === 'meal' ? 'meal' : 'credit');
      const normalizeExpenseRecord = (expense) => {
        const rawQty = normalizeItemQuantity(expense?.quantity);
        const isCountable = Boolean(expense?.isCountable) || rawQty > 1;
        const quantity = isCountable ? rawQty : 1;
        const unitCents = resolveExpenseUnitCents(expense, quantity);
        return {
          ...expense,
          source: normalizeSource(expense?.source),
          isCountable,
          quantity,
          unitAmount: fromCents(unitCents),
          amount: fromCents(unitCents * quantity)
        };
      };

      return {
        ...parsed,
        expenses: (parsed.expenses || []).map(normalizeExpenseRecord),
        extraIncome: (parsed.extraIncome || []).map(i => ({ ...i, source: normalizeSource(i.source) })),
        pendingIncomes: parsed.pendingIncomes || [],
        cycleSettings: normalizedCycleSettings,
        installments: (parsed.installments || []).map(inst => ({
          ...inst,
          source: normalizeSource(inst.source),
          direction: inst.direction === 'income' ? 'income' : 'expense'
        })),
        budgetMode: parsed.budgetMode || 'equal'
      };
    }
    return {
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

  const fallbackSettings = useMemo(() => {
    const sortedIds = Object.keys(state.cycleSettings).sort();
    const pastIds = sortedIds.filter(id => id < selectedCycleId);
    if (pastIds.length > 0) {
      const lastSettings = state.cycleSettings[pastIds[pastIds.length - 1]];
      const hasClosing = hasOwnClosingDay(lastSettings);
      return {
        monthlyIncome: lastSettings.monthlyIncome,
        initialBill: 0,
        savingsGoal: lastSettings.savingsGoal,
        hasClosingDay: hasClosing,
        closingDay: hasClosing ? normalizeClosingDay(lastSettings.closingDay) : null,
        budgetMode: lastSettings.budgetMode === 'daily' ? 'daily' : 'equal'
      };
    }
    return {
      monthlyIncome: 0,
      initialBill: 0,
      savingsGoal: 0,
      hasClosingDay: false,
      closingDay: null,
      budgetMode: undefined
    };
  }, [state.cycleSettings, selectedCycleId]);

  const resolvedInitialMealBalance = useMemo(
    () =>
      resolveInitialMealBalanceForCycle(
        selectedCycleId,
        state.cycleSettings,
        state.expenses,
        state.extraIncome,
        state.installments
      ),
    [selectedCycleId, state.cycleSettings, state.expenses, state.extraIncome, state.installments]
  );

  const currentSettings = useMemo(() => {
    const cycleSetting = state.cycleSettings[selectedCycleId] || {};
    const resolvedClosingDay = hasOwnClosingDay(cycleSetting)
      ? normalizeClosingDay(cycleSetting.closingDay)
      : (fallbackSettings.hasClosingDay ? fallbackSettings.closingDay : null);

    return {
      monthlyIncome: cycleSetting.monthlyIncome ?? fallbackSettings.monthlyIncome ?? 0,
      initialBill: cycleSetting.initialBill ?? fallbackSettings.initialBill ?? 0,
      savingsGoal: cycleSetting.savingsGoal ?? fallbackSettings.savingsGoal ?? 0,
      closingDay: resolvedClosingDay,
      budgetMode: cycleSetting.budgetMode ?? fallbackSettings.budgetMode ?? state.budgetMode ?? 'equal',
      initialMealBalance: resolvedInitialMealBalance
    };
  }, [state.cycleSettings, selectedCycleId, fallbackSettings, state.budgetMode, resolvedInitialMealBalance]);

  const prevCycleId = useMemo(() => getPreviousCycleId(selectedCycleId), [selectedCycleId]);

  const prevClosingDay = useMemo(() => {
    const pastOrPrevIds = Object.keys(state.cycleSettings).sort().filter(id => id <= prevCycleId);
    if (pastOrPrevIds.length > 0) {
      const nearestPrev = state.cycleSettings[pastOrPrevIds[pastOrPrevIds.length - 1]];
      return hasOwnClosingDay(nearestPrev)
        ? normalizeClosingDay(nearestPrev.closingDay)
        : currentSettings.closingDay;
    }
    return currentSettings.closingDay;
  }, [state.cycleSettings, prevCycleId, currentSettings.closingDay]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const updateMonthlyIncome = (newIncome, newInitialBill = 0, newClosingDay = null, newSavingsGoal = 0, newBudgetMode = 'equal', newMealBalance = 0, options = {}) => {
    const { preserveMealBalance = false } = options;
    const normalizedClosing = normalizeClosingDay(newClosingDay);
    const normalizedBudgetMode = newBudgetMode === 'daily' ? 'daily' : 'equal';
    const roundedIncome = roundCurrency(newIncome);
    const roundedInitialBill = roundCurrency(newInitialBill);
    const roundedSavingsGoal = roundCurrency(newSavingsGoal);
    const desiredCurrentMealCents = toCents(newMealBalance);

    const now = new Date();
    const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const oldTodayId = getCurrentCycleId(state.cycleSettings, now);
    const candidateInfo = calculateCycleInfoFromId(selectedCycleId, normalizedClosing, prevClosingDay, now);
    const shouldReanchor = selectedCycleId === oldTodayId && nowMidnight > candidateInfo.end;

    const buildCycleEntry = (targetCid, baseSettingsMap, expensesList, extraIncomeList, installmentsList) => {
      const tempSettings = {
        ...baseSettingsMap,
        [targetCid]: {
          ...(baseSettingsMap[targetCid] || {}),
          closingDay: normalizedClosing
        }
      };

      let initialMeal;
      if (preserveMealBalance) {
        initialMeal = resolveInitialMealBalanceForCycle(
          targetCid,
          tempSettings,
          expensesList,
          extraIncomeList,
          installmentsList
        );
      } else {
        const { mealExpCents, mealIncCents, mealCommCents } = computeCycleMealFlowsCents(
          targetCid,
          tempSettings,
          expensesList,
          extraIncomeList,
          installmentsList
        );
        const impliedInitialMealCents =
          desiredCurrentMealCents + mealExpCents + mealCommCents - mealIncCents;
        initialMeal = fromCents(impliedInitialMealCents);
      }

      return {
        monthlyIncome: roundedIncome,
        initialBill: roundedInitialBill,
        savingsGoal: roundedSavingsGoal,
        closingDay: normalizedClosing,
        budgetMode: normalizedBudgetMode,
        initialMealBalance: initialMeal
      };
    };

    if (shouldReanchor) {
      const nextId = getNextCycleId(selectedCycleId);
      const inCandidateRange = (isoDate) => {
        const d = new Date(isoDate);
        const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        return m >= candidateInfo.start && m <= candidateInfo.end;
      };
      const hasTxInOldRange =
        state.expenses.some(e => inCandidateRange(e.date)) ||
        state.extraIncome.some(i => inCandidateRange(i.date));

      setSelectedCycleId(nextId);

      setState((prevState) => {
        const nextSettings = { ...prevState.cycleSettings };
        if (!hasTxInOldRange && !prevState.cycleSettings[selectedCycleId]) {
          nextSettings[nextId] = buildCycleEntry(
            nextId,
            nextSettings,
            prevState.expenses,
            prevState.extraIncome,
            prevState.installments
          );
        } else {
          nextSettings[selectedCycleId] = buildCycleEntry(
            selectedCycleId,
            nextSettings,
            prevState.expenses,
            prevState.extraIncome,
            prevState.installments
          );
          if (!prevState.cycleSettings[nextId]) {
            nextSettings[nextId] = buildCycleEntry(
              nextId,
              nextSettings,
              prevState.expenses,
              prevState.extraIncome,
              prevState.installments
            );
          }
        }
        return {
          ...prevState,
          cycleSettings: nextSettings
        };
      });
      return;
    }

    setState((prevState) => ({
      ...prevState,
      cycleSettings: {
        ...prevState.cycleSettings,
        [selectedCycleId]: buildCycleEntry(
          selectedCycleId,
          prevState.cycleSettings,
          prevState.expenses,
          prevState.extraIncome,
          prevState.installments
        )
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

  const currentTodayCycleId = useMemo(
    () => getCurrentCycleId(state.cycleSettings, new Date()),
    [state.cycleSettings]
  );
  const isViewingCurrentCycle = selectedCycleId === currentTodayCycleId;

  const goToCurrentCycle = () => {
    setSelectedCycleId(getCurrentCycleId(state.cycleSettings, new Date()));
  };

  const goToCycle = useCallback((cycleId) => {
    if (typeof cycleId === 'string' && /^\d{4}-\d{2}$/.test(cycleId)) {
      setSelectedCycleId(cycleId);
    }
  }, []);

  const getCycleIdForDate = useCallback(
    (isoDate) => {
      if (!isoDate) return selectedCycleId;
      const parsed = new Date(isoDate);
      if (Number.isNaN(parsed.getTime())) return selectedCycleId;
      return getCurrentCycleId(state.cycleSettings, parsed);
    },
    [state.cycleSettings, selectedCycleId]
  );

  // ----- DESPESAS -----

  const addExpense = (expenseData) => {
    const newItems = Array.isArray(expenseData) ? expenseData : [expenseData];
    const nowIso = new Date().toISOString();
    const preparedItems = newItems.map(expense => {
      const rawQty = normalizeItemQuantity(expense.quantity);
      const isCountable = Boolean(expense.isCountable) || rawQty > 1;
      const quantity = isCountable ? rawQty : 1;
      const hasExplicitUnit =
        expense.unitAmount !== undefined &&
        expense.unitAmount !== null &&
        expense.unitAmount !== '' &&
        Number.isFinite(Number(expense.unitAmount)) &&
        toCents(expense.unitAmount) > 0;
      const unitCents = hasExplicitUnit
        ? toCents(expense.unitAmount)
        : (quantity === 1 ? toCents(expense.amount) : Math.round(toCents(expense.amount) / quantity));

      return {
        ...expense,
        isCountable,
        quantity,
        unitAmount: fromCents(unitCents),
        amount: fromCents(unitCents * quantity),
        id: expense.id || crypto.randomUUID(),
        date: expense.targetDate || expense.date || nowIso,
        createdAt: expense.createdAt || nowIso,
        source: expense.source === 'meal' ? 'meal' : 'credit' // Unificado para cartão/ciclo ou VR
      };
    });

    setState((prevState) => ({
      ...prevState,
      expenses: [...prevState.expenses, ...preparedItems]
    }));
  };

  const updateExpenseQuantity = useCallback((id, delta) => {
    const step = parseInt(delta, 10);
    if (!id || !Number.isInteger(step) || step === 0) return;

    setState((prevState) => {
      let changed = false;
      const nextExpenses = prevState.expenses.map((expense) => {
        if (expense.id !== id) return expense;
        const currentQty = normalizeItemQuantity(expense.quantity);
        if (!expense.isCountable && currentQty <= 1) return expense;
        const nextQty = Math.min(MAX_ITEM_QUANTITY, Math.max(1, currentQty + step));
        if (nextQty === currentQty) return expense;

        const unitCents = resolveExpenseUnitCents(expense, currentQty);
        changed = true;
        return {
          ...expense,
          isCountable: true,
          quantity: nextQty,
          unitAmount: fromCents(unitCents),
          amount: fromCents(unitCents * nextQty)
        };
      });

      return changed ? { ...prevState, expenses: nextExpenses } : prevState;
    });
  }, []);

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
      totalAmount: roundCurrency(installmentData.totalAmount),
      installmentAmount: roundCurrency(installmentData.installmentAmount),
      source: installmentData.source === 'meal' ? 'meal' : 'credit',
      direction: installmentData.direction === 'income' ? 'income' : 'expense',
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

  const updateInstallment = (id, updatedData) => {
    setState((prevState) => {
      const list = prevState.installments || [];
      const existing = list.find((item) => item.id === id);
      if (!existing) return prevState;

      const isRecurring = Boolean(updatedData.isRecurring);
      const nextStartCycleId = updatedData.startCycleId || existing.startCycleId;
      const nextInstallmentCount = isRecurring
        ? null
        : Math.max(1, parseInt(updatedData.installmentCount, 10) || 1);

      const nextItem = {
        ...existing,
        description: (updatedData.description ?? existing.description).trim(),
        direction: updatedData.direction === 'income' ? 'income' : 'expense',
        source: updatedData.source === 'meal' ? 'meal' : 'credit',
        isRecurring,
        installmentCount: nextInstallmentCount,
        totalAmount: roundCurrency(updatedData.totalAmount),
        installmentAmount: roundCurrency(updatedData.installmentAmount),
        startCycleId: nextStartCycleId
      };

      // Gerencia endCycleId com segurança ao editar recorrência ou mudar de modalidade
      if (!isRecurring) {
        delete nextItem.endCycleId;
      } else if (updatedData.endCycleId === null) {
        delete nextItem.endCycleId;
      } else if (typeof updatedData.endCycleId === 'string' && updatedData.endCycleId) {
        nextItem.endCycleId = updatedData.endCycleId;
      } else if (existing.endCycleId) {
        if (getCycleDifference(nextStartCycleId, existing.endCycleId) >= 0) {
          nextItem.endCycleId = existing.endCycleId;
        } else {
          delete nextItem.endCycleId;
        }
      }

      return {
        ...prevState,
        installments: list.map((item) => (item.id === id ? nextItem : item))
      };
    });
  };

  const restoreInstallment = (snapshot) => {
    if (!snapshot || !snapshot.id) return;
    setState((prevState) => {
      const list = prevState.installments || [];
      const exists = list.some((item) => item.id === snapshot.id);
      return {
        ...prevState,
        installments: exists
          ? list.map((item) => (item.id === snapshot.id ? snapshot : item))
          : [...list, snapshot]
      };
    });
  };

  const stopRecurringInstallment = (id, stopFromCycleId = selectedCycleId) => {
    setState((prevState) => {
      const list = prevState.installments || [];
      const target = list.find((item) => item.id === id);
      if (!target || !target.isRecurring) return prevState;

      if (getCycleDifference(target.startCycleId, stopFromCycleId) <= 0) {
        return {
          ...prevState,
          installments: list.filter((item) => item.id !== id)
        };
      }

      const endCycleId = getPreviousCycleId(stopFromCycleId);
      return {
        ...prevState,
        installments: list.map((item) =>
          item.id === id ? { ...item, endCycleId } : item
        )
      };
    });
  };

  // ----- RECEITAS EXTRAS -----

  const addExtraIncome = (income) => {
    const nowIso = new Date().toISOString();
    setState((prevState) => ({
      ...prevState,
      extraIncome: [
        ...prevState.extraIncome,
        {
          ...income,
          amount: roundCurrency(income.amount),
          id: crypto.randomUUID(),
          date: income.targetDate || nowIso,
          createdAt: income.createdAt || nowIso,
          source: income.source === 'meal' ? 'meal' : 'credit'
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
          description: (income.description || '').trim(),
          amount: roundCurrency(income.amount),
          id: crypto.randomUUID(),
          date: income.date || new Date().toISOString()
        }
      ]
    }));
  };

  const updatePendingIncome = (id, updatedData) => {
    setState((prevState) => ({
      ...prevState,
      pendingIncomes: (prevState.pendingIncomes || []).map((item) => {
        if (item.id !== id) return item;
        return {
          ...item,
          description: (updatedData.description ?? item.description).trim(),
          amount: roundCurrency(updatedData.amount),
          date: updatedData.date || item.date
        };
      })
    }));
  };

  const deletePendingIncome = (id) => {
    setState((prevState) => ({
      ...prevState,
      pendingIncomes: prevState.pendingIncomes.filter((income) => income.id !== id)
    }));
  };

  const restorePendingIncome = (snapshot) => {
    if (!snapshot || !snapshot.id) return;
    setState((prevState) => {
      const list = prevState.pendingIncomes || [];
      const exists = list.some((item) => item.id === snapshot.id);
      return {
        ...prevState,
        pendingIncomes: exists
          ? list.map((item) => (item.id === snapshot.id ? snapshot : item))
          : [...list, snapshot]
      };
    });
  };

  // ----- MOTOR DO CICLO FINANCEIRO -----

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
    const cents = installmentsWithCycleInfo
      .filter(inst => inst.direction !== 'income' && inst.source !== 'meal' && inst.cycleInfo.isActive)
      .reduce((sum, inst) => sum + toCents(inst.cycleInfo.amount), 0);
    return fromCents(cents);
  }, [installmentsWithCycleInfo]);

  const mealCommitmentsInCycle = useMemo(() => {
    const cents = installmentsWithCycleInfo
      .filter(inst => inst.direction !== 'income' && inst.source === 'meal' && inst.cycleInfo.isActive)
      .reduce((sum, inst) => sum + toCents(inst.cycleInfo.amount), 0);
    return fromCents(cents);
  }, [installmentsWithCycleInfo]);

  const totalCommittedInCycle = useMemo(() => {
    const cents = installmentsWithCycleInfo
      .filter(inst => inst.direction !== 'income' && inst.cycleInfo.isActive)
      .reduce((sum, inst) => sum + toCents(inst.cycleInfo.amount), 0);
    return fromCents(cents);
  }, [installmentsWithCycleInfo]);

  const totalFutureInstallmentDebt = useMemo(() => {
    const cents = installmentsWithCycleInfo
      .filter(inst => inst.direction !== 'income')
      .reduce((sum, inst) => sum + toCents(inst.cycleInfo.futureDebt), 0);
    return fromCents(cents);
  }, [installmentsWithCycleInfo]);

  // ----- DINHEIRO EXTRA NO MÊS (SERVIÇO INVERSO) -----
  const creditMonthlyIncomesInCycle = useMemo(() => {
    const cents = installmentsWithCycleInfo
      .filter(inst => inst.direction === 'income' && inst.source !== 'meal' && inst.cycleInfo.isActive)
      .reduce((sum, inst) => sum + toCents(inst.cycleInfo.amount), 0);
    return fromCents(cents);
  }, [installmentsWithCycleInfo]);

  const mealMonthlyIncomesInCycle = useMemo(() => {
    const cents = installmentsWithCycleInfo
      .filter(inst => inst.direction === 'income' && inst.source === 'meal' && inst.cycleInfo.isActive)
      .reduce((sum, inst) => sum + toCents(inst.cycleInfo.amount), 0);
    return fromCents(cents);
  }, [installmentsWithCycleInfo]);

  const totalMonthlyIncomeInCycle = useMemo(() => {
    const cents = installmentsWithCycleInfo
      .filter(inst => inst.direction === 'income' && inst.cycleInfo.isActive)
      .reduce((sum, inst) => sum + toCents(inst.cycleInfo.amount), 0);
    return fromCents(cents);
  }, [installmentsWithCycleInfo]);

  const totalFutureInstallmentReceivable = useMemo(() => {
    const cents = installmentsWithCycleInfo
      .filter(inst => inst.direction === 'income')
      .reduce((sum, inst) => sum + toCents(inst.cycleInfo.futureDebt), 0);
    return fromCents(cents);
  }, [installmentsWithCycleInfo]);

  const netMealCycleBudget = fromCents(
    toCents(currentSettings.initialMealBalance) +
    toCents(mealMonthlyIncomesInCycle) -
    toCents(mealCommitmentsInCycle)
  );

  const weeklyData = useMemo(() => {
    return calculateWeeklyData({
      monthlyIncome: currentSettings.monthlyIncome,
      initialBill: currentSettings.initialBill,
      savingsGoal: currentSettings.savingsGoal,
      budgetMode: currentSettings.budgetMode,
      currentCycleExpenses,
      currentCycleExtraIncome,
      cycleInfo,
      fixedCommitments: creditCommitmentsInCycle,
      monthlyExtraIncome: creditMonthlyIncomesInCycle,
      mealBalance: netMealCycleBudget
    });
  }, [
    currentSettings.monthlyIncome,
    currentSettings.initialBill,
    currentSettings.savingsGoal,
    currentSettings.budgetMode,
    currentCycleExpenses,
    currentCycleExtraIncome,
    cycleInfo,
    creditCommitmentsInCycle,
    creditMonthlyIncomesInCycle,
    netMealCycleBudget
  ]);

  const updateTransaction = (id, previousType, updatedData) => {
    const nextType = updatedData.type === 'income' ? 'income' : 'expense';
    const nextSource = updatedData.source === 'meal' ? 'meal' : 'credit';
    const nextWeekNumber = Number(updatedData.weekNumber);
    const targetWeekObj = weeklyData.find(w => w.weekNumber === nextWeekNumber);

    setState((prevState) => {
      const sourceList = previousType === 'income' ? prevState.extraIncome : prevState.expenses;
      const existing = sourceList.find(item => item.id === id);
      if (!existing) return prevState;

      // Mantém a data original quando o usuário não mudou a semana do lançamento
      const existingWeekObj = weeklyData.find(w => {
        const d = new Date(existing.date);
        const m = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        const st = new Date(w.startDateStr);
        const en = new Date(w.endDateStr);
        const stM = new Date(st.getFullYear(), st.getMonth(), st.getDate()).getTime();
        const enM = new Date(en.getFullYear(), en.getMonth(), en.getDate()).getTime();
        return m >= stM && m <= enM;
      });
      const sameWeek = existingWeekObj && existingWeekObj.weekNumber === nextWeekNumber;
      const nextDate = sameWeek
        ? existing.date
        : (targetWeekObj ? getTransactionDateForWeek(targetWeekObj) : (updatedData.targetDate || existing.date));

      let updatedItem;
      if (nextType === 'expense') {
        const nextCountable =
          updatedData.isCountable !== undefined
            ? Boolean(updatedData.isCountable)
            : Boolean(existing.isCountable) || normalizeItemQuantity(existing.quantity) > 1;
        const nextQuantity = nextCountable
          ? normalizeItemQuantity(
              updatedData.quantity !== undefined ? updatedData.quantity : existing.quantity
            )
          : 1;
        const hasExplicitUnit =
          updatedData.unitAmount !== undefined &&
          updatedData.unitAmount !== null &&
          updatedData.unitAmount !== '' &&
          Number.isFinite(Number(updatedData.unitAmount)) &&
          toCents(updatedData.unitAmount) > 0;
        const nextUnitCents = nextCountable
          ? (hasExplicitUnit
              ? toCents(updatedData.unitAmount)
              : (nextQuantity === 1 ? toCents(updatedData.amount) : Math.round(toCents(updatedData.amount) / nextQuantity)))
          : toCents(updatedData.amount);

        updatedItem = {
          ...existing,
          description: updatedData.description.trim(),
          isCountable: nextCountable,
          quantity: nextQuantity,
          unitAmount: fromCents(nextUnitCents),
          amount: fromCents(nextUnitCents * nextQuantity),
          weekNumber: nextWeekNumber || existing.weekNumber,
          type: nextType,
          source: nextSource,
          date: nextDate
        };
      } else {
        updatedItem = {
          ...existing,
          description: updatedData.description.trim(),
          amount: roundCurrency(updatedData.amount),
          weekNumber: nextWeekNumber || existing.weekNumber,
          type: nextType,
          source: nextSource,
          date: nextDate
        };
        delete updatedItem.isCountable;
        delete updatedItem.quantity;
        delete updatedItem.unitAmount;
      }

      if (previousType === nextType) {
        if (nextType === 'income') {
          return {
            ...prevState,
            extraIncome: prevState.extraIncome.map(item => (item.id === id ? updatedItem : item))
          };
        }
        return {
          ...prevState,
          expenses: prevState.expenses.map(item => (item.id === id ? updatedItem : item))
        };
      }

      if (nextType === 'income') {
        return {
          ...prevState,
          expenses: prevState.expenses.filter(item => item.id !== id),
          extraIncome: [...prevState.extraIncome, updatedItem]
        };
      }

      return {
        ...prevState,
        extraIncome: prevState.extraIncome.filter(item => item.id !== id),
        expenses: [...prevState.expenses, updatedItem]
      };
    });
  };

  const restoreTransaction = (item, isIncome) => {
    if (!item || !item.id) return;
    setState((prevState) => {
      if (isIncome) {
        if (prevState.extraIncome.some(i => i.id === item.id)) return prevState;
        return {
          ...prevState,
          extraIncome: [...prevState.extraIncome, item]
        };
      }
      if (prevState.expenses.some(e => e.id === item.id)) return prevState;
      return {
        ...prevState,
        expenses: [...prevState.expenses, item]
      };
    });
  };

  const receivePendingIncome = (id, targetWeek, targetSource = 'credit') => {
    const resolvedSource = targetSource === 'meal' ? 'meal' : 'credit';

    // Permite aplicar o dinheiro recebido no mês inteiro (diluído entre todas as semanas)
    if (targetWeek === 'month') {
      setState((prevState) => {
        const pendingItem = prevState.pendingIncomes.find((item) => item.id === id);
        if (!pendingItem) return prevState;

        const roundedAmount = roundCurrency(pendingItem.amount);
        return {
          ...prevState,
          pendingIncomes: prevState.pendingIncomes.filter((item) => item.id !== id),
          installments: [
            ...(prevState.installments || []),
            {
              description: pendingItem.description,
              direction: 'income',
              totalAmount: roundedAmount,
              installmentAmount: roundedAmount,
              installmentCount: 1,
              isRecurring: false,
              source: resolvedSource,
              startCycleId: selectedCycleId,
              id: crypto.randomUUID(),
              createdAt: new Date().toISOString()
            }
          ]
        };
      });
      return;
    }

    const targetWeekObj =
      weeklyData.find(w => w.weekNumber === Number(targetWeek)) ||
      weeklyData.find(w => w.status === 'current') ||
      weeklyData[0];
    const resolvedWeekNumber = targetWeekObj
      ? targetWeekObj.weekNumber
      : Number(targetWeek) || 1;
    const txDate = targetWeekObj
      ? getTransactionDateForWeek(targetWeekObj)
      : new Date().toISOString();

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
            amount: roundCurrency(pendingItem.amount),
            weekNumber: resolvedWeekNumber,
            type: 'income',
            source: resolvedSource,
            id: crypto.randomUUID(),
            date: txDate,
            createdAt: new Date().toISOString()
          }
        ]
      };
    });
  };

  // ----- CÁLCULOS GERAIS (EM CENTAVOS INTEIROS) -----

  // Filtramos os gastos e rendimentos apenas do cartão/ciclo (ignoramos vale refeição)
  const totalExpensesCreditCents = currentCycleExpenses
    .filter(e => e.source !== 'meal')
    .reduce((acc, curr) => acc + toCents(curr.amount), 0);

  const totalExtraIncomeCreditCents = currentCycleExtraIncome
    .filter(i => i.source !== 'meal')
    .reduce((acc, curr) => acc + toCents(curr.amount), 0);

  // totalSpent: total de saídas do ciclo do cartão (gastos avulsos + fatura passada + parcelas do cartão - receitas extras no cartão)
  const totalSpentCents =
    totalExpensesCreditCents +
    toCents(currentSettings.initialBill) +
    toCents(creditCommitmentsInCycle) -
    totalExtraIncomeCreditCents;

  // availableOverall: renda livre após abater a fatura já liquidada e os compromissos, somando dinheiro extra mensal
  const creditMonthlyIncomesCents = toCents(creditMonthlyIncomesInCycle);
  const rawAvailableCents =
    toCents(currentSettings.monthlyIncome) + creditMonthlyIncomesCents - totalSpentCents;
  const savingsGoalCents = toCents(currentSettings.savingsGoal);
  const availableOverallCents = rawAvailableCents - savingsGoalCents;

  // ----- CÁLCULOS DO VALE REFEIÇÃO (VR) -----
  const mealExpensesCents = currentCycleExpenses
    .filter(e => e.source === 'meal')
    .reduce((acc, curr) => acc + toCents(curr.amount), 0);

  const weeklyMealIncomesCents = currentCycleExtraIncome
    .filter(i => i.source === 'meal')
    .reduce((acc, curr) => acc + toCents(curr.amount), 0);

  const mealIncomesCents = weeklyMealIncomesCents + toCents(mealMonthlyIncomesInCycle);

  const mealCommitmentsCents = toCents(mealCommitmentsInCycle);
  const currentMealBalanceCents =
    toCents(currentSettings.initialMealBalance) -
    mealExpensesCents -
    mealCommitmentsCents +
    mealIncomesCents;

  const totalAvailableWithMealCents = availableOverallCents + currentMealBalanceCents;

  // Economia Blindada com fungibilidade assimétrica do VR:
  // VR positivo não protege gastos fora do benefício; VR negativo transborda para o orçamento geral.
  const effectiveCreditAvailableCents =
    availableOverallCents + Math.min(0, currentMealBalanceCents);
  const safeSavingsCents = Math.max(
    0,
    savingsGoalCents + Math.min(0, effectiveCreditAvailableCents)
  );
  const isSavingsCorroded = savingsGoalCents > 0 && safeSavingsCents < savingsGoalCents;

  const totalSpent = fromCents(totalSpentCents);
  const availableOverall = fromCents(availableOverallCents);
  const safeSavings = fromCents(safeSavingsCents);
  const mealExpensesSum = fromCents(mealExpensesCents);
  const mealIncomesSum = fromCents(mealIncomesCents);
  const currentMealBalance = fromCents(currentMealBalanceCents);
  const totalAvailableWithMeal = fromCents(totalAvailableWithMealCents);
  const totalAllExtraIncomeCents =
    totalExtraIncomeCreditCents + creditMonthlyIncomesCents + mealIncomesCents;
  const totalExtraIncomeAll = fromCents(totalAllExtraIncomeCents);
  const hasMeal =
    toCents(currentSettings.initialMealBalance) > 0 ||
    currentMealBalanceCents !== 0 ||
    mealExpensesCents > 0 ||
    mealCommitmentsCents > 0 ||
    mealIncomesCents > 0;

  const recentExpenseDescriptions = useMemo(
    () => extractTopDescriptions(state.expenses, 5),
    [state.expenses]
  );

  const recentIncomeDescriptions = useMemo(
    () => extractTopDescriptions(state.extraIncome, 5),
    [state.extraIncome]
  );

  return {
    monthlyIncome: currentSettings.monthlyIncome,
    initialBill: currentSettings.initialBill,
    savingsGoal: currentSettings.savingsGoal,
    closingDay: currentSettings.closingDay,
    budgetMode: currentSettings.budgetMode,
    hasMeal,
    recentExpenseDescriptions,
    recentIncomeDescriptions,
    initialMealBalance: currentSettings.initialMealBalance,
    currentMealBalance,
    mealExpensesSum,
    mealIncomesSum,
    mealCommitmentsInCycle,
    availableOverall,
    totalAvailableWithMeal,
    safeSavings,
    isSavingsCorroded,
    totalSpent,
    totalExtraIncomeSum: totalExtraIncomeAll,
    expenses: currentCycleExpenses,
    extraIncome: currentCycleExtraIncome,
    allExpenses: state.expenses,
    allExtraIncome: state.extraIncome,
    pendingIncomes: state.pendingIncomes,
    updateMonthlyIncome,
    addExpense,
    updateExpenseQuantity,
    deleteExpense,
    addExtraIncome,
    deleteExtraIncome,
    updateTransaction,
    restoreTransaction,
    addPendingIncome,
    updatePendingIncome,
    deletePendingIncome,
    restorePendingIncome,
    receivePendingIncome,
    weeklyData,
    cycleInfo,
    selectedCycleId,
    isViewingCurrentCycle,
    changeCycle,
    goToCurrentCycle,
    goToCycle,
    getCycleIdForDate,
    cycleSettings: state.cycleSettings,
    installments: installmentsWithCycleInfo,
    activeInstallmentsCount: installmentsWithCycleInfo.filter(i => i.cycleInfo.isActive).length,
    totalCommittedInCycle,
    totalFutureInstallmentDebt,
    creditCommitmentsInCycle,
    creditMonthlyIncomesInCycle,
    mealMonthlyIncomesInCycle,
    totalMonthlyIncomeInCycle,
    totalFutureInstallmentReceivable,
    addInstallment,
    updateInstallment,
    deleteInstallment,
    restoreInstallment,
    stopRecurringInstallment,
    deleteExpenseGroup
  };
}
