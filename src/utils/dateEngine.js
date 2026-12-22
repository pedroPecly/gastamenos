import { toCents, fromCents, roundCurrency, allocateCents } from './money.js';

export const normalizeClosingDay = (closingDayInput) => {
  if (closingDayInput === null || closingDayInput === undefined || closingDayInput === '') {
    return null;
  }
  const n = parseInt(closingDayInput, 10);
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
};

export const getCycleId = (date, closingDayStr) => {
  const closingDay = normalizeClosingDay(closingDayStr);
  if (!closingDay || closingDay === 1) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }
  let month = date.getMonth();
  let year = date.getFullYear();
  if (date.getDate() >= closingDay) {
    month++;
    if (month > 11) {
      month = 0;
      year++;
    }
  }
  return `${year}-${String(month + 1).padStart(2, '0')}`;
};

export const getPreviousCycleId = (cycleId) => {
  const [yearStr, monthStr] = cycleId.split('-');
  let year = parseInt(yearStr, 10);
  let month = parseInt(monthStr, 10) - 1;
  if (month < 1) {
    month = 12;
    year--;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
};

export const getNextCycleId = (cycleId) => {
  const [yearStr, monthStr] = cycleId.split('-');
  let year = parseInt(yearStr, 10);
  let month = parseInt(monthStr, 10) + 1;
  if (month > 12) {
    month = 1;
    year++;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
};

export const calculateCycleInfoFromId = (
  cycleId,
  closingDayStr,
  prevClosingDayStr = undefined,
  todayDate = new Date()
) => {
  const closingDay = normalizeClosingDay(closingDayStr);
  let effectivePrevClosingDay = closingDay;
  let today = todayDate;

  if (prevClosingDayStr instanceof Date) {
    today = prevClosingDayStr;
  } else if (prevClosingDayStr !== undefined) {
    effectivePrevClosingDay = normalizeClosingDay(prevClosingDayStr);
  }

  const todayNormalized = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const [yearStr, monthStr] = cycleId.split('-');
  const refYear = parseInt(yearStr, 10);
  const refMonth = parseInt(monthStr, 10) - 1; // Índice baseado em zero (0 a 11)

  const getCycleEndDate = (y, m, c) => {
    if (!c || c === 1) {
      return new Date(y, m + 1, 0);
    }
    const lastDayOfMonth = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(c - 1, lastDayOfMonth));
  };

  const end = getCycleEndDate(refYear, refMonth, closingDay);

  let startMonth = refMonth - 1;
  let startYear = refYear;
  if (startMonth < 0) {
    startMonth = 11;
    startYear--;
  }

  const prevEnd = getCycleEndDate(startYear, startMonth, effectivePrevClosingDay);
  let start = new Date(prevEnd);
  start.setDate(start.getDate() + 1);

  if (start > end) {
    start = new Date(end);
  }

  const daysInCycle = Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1;

  const remainingDays = todayNormalized > end
    ? 0
    : todayNormalized < start
      ? daysInCycle
      : Math.round((end - todayNormalized) / (1000 * 60 * 60 * 24)) + 1;

  const formatter = new Intl.DateTimeFormat('pt-BR', { month: 'long' });
  const referenceMonthName = formatter.format(end);

  return {
    start,
    end,
    daysInCycle,
    remainingDays,
    referenceMonthName: referenceMonthName.charAt(0).toUpperCase() + referenceMonthName.slice(1),
    referenceYear: end.getFullYear(),
    today: todayNormalized
  };
};

export const getCurrentCycleId = (cycleSettings = {}, date = new Date()) => {
  const dateMidnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const sortedIds = Object.keys(cycleSettings).sort();
  const hasOwnClosing = (obj) =>
    Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, 'closingDay');

  for (const id of sortedIds) {
    const prevId = getPreviousCycleId(id);
    const prevSetting = cycleSettings[prevId];
    const curSetting = cycleSettings[id];
    const prevClosing = hasOwnClosing(prevSetting)
      ? normalizeClosingDay(prevSetting.closingDay)
      : (hasOwnClosing(curSetting) ? normalizeClosingDay(curSetting.closingDay) : null);
    const info = calculateCycleInfoFromId(id, curSetting?.closingDay, prevClosing, dateMidnight);
    if (dateMidnight >= info.start && dateMidnight <= info.end) {
      return id;
    }
  }

  if (sortedIds.length > 0) {
    const lastId = sortedIds[sortedIds.length - 1];
    const lastSettings = cycleSettings[lastId];
    const lastClosing = hasOwnClosing(lastSettings) ? normalizeClosingDay(lastSettings.closingDay) : null;
    const nextId = getNextCycleId(lastId);
    const nextInfo = calculateCycleInfoFromId(nextId, lastClosing, lastClosing, dateMidnight);
    if (dateMidnight >= nextInfo.start && dateMidnight <= nextInfo.end) {
      return nextId;
    }
    return getCycleId(date, lastClosing);
  }

  return getCycleId(date, null);
};

