export const getCycleId = (date, closingDayStr) => {
  const closingDay = closingDayStr ? parseInt(closingDayStr, 10) : null;
  if (!closingDay || closingDay < 1 || closingDay > 31) {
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
  prevClosingDayStr = null, 
  todayDate = new Date()
) => {
  let prevClosingDay = null;
  let today = todayDate;

  if (prevClosingDayStr instanceof Date) {
    today = prevClosingDayStr;
    prevClosingDay = null;
  } else if (prevClosingDayStr !== null && prevClosingDayStr !== undefined) {
    prevClosingDay = prevClosingDayStr;
  }

  const todayNormalized = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  
  const [yearStr, monthStr] = cycleId.split('-');
  const refYear = parseInt(yearStr, 10);
  const refMonth = parseInt(monthStr, 10) - 1; // 0-indexed

  let start, end;
  const closingDay = closingDayStr ? parseInt(closingDayStr, 10) : null;
  const effectivePrevClosingDay = prevClosingDay ? parseInt(prevClosingDay, 10) : closingDay;

  const getValidDate = (y, m, d) => {
    if (d === 0) {
      return new Date(y, m, 0);
    }
    const lastDayOfMonth = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(d, lastDayOfMonth));
  };

  if (!closingDay || closingDay < 1 || closingDay > 31) {
    start = new Date(refYear, refMonth, 1);
    end = new Date(refYear, refMonth + 1, 0);
  } else {
    end = getValidDate(refYear, refMonth, closingDay - 1);
    
    let startMonth = refMonth - 1;
    let startYear = refYear;
    if (startMonth < 0) {
      startMonth = 11;
      startYear--;
    }

    if (!effectivePrevClosingDay || effectivePrevClosingDay < 1 || effectivePrevClosingDay > 31) {
      start = new Date(refYear, refMonth, 1);
    } else {
      const prevEnd = getValidDate(startYear, startMonth, effectivePrevClosingDay - 1);
      start = new Date(prevEnd);
      start.setDate(start.getDate() + 1);
    }

    if (start > end) {
      start = new Date(end);
    }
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

  for (const id of sortedIds) {
    const prevId = getPreviousCycleId(id);
    const prevClosing = cycleSettings[prevId]?.closingDay ?? cycleSettings[id]?.closingDay;
    const info = calculateCycleInfoFromId(id, cycleSettings[id]?.closingDay, prevClosing, dateMidnight);
    if (dateMidnight >= info.start && dateMidnight <= info.end) {
      return id;
    }
  }

  const lastSettings = sortedIds.length > 0 ? cycleSettings[sortedIds[sortedIds.length - 1]] : null;
  return getCycleId(date, lastSettings?.closingDay ?? null);
};

export const toMidnightTime = (isoDate) => {
  const d = new Date(isoDate);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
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
  mealBalance = 0
}) => {
  const weeks = [];
  let currentStart = new Date(cycleInfo.start);
  let weekNum = 1;
  const { end, today, daysInCycle } = cycleInfo;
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
      budget: 0,
      balance: 0,
      expensesList: [],
      totalSpent: 0,
      extraIncomeList: [],
      totalExtraIncome: 0
    });

    currentStart = new Date(currentEnd);
    currentStart.setDate(currentStart.getDate() + 1);
    weekNum++;
  }

  // --- MERGE MINI-WEEKS LOGIC ---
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
      const st = new Date(w.startDateStr).getTime();
      const en = new Date(w.endDateStr).getTime();
      return t >= st && t <= en;
    });
  };

  currentCycleExpenses.forEach(expense => {
    const week = findWeek(expense.date);
    if (week) {
      week.expensesList.push(expense);
      if (expense.source !== 'bank') {
        week.totalSpent += expense.amount;
      }
    }
  });

  currentCycleExtraIncome.forEach(income => {
    const week = findWeek(income.date);
    if (week) {
      week.extraIncomeList.push(income);
      if (income.source !== 'bank') {
        week.totalExtraIncome += income.amount;
      }
    }
  });

  const baseAvailable = (monthlyIncome - initialBill - savingsGoal - fixedCommitments) + mealBalance;
  
  if (budgetMode === 'daily') {
    const dailyBudgetBase = daysInCycle > 0 ? baseAvailable / daysInCycle : 0;
    weeks.forEach(week => {
      week.budget  = dailyBudgetBase * week.daysInWeek;
      week.balance = week.budget - week.totalSpent + week.totalExtraIncome;
    });
  } else {
    const weeklyBudgetBase = weeks.length > 0 ? baseAvailable / weeks.length : 0;
    weeks.forEach(week => {
      week.budget  = weeklyBudgetBase;
      week.balance = week.budget - week.totalSpent + week.totalExtraIncome;
    });
  }

  // Propagação sequencial em tempo real:
  // - Sempre que qualquer semana exceder (balance < 0), o valor excedente é
  //   automaticamente e em tempo real descontado das semanas seguintes.
  // - Semanas com sobra (balance > 0) só transferem o saldo positivo quando encerradas ('passed').
  for (let i = 0; i < weeks.length - 1; i++) {
    const currentWeek = weeks[i];
    
    let amountToPropagate = 0;
    if (currentWeek.balance < -0.001) {
      amountToPropagate = currentWeek.balance;
    } else if (currentWeek.status === 'passed' && currentWeek.balance > 0.001) {
      amountToPropagate = currentWeek.balance;
    }

    if (Math.abs(amountToPropagate) > 0.001) {
      const remainingWeeks = weeks.slice(i + 1);

      if (budgetMode === 'daily') {
        const remainingDaysTotal = remainingWeeks.reduce((acc, w) => acc + w.daysInWeek, 0);
        if (remainingDaysTotal > 0) {
          const adjPerDay = amountToPropagate / remainingDaysTotal;
          remainingWeeks.forEach(week => {
            week.budget  = week.budget + adjPerDay * week.daysInWeek;
            week.balance = week.budget - week.totalSpent + week.totalExtraIncome;
          });
        }
      } else {
        if (remainingWeeks.length > 0) {
          const adjPerWeek = amountToPropagate / remainingWeeks.length;
          remainingWeeks.forEach(week => {
            week.budget  = week.budget + adjPerWeek;
            week.balance = week.budget - week.totalSpent + week.totalExtraIncome;
          });
        }
      }
    }
  }

  return weeks;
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