export const toMidnightTime = (isoDate) => {
  const d = new Date(isoDate);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

export const getTransactionDateForWeek = (week, now = new Date()) => {
  if (!week || !week.startDateStr || !week.endDateStr) {
    return now.toISOString();
  }
  const start = new Date(week.startDateStr);
  const end = new Date(week.endDateStr);
  const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startMidnight = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const endMidnight = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime();

  if (nowMidnight >= startMidnight && nowMidnight <= endMidnight) {
    return now.toISOString();
  }
  return new Date(start.getFullYear(), start.getMonth(), start.getDate(), 12, 0, 0).toISOString();
};

export const calculateWeeklyData = ({
  monthlyIncome,
  initialBill,
  savingsGoal,
  budgetMode = 'equal',
  currentCycleExpenses,
  currentCycleExtraIncome,
  cycleInfo,
  fixedCommitments = 0,
  monthlyExtraIncome = 0,
  mealBalance = 0
}) => {
  const weeks = [];
  let currentStart = new Date(cycleInfo.start);
  let weekNum = 1;
  const { end, today } = cycleInfo;
  const todayTime = today.getTime();

  while (currentStart <= end) {
    let currentEnd = new Date(currentStart);
    currentEnd.setDate(currentEnd.getDate() + 6);
    if (currentEnd > end) {
      currentEnd = new Date(end);
    }

    const daysInWeek = Math.round((currentEnd - currentStart) / (1000 * 60 * 60 * 24)) + 1;
    const startT = currentStart.getTime();
    const endT = currentEnd.getTime();

    let status = 'future';
    if (todayTime > endT) {
      status = 'passed';
    } else if (todayTime >= startT && todayTime <= endT) {
      status = 'current';
    }

    let activeDays = 0;
    if (status === 'current') {
      activeDays = Math.round((currentEnd - today) / (1000 * 60 * 60 * 24)) + 1;
    } else if (status === 'future') {
      activeDays = daysInWeek;
    }

    const formatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' });
    const fmtStart = formatter.format(currentStart).replace('.', '');
    const fmtEnd = formatter.format(currentEnd).replace('.', '');

    weeks.push({
      weekNumber: weekNum,
      startDateStr: currentStart.toISOString(),
      endDateStr: currentEnd.toISOString(),
      label: `${fmtStart} a ${fmtEnd}`,
      daysInWeek,
      status,
      activeDays,
      baseBudgetCents: 0,
      passedAdjustmentCents: 0,
      cascadeAdjustmentCents: 0,
      budgetCents: 0,
      balanceCents: 0,
      expensesList: [],
      spentCents: 0,
      extraIncomeList: [],
      extraIncomeCents: 0
    });

    currentStart = new Date(currentEnd);
    currentStart.setDate(currentStart.getDate() + 1);
    weekNum++;
  }

  // --- LÓGICA DE FUSÃO DE MINISSEMANAS ---
  if (budgetMode === 'equal' && weeks.length > 1) {
    const lastWeek = weeks[weeks.length - 1];
    if (lastWeek.daysInWeek <= 3) {
      const prevWeek = weeks[weeks.length - 2];
      
      prevWeek.endDateStr = lastWeek.endDateStr;
      
      const prevStart = new Date(prevWeek.startDateStr);
      const newEnd = new Date(prevWeek.endDateStr);
      const formatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' });
      const fmtStart = formatter.format(prevStart).replace('.', '');
      const fmtEnd = formatter.format(newEnd).replace('.', '');
      
      prevWeek.label = `${fmtStart} a ${fmtEnd}`;
      prevWeek.daysInWeek += lastWeek.daysInWeek;
      
      const startT = prevStart.getTime();
      const endT = newEnd.getTime();
      
      if (todayTime > endT) {
        prevWeek.status = 'passed';
      } else if (todayTime >= startT && todayTime <= endT) {
        prevWeek.status = 'current';
      } else {
        prevWeek.status = 'future';
      }
      
      if (prevWeek.status === 'current') {
        prevWeek.activeDays = Math.round((newEnd - today) / (1000 * 60 * 60 * 24)) + 1;
      } else if (prevWeek.status === 'future') {
        prevWeek.activeDays = prevWeek.daysInWeek;
      } else {
        prevWeek.activeDays = 0;
      }
      
      weeks.pop();
    }
  }
  // ------------------------------

  const findWeek = (isoDate) => {
    const t = toMidnightTime(isoDate);
    return weeks.find(w => {
      const st = toMidnightTime(w.startDateStr);
      const en = toMidnightTime(w.endDateStr);
      return t >= st && t <= en;
    });
  };

  currentCycleExpenses.forEach(expense => {
    const week = findWeek(expense.date);
    if (week) {
      week.expensesList.push(expense);
      week.spentCents += toCents(expense.amount);
    }
  });

  currentCycleExtraIncome.forEach(income => {
    const week = findWeek(income.date);
    if (week) {
      week.extraIncomeList.push(income);
      week.extraIncomeCents += toCents(income.amount);
    }
  });

  // Etapa A: Orçamentos semanais base em centavos inteiros
  const baseAvailableCents =
    toCents(monthlyIncome) +
    toCents(monthlyExtraIncome) -
    toCents(initialBill) -
    toCents(savingsGoal) -
    toCents(fixedCommitments) +
    toCents(mealBalance);

  const baseWeights = budgetMode === 'daily' ? weeks.map(w => w.daysInWeek) : weeks.map(() => 1);
  const baseBudgets = allocateCents(baseAvailableCents, baseWeights);

  weeks.forEach((week, i) => {
    week.baseBudgetCents = baseBudgets[i];
    week.budgetCents = baseBudgets[i];
    week.balanceCents = week.budgetCents - week.spentCents + week.extraIncomeCents;
  });

  // Etapa B: Redistribui o saldo líquido das semanas encerradas entre as semanas ativas (sem multiplicação em cascata)
  const passedNetCents = weeks
    .filter(w => w.status === 'passed')
    .reduce((acc, w) => acc + w.balanceCents, 0);

  const activeWeeks = weeks.filter(w => w.status !== 'passed');
  if (passedNetCents !== 0 && activeWeeks.length > 0) {
    const activeWeights =
      budgetMode === 'daily' ? activeWeeks.map(w => w.daysInWeek) : activeWeeks.map(() => 1);
    const adjustments = allocateCents(passedNetCents, activeWeights);

    activeWeeks.forEach((week, i) => {
      week.passedAdjustmentCents += adjustments[i];
      week.budgetCents += adjustments[i];
      week.balanceCents = week.budgetCents - week.spentCents + week.extraIncomeCents;
    });
  }

  // Etapa C: Propaga em tempo real o déficit da semana atual para as semanas futuras (uma única vez, sem efeito escada)
  const currentWeek = weeks.find(w => w.status === 'current');
  const futureWeeks = weeks.filter(w => w.status === 'future');

  if (currentWeek && currentWeek.balanceCents < 0 && futureWeeks.length > 0) {
    const futureWeights =
      budgetMode === 'daily' ? futureWeeks.map(w => w.daysInWeek) : futureWeeks.map(() => 1);
    const deficitShares = allocateCents(currentWeek.balanceCents, futureWeights);

    futureWeeks.forEach((week, i) => {
      week.cascadeAdjustmentCents += deficitShares[i];
      week.budgetCents += deficitShares[i];
      week.balanceCents = week.budgetCents - week.spentCents + week.extraIncomeCents;
    });
  }

  return weeks.map(w => ({
    weekNumber: w.weekNumber,
    startDateStr: w.startDateStr,
    endDateStr: w.endDateStr,
    label: w.label,
    daysInWeek: w.daysInWeek,
    status: w.status,
    activeDays: w.activeDays,
    baseBudget: fromCents(w.baseBudgetCents),
    passedAdjustment: fromCents(w.passedAdjustmentCents),
    cascadeAdjustment: fromCents(w.cascadeAdjustmentCents),
    adjustment: fromCents(w.passedAdjustmentCents + w.cascadeAdjustmentCents),
    budget: fromCents(w.budgetCents),
    balance: fromCents(w.balanceCents),
    expensesList: w.expensesList,
    totalSpent: fromCents(w.spentCents),
    extraIncomeList: w.extraIncomeList,
    totalExtraIncome: fromCents(w.extraIncomeCents)
  }));
};

export const getCycleDifference = (startCycleId, targetCycleId) => {
  const [startYear, startMonth] = startCycleId.split('-').map(Number);
  const [targetYear, targetMonth] = targetCycleId.split('-').map(Number);
  return (targetYear - startYear) * 12 + (targetMonth - startMonth);
};

export const formatCycleId = (cycleId, format = 'long') => {
  if (!cycleId) return '';
  const [yearStr, monthStr] = cycleId.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const date = new Date(year, month - 1, 15);
  const monthName = new Intl.DateTimeFormat('pt-BR', { month: format === 'short' ? 'short' : 'long' }).format(date);
  const cleanMonth = monthName.replace('.', '');
  const capitalized = cleanMonth.charAt(0).toUpperCase() + cleanMonth.slice(1);
  return format === 'short' ? capitalized + '/' + year.toString().slice(2) : capitalized + '/' + year;
};

export const getEndCycleId = (startCycleId, installmentCount) => {
  if (!startCycleId || !installmentCount) return null;
  const [yearStr, monthStr] = startCycleId.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const totalMonths = (year * 12 + (month - 1)) + (installmentCount - 1);
  const endYear = Math.floor(totalMonths / 12);
  const endMonth = (totalMonths % 12) + 1;
  return endYear + '-' + String(endMonth).padStart(2, '0');
};

export const getInstallmentScheduleCents = (totalAmount, installmentCount) => {
  const count = Math.max(1, parseInt(installmentCount, 10) || 1);
  const totalCents = toCents(totalAmount);
  return allocateCents(totalCents, Array(count).fill(1));
};

export const getCycleInstallmentInfo = (installment, targetCycleId) => {
  const diff = getCycleDifference(installment.startCycleId, targetCycleId);
  const startCycleFormatted = formatCycleId(installment.startCycleId);

  if (installment.isRecurring) {
    const hasEnd = Boolean(installment.endCycleId);
    const endCycleId = hasEnd ? installment.endCycleId : null;
    const endCycleFormatted = hasEnd ? formatCycleId(endCycleId) : 'Recorrente';
    const totalActiveMonths = hasEnd
      ? Math.max(1, getCycleDifference(installment.startCycleId, endCycleId) + 1)
      : null;

    if (diff < 0) {
      return {
        status: 'future',
        current: 0,
        total: totalActiveMonths,
        isActive: false,
        isPaid: false,
        isEndedRecurring: hasEnd,
        amount: 0,
        futureDebt: 0,
        startCycleId: installment.startCycleId,
        startCycleFormatted,
        endCycleId,
        endCycleFormatted,
        monthsUntilStart: Math.abs(diff),
        remainingAfterThisCycle: totalActiveMonths
      };
    }

    if (hasEnd && getCycleDifference(endCycleId, targetCycleId) > 0) {
      return {
        status: 'paid',
        current: totalActiveMonths,
        total: totalActiveMonths,
        isActive: false,
        isPaid: true,
        isEndedRecurring: true,
        amount: 0,
        futureDebt: 0,
        startCycleId: installment.startCycleId,
        startCycleFormatted,
        endCycleId,
        endCycleFormatted,
        remainingAfterThisCycle: 0
      };
    }

    return {
      status: 'active',
      current: diff + 1,
      total: totalActiveMonths,
      isActive: true,
      isPaid: false,
      isEndedRecurring: hasEnd,
      amount: roundCurrency(installment.installmentAmount),
      futureDebt: 0,
      startCycleId: installment.startCycleId,
      startCycleFormatted,
      endCycleId,
      endCycleFormatted,
      remainingAfterThisCycle: hasEnd ? getCycleDifference(targetCycleId, endCycleId) : null,
      isLastInstallment: hasEnd ? targetCycleId === endCycleId : false
    };
  }

  const count = Math.max(1, parseInt(installment.installmentCount, 10) || 1);
  const scheduleCents = getInstallmentScheduleCents(installment.totalAmount, count);
  const totalCents = toCents(installment.totalAmount);
  const endCycleId = getEndCycleId(installment.startCycleId, count);
  const endCycleFormatted = endCycleId ? formatCycleId(endCycleId) : '';

  if (diff < 0) {
    return {
      status: 'future',
      current: 0,
      total: count,
      isActive: false,
      isPaid: false,
      amount: 0,
      futureDebt: fromCents(totalCents),
      startCycleId: installment.startCycleId,
      startCycleFormatted,
      endCycleId,
      endCycleFormatted,
      monthsUntilStart: Math.abs(diff),
      remainingAfterThisCycle: count
    };
  }

  if (diff < count) {
    const currentAmountCents = scheduleCents[diff];
    const futureDebtCents = scheduleCents.slice(diff + 1).reduce((acc, c) => acc + c, 0);

    return {
      status: 'active',
      current: diff + 1,
      total: count,
      isActive: true,
      isPaid: false,
      amount: fromCents(currentAmountCents),
      futureDebt: fromCents(futureDebtCents),
      startCycleId: installment.startCycleId,
      startCycleFormatted,
      endCycleId,
      endCycleFormatted,
      remainingAfterThisCycle: count - (diff + 1),
      isLastInstallment: diff + 1 === count
    };
  }

  return {
    status: 'paid',
    current: count,
    total: count,
    isActive: false,
    isPaid: true,
    amount: 0,
    futureDebt: 0,
    startCycleId: installment.startCycleId,
    startCycleFormatted,
    endCycleId,
    endCycleFormatted,
    remainingAfterThisCycle: 0
  };
};