export const getCycleInstallmentInfo = (installment, targetCycleId) => {
  const diff = getCycleDifference(installment.startCycleId, targetCycleId);
  const endCycleId = installment.isRecurring ? null : getEndCycleId(installment.startCycleId, installment.installmentCount);
  const endCycleFormatted = endCycleId ? formatCycleId(endCycleId) : 'Recorrente';
  const startCycleFormatted = formatCycleId(installment.startCycleId);

  if (diff < 0) {
    return { 
      status: 'future', 
      current: 0, 
      total: installment.installmentCount,
      isActive: false, 
      isPaid: false,
      amount: 0,
      startCycleId: installment.startCycleId,
      startCycleFormatted,
      endCycleId,
      endCycleFormatted,
      monthsUntilStart: Math.abs(diff),
      remainingAfterThisCycle: installment.installmentCount
    };
  }

  if (installment.isRecurring) {
    return {
      status: 'active',
      current: diff + 1,
      total: null,
      isActive: true,
      isPaid: false,
      amount: installment.installmentAmount,
      startCycleId: installment.startCycleId,
      startCycleFormatted,
      endCycleId: null,
      endCycleFormatted: 'Recorrente',
      remainingAfterThisCycle: null
    };
  }

  if (diff < installment.installmentCount) {
    const isFirst = diff === 0;
    const totalAmount = installment.totalAmount;
    const count = installment.installmentCount;
    const base = Math.floor((totalAmount / count) * 100) / 100;
    const remainder = Math.round((totalAmount - (base * count)) * 100) / 100;
    const amount = isFirst ? Math.round((base + remainder) * 100) / 100 : base;

    return {
      status: 'active',
      current: diff + 1,
      total: count,
      isActive: true,
      isPaid: false,
      amount,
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
    current: installment.installmentCount, 
    total: installment.installmentCount, 
    isActive: false, 
    isPaid: true, 
    amount: 0,
    startCycleId: installment.startCycleId,
    startCycleFormatted,
    endCycleId,
    endCycleFormatted,
    remainingAfterThisCycle: 0
  };
};
