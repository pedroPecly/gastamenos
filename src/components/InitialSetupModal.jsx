import { useState, useRef } from 'react';
import {
  Wallet, X, PiggyBank, Download, Upload, ShieldCheck,
  CreditCard, CalendarCog, FileSpreadsheet, Utensils,
  Sun, Moon, ChevronDown, ChevronUp, Sparkles
} from 'lucide-react';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import { useModalDismiss } from '../hooks/useModalDismiss';
import { formatCycleId } from '../utils/dateEngine';
import {
  toCents,
  fromCents,
  formatCurrency,
  normalizeItemQuantity,
  resolveExpenseUnitAmount
} from '../utils/money';
import CurrencyInput from './CurrencyInput';

export default function InitialSetupModal({ isOpen, onClose, theme, toggleTheme }) {
  const {
    monthlyIncome, initialBill, closingDay, savingsGoal,
    initialMealBalance, currentMealBalance, mealExpensesSum, mealIncomesSum,
    mealCommitmentsInCycle, mealMonthlyIncomesInCycle,
    creditCommitmentsInCycle, creditMonthlyIncomesInCycle,
    availableOverall, totalAvailableWithMeal,
    budgetMode, updateMonthlyIncome,
    cycleInfo, selectedCycleId, cycleSettings,
    expenses, extraIncome, installments
  } = useFinance();
  const { showToast } = useToast();

  // Identifica primeiro acesso absoluto (nenhum ciclo salvo ainda)
  const isOnboarding = Object.keys(cycleSettings || {}).length === 0 && toCents(monthlyIncome) === 0;
  const { handleBackdropClick } = useModalDismiss(isOpen, onClose, !isOnboarding);

  const [activeTab, setActiveTab] = useState('budget'); // 'budget' (orçamento) | 'preferences' (preferências) | 'data' (dados)
  const [incomeInput, setIncomeInput] = useState(() => (monthlyIncome > 0 ? Number(monthlyIncome).toFixed(2) : ''));
  const [billInput, setBillInput] = useState(() => (initialBill > 0 ? Number(initialBill).toFixed(2) : ''));
  const [showInitialBill, setShowInitialBill] = useState(() => toCents(initialBill) > 0);
  const [closingDayInput, setClosingDayInput] = useState(() => (closingDay ? String(closingDay) : ''));
  const [savingsInput, setSavingsInput] = useState(() => (savingsGoal > 0 ? Number(savingsGoal).toFixed(2) : ''));
  const [mealBalanceInput, setMealBalanceInput] = useState(() => (currentMealBalance > 0 ? currentMealBalance.toFixed(2) : ''));
  const [isMealEdited, setIsMealEdited] = useState(false);
  const [budgetModeInput, setBudgetModeInput] = useState(() => budgetMode || 'equal');
  const [formError, setFormError] = useState('');
  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  const handleSave = (e) => {
    e.preventDefault();
    const parsedIncome = Number(incomeInput);
    if (!Number.isFinite(parsedIncome) || parsedIncome <= 0) {
      setFormError('Informe um valor maior que R$ 0,00 para o teto mensal.');
      setActiveTab('budget');
      return;
    }

    if (closingDayInput !== '') {
      const parsedDay = parseInt(closingDayInput, 10);
      if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 31) {
        setFormError('O dia de fechamento deve ser um número entre 1 e 31 (ou vazio).');
        setActiveTab('preferences');
        return;
      }
    }

    setFormError('');
    updateMonthlyIncome(
      parsedIncome,
      showInitialBill ? Number(billInput) : 0,
      closingDayInput ? Number(closingDayInput) : null,
      Number(savingsInput),
      budgetModeInput,
      Number(mealBalanceInput),
      { preserveMealBalance: currentMealBalance < 0 && !isMealEdited }
    );
    showToast({
      message: isOnboarding ? 'Orçamento configurado! Boas finanças!' : 'Configurações salvas!',
      type: 'success',
      duration: 2500
    });
    onClose();
  };

  const handleExport = () => {
    const data = localStorage.getItem('@financeApp:state');
    if (!data) {
      showToast({ message: 'Nenhum dado encontrado para exportar.', type: 'error' });
      return;
    }
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gastamenos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    showToast({ message: 'Backup JSON exportado com sucesso!', type: 'success' });
  };

  const handleExportExcel = async () => {
    const activeMonthlyItems = (installments || []).filter(item => item.cycleInfo?.isActive);
    const hasInitialBill = toCents(initialBill) > 0;
    const hasAnyMovement =
      expenses.length > 0 ||
      extraIncome.length > 0 ||
      activeMonthlyItems.length > 0 ||
      hasInitialBill;

    if (!hasAnyMovement) {
      showToast({ message: 'Nenhuma movimentação neste ciclo para exportar.', type: 'error' });
      return;
    }

    // Ordena movimentações semanais por data (mais antiga primeiro)
    const weeklyTransactions = [
      ...expenses.map(e => ({ ...e, _tipo: 'Despesa Semanal', _sign: -1 })),
      ...extraIncome.map(i => ({ ...i, _tipo: 'Receita Extra Semanal', _sign: 1 }))
    ].sort((a, b) => new Date(a.date) - new Date(b.date));

    const cycleLabel = formatCycleId(selectedCycleId);
    const excelRows = [];

    // 1. Fatura inicial (gasto anterior ao app)
    if (hasInitialBill) {
      excelRows.push({
        'Data / Ciclo': cycleLabel,
        'Descrição': 'Fatura Inicial (Gasto Passado)',
        'Categoria': 'Fatura Inicial',
        'Origem': 'Cartão/Ciclo',
        'Semana / Modalidade': 'Mês Inteiro',
        'Valor (R$)': fromCents(-toCents(initialBill))
      });
    }

    // 2. Parcelamentos, compras em 1x, contas fixas e dinheiro extra mensal ativos no ciclo
    activeMonthlyItems.forEach(item => {
      const isIncomeItem = item.direction === 'income';
      const amountCents = toCents(item.cycleInfo.amount);
      const signedValue = fromCents(isIncomeItem ? amountCents : -amountCents);
      const modality = item.isRecurring
        ? (isIncomeItem ? 'Renda Fixa Mensal' : 'Conta Fixa Mensal')
        : item.installmentCount === 1
          ? (isIncomeItem ? 'Extra Mensal (1x)' : 'Compra em 1x')
          : `Parcela ${item.cycleInfo.current}/${item.installmentCount}`;

      excelRows.push({
        'Data / Ciclo': cycleLabel,
        'Descrição': item.description,
        'Categoria': isIncomeItem ? 'Dinheiro Extra Mensal' : 'Compromisso Mensal',
        'Origem': item.source === 'meal' ? 'Vale Refeição' : 'Cartão/Ciclo',
        'Semana / Modalidade': modality,
        'Valor (R$)': signedValue
      });
    });

    // 3. Lançamentos semanais (despesas negativas e receitas extras positivas)
    weeklyTransactions.forEach(t => {
      const d = new Date(t.date);
      const dateStr = `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
      const amountCents = toCents(t.amount);
      const qty = t._sign === -1 ? normalizeItemQuantity(t.quantity) : 1;
      const unitAmt = qty > 1 ? resolveExpenseUnitAmount(t, qty) : null;
      const descriptionLabel =
        qty > 1 && unitAmt !== null
          ? `${t.description} (${qty}x ${formatCurrency(unitAmt)})`
          : t.description;
      excelRows.push({
        'Data / Ciclo': dateStr,
        'Descrição': descriptionLabel,
        'Categoria': t._tipo,
        'Origem': t.source === 'meal' ? 'Vale Refeição' : 'Cartão/Ciclo',
        'Semana / Modalidade': t.weekNumber ? `Semana ${t.weekNumber}` : '-',
        'Valor (R$)': fromCents(t._sign * amountCents)
      });
    });

    // Totais contábeis separados em centavos exatos
    const creditExpensesCents = expenses
      .filter(e => e.source !== 'meal')
      .reduce((acc, e) => acc + toCents(e.amount), 0);
    const totalCreditOutCents =
      creditExpensesCents + toCents(initialBill) + toCents(creditCommitmentsInCycle);
    const totalMealOutCents = toCents(mealExpensesSum) + toCents(mealCommitmentsInCycle);
    const weeklyCreditIncomeCents = extraIncome
      .filter(i => i.source !== 'meal')
      .reduce((acc, i) => acc + toCents(i.amount), 0);
    const totalAllIncomesCents =
      weeklyCreditIncomeCents + toCents(creditMonthlyIncomesInCycle) + toCents(mealIncomesSum);
    const netMovementsCents = totalAllIncomesCents - totalCreditOutCents - totalMealOutCents;

    excelRows.push({});
    excelRows.push({
      'Data / Ciclo': '',
      'Descrição': 'TOTAL DE SAÍDAS (CARTÃO/CICLO)',
      'Categoria': 'Resumo',
      'Origem': 'Cartão/Ciclo',
      'Semana / Modalidade': '',
      'Valor (R$)': fromCents(-totalCreditOutCents)
    });
    if (totalMealOutCents > 0) {
      excelRows.push({
        'Data / Ciclo': '',
        'Descrição': 'TOTAL DE SAÍDAS (VALE REFEIÇÃO)',
        'Categoria': 'Resumo',
        'Origem': 'Vale Refeição',
        'Semana / Modalidade': '',
        'Valor (R$)': fromCents(-totalMealOutCents)
      });
    }
    if (totalAllIncomesCents > 0) {
      excelRows.push({
        'Data / Ciclo': '',
        'Descrição': 'TOTAL DE ENTRADAS EXTRAS (CARTÃO + VR)',
        'Categoria': 'Resumo',
        'Origem': 'Geral',
        'Semana / Modalidade': '',
        'Valor (R$)': fromCents(totalAllIncomesCents)
      });
    }
    excelRows.push({
      'Data / Ciclo': '',
      'Descrição': 'SALDO LÍQUIDO DAS MOVIMENTAÇÕES',
      'Categoria': 'Resumo',
      'Origem': 'Geral',
      'Semana / Modalidade': '',
      'Valor (R$)': fromCents(netMovementsCents)
    });

    // Aba de Resumo Contábil do Ciclo (100% alinhada com o Cabeçalho)
    const summaryRows = [
      { 'Indicador do Ciclo': 'Ciclo de Referência', 'Valor (R$)': cycleLabel },
      { 'Indicador do Ciclo': 'Renda Mensal (Teto)', 'Valor (R$)': monthlyIncome },
      { 'Indicador do Ciclo': 'Dinheiro Extra Mensal (Cartão)', 'Valor (R$)': creditMonthlyIncomesInCycle },
      { 'Indicador do Ciclo': 'Receitas Extras Semanais (Cartão)', 'Valor (R$)': fromCents(weeklyCreditIncomeCents) },
      { 'Indicador do Ciclo': 'Fatura Inicial (Gasto Passado)', 'Valor (R$)': fromCents(-toCents(initialBill)) },
      { 'Indicador do Ciclo': 'Compromissos Mensais / Parcelas (Cartão)', 'Valor (R$)': fromCents(-toCents(creditCommitmentsInCycle)) },
      { 'Indicador do Ciclo': 'Gastos Semanais (Cartão)', 'Valor (R$)': fromCents(-creditExpensesCents) },
      { 'Indicador do Ciclo': 'Meta de Economia (Blindada)', 'Valor (R$)': fromCents(-toCents(savingsGoal)) },
      { 'Indicador do Ciclo': 'Livre no Cartão', 'Valor (R$)': availableOverall },
      {},
      { 'Indicador do Ciclo': 'Saldo Inicial no VR', 'Valor (R$)': initialMealBalance },
      { 'Indicador do Ciclo': 'Entradas Extras no VR (Semanal + Mensal)', 'Valor (R$)': mealIncomesSum },
      { 'Indicador do Ciclo': 'Dinheiro Extra Mensal no VR', 'Valor (R$)': mealMonthlyIncomesInCycle },
      { 'Indicador do Ciclo': 'Saídas no VR (Avulsos + Compromissos)', 'Valor (R$)': fromCents(-totalMealOutCents) },
      { 'Indicador do Ciclo': 'Saldo Atual no VR', 'Valor (R$)': currentMealBalance },
      {},
      { 'Indicador do Ciclo': 'TOTAL LIVRE (CARTÃO + VR)', 'Valor (R$)': totalAvailableWithMeal }
    ];

    try {
      const XLSX = await import('xlsx');

      const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
      summarySheet['!cols'] = [{ wch: 42 }, { wch: 18 }];

      const movementsSheet = XLSX.utils.json_to_sheet(excelRows);
      movementsSheet['!cols'] = [
        { wch: 18 }, // Data / Ciclo
        { wch: 34 }, // Descrição
        { wch: 24 }, // Categoria
        { wch: 16 }, // Origem
        { wch: 20 }, // Semana / Modalidade
        { wch: 16 }  // Valor
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, summarySheet, 'Resumo do Ciclo');
      XLSX.utils.book_append_sheet(workbook, movementsSheet, 'Movimentações');

      const mesRef = cycleInfo.referenceMonthName;
      const safeName = mesRef.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      XLSX.writeFile(workbook, `GastaMenos_${safeName}_${cycleInfo.referenceYear}.xlsx`);
      showToast({ message: 'Planilha Excel completa gerada com sucesso!', type: 'success' });
    } catch (err) {
      console.error('Erro ao exportar excel:', err);
      showToast({ message: 'Ocorreu um erro ao gerar a planilha.', type: 'error' });
    }
  };

  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target.result);
        if (json && typeof json === 'object' && !Array.isArray(json)) {
          localStorage.setItem('@financeApp:state', JSON.stringify(json));
          showToast({ message: 'Backup restaurado! Recarregando...', type: 'success', duration: 1500 });
          setTimeout(() => window.location.reload(), 900);
        } else {
          showToast({ message: 'Arquivo de backup inválido ou corrompido.', type: 'error' });
        }
      } catch {
        showToast({ message: 'Arquivo de backup inválido ou corrompido.', type: 'error' });
      }
    };
    reader.readAsText(file);
    e.target.value = null;
  };

  const hasMealMovementsInCycle =
    toCents(mealExpensesSum) > 0 ||
    toCents(mealCommitmentsInCycle) > 0 ||
    toCents(mealIncomesSum) > 0;

  // Alerta preventivo quando fatura inicial + meta de economia + compromissos já superam o teto mensal
  const previewIncomeCents = toCents(incomeInput);
  const previewPlannedOutCents =
    (showInitialBill ? toCents(billInput) : 0) +
    toCents(savingsInput) +
    toCents(creditCommitmentsInCycle) -
    toCents(creditMonthlyIncomesInCycle);
  const isPlannedBudgetDeficit =
    previewIncomeCents > 0 && previewPlannedOutCents > previewIncomeCents;

  return (
    <div
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 dark:bg-black/60 backdrop-blur-sm transition-opacity px-0 sm:p-4"
    >
      <div className="bg-white dark:bg-gray-900 w-full sm:max-w-lg md:max-w-xl rounded-t-3xl sm:rounded-3xl shadow-2xl transform transition-transform animate-slide-up flex flex-col max-h-[90vh] overflow-hidden border border-transparent dark:border-gray-800">
        
        {/* Cabeçalho Fixo */}
        <div className="flex justify-between items-center p-6 sm:p-7 pb-4 shrink-0 border-b border-gray-100 dark:border-gray-800">
          <div>
            <h3 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              {isOnboarding ? (
                <Sparkles className="text-blue-600 dark:text-blue-400" size={22} />
              ) : (
                <Wallet className="text-blue-600 dark:text-blue-400" size={22} />
              )}
              {isOnboarding ? 'Bem-vindo ao GastaMenos' : 'Configurações'}
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {isOnboarding
                ? 'Configure seu teto mensal em segundos para começar.'
                : `Ciclo selecionado: ${formatCycleId(selectedCycleId)}`}
            </p>
          </div>
          {!isOnboarding && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 bg-gray-100 dark:bg-gray-800 rounded-full text-gray-500 dark:text-gray-400 active:scale-95 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
              aria-label="Fechar configurações"
            >
              <X size={20} />
            </button>
          )}
        </div>

        {/* Navegação em Abas (apenas fora do primeiro acesso) */}
        {!isOnboarding && (
          <div className="px-6 sm:px-7 pt-4 pb-1 shrink-0">
            <div className="grid grid-cols-3 gap-1 p-1 bg-gray-100 dark:bg-gray-800 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('budget')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === 'budget'
                    ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                }`}
              >
                <CreditCard size={13} /> Orçamento
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('preferences')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === 'preferences'
                    ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                }`}
              >
                <CalendarCog size={13} /> Preferências
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('data')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === 'data'
                    ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                }`}
              >
                <ShieldCheck size={13} /> Dados
              </button>
            </div>
          </div>
        )}

        {/* Corpo com Rolagem */}
        <div className="overflow-y-auto p-6 sm:p-7 pt-5 flex-1">
          {formError && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/40 text-xs font-semibold text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}

          {/* ABA 1: ORÇAMENTO (ou Onboarding Enxuto) */}
          {(isOnboarding || activeTab === 'budget') && (
            <form onSubmit={handleSave} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                  Renda Mensal (Teto para Gastar)
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-3.5 text-gray-400 dark:text-gray-500 font-semibold text-sm">R$</span>
                  <CurrencyInput
                    value={incomeInput}
                    onChange={(val) => {
                      setIncomeInput(val);
                      if (formError) setFormError('');
                    }}
                    className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl p-3.5 pl-11 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-base font-semibold text-gray-900 dark:text-white placeholder-gray-300 dark:placeholder-gray-600"
                    placeholder="0,00"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-600 dark:text-emerald-400 mb-1.5 uppercase tracking-wider flex items-center gap-1">
                  <PiggyBank size={12} /> Meta de Economia
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-3.5 text-emerald-400 dark:text-emerald-500 font-semibold text-sm">R$</span>
                  <CurrencyInput
                    value={savingsInput}
                    onChange={setSavingsInput}
                    className="w-full bg-emerald-50/50 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-900/30 rounded-xl p-3.5 pl-11 focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none text-base font-semibold text-emerald-700 dark:text-emerald-400 placeholder-gray-300 dark:placeholder-gray-600"
                    placeholder="0,00"
                  />
                </div>
                <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1 ml-1">
                  Opcional. Quanto quer &quot;blindar&quot; do seu limite mensal?
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-orange-600 dark:text-orange-400 mb-1.5 uppercase tracking-wider flex items-center gap-1">
                  <Utensils size={12} /> Saldo Atual em Benefício (VR/VA)
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-3.5 text-orange-400 dark:text-orange-500 font-semibold text-sm">R$</span>
                  <CurrencyInput
                    value={mealBalanceInput}
                    onChange={(val) => {
                      setMealBalanceInput(val);
                      setIsMealEdited(true);
                    }}
                    className="w-full bg-orange-50/50 dark:bg-orange-900/10 border border-orange-100 dark:border-orange-900/30 rounded-xl p-3.5 pl-11 focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none text-base font-semibold text-orange-700 dark:text-orange-300 placeholder-gray-300 dark:placeholder-gray-600"
                    placeholder="0,00"
                  />
                </div>
                <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1 ml-1">
                  Opcional. Informe o saldo disponível hoje no VR/VA (o que sobrar avança para o próximo mês).
                </p>
                {hasMealMovementsInCycle && (
                  <p className="text-[10px] text-orange-600 dark:text-orange-400 mt-1 ml-1 font-medium">
                    Movimentações de VR deste ciclo já estão contabilizadas — informe apenas o saldo atual real do cartão.
                  </p>
                )}
              </div>

              {/* Opção recolhível: Fatura Atual (Gasto Passado) */}
              <div className="border border-gray-100 dark:border-gray-800 rounded-2xl overflow-hidden bg-gray-50/50 dark:bg-gray-800/30">
                <button
                  type="button"
                  onClick={() => setShowInitialBill(prev => !prev)}
                  className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-gray-100/70 dark:hover:bg-gray-800/60 transition-colors"
                >
                  <div>
                    <span className="text-xs font-bold text-gray-700 dark:text-gray-200 block">
                      Comecei no meio do mês (já gastei antes do app)
                    </span>
                    <span className="text-[10px] text-gray-400 dark:text-gray-500">
                      {showInitialBill && Number(billInput) > 0
                        ? 'Fatura inicial ativa neste ciclo'
                        : 'Opcional • Descontar gastos anteriores deste ciclo'}
                    </span>
                  </div>
                  <span className="text-gray-400 dark:text-gray-500 shrink-0 ml-2">
                    {showInitialBill ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </span>
                </button>

                {showInitialBill && (
                  <div className="px-4 pb-4 pt-1 border-t border-gray-100 dark:border-gray-800">
                    <label className="block text-[11px] font-semibold text-red-500 dark:text-red-400 mb-1.5 uppercase tracking-wider">
                      Fatura Atual (Gasto Passado)
                    </label>
                    <div className="relative">
                      <span className="absolute left-4 top-3.5 text-red-400 dark:text-red-500 font-semibold text-sm">R$</span>
                      <CurrencyInput
                        value={billInput}
                        onChange={setBillInput}
                        className="w-full bg-white dark:bg-gray-900 border border-red-100 dark:border-red-900/40 rounded-xl p-3.5 pl-11 focus:ring-2 focus:ring-red-400 focus:border-transparent outline-none text-base font-semibold text-red-600 dark:text-red-400 placeholder-gray-300 dark:placeholder-gray-600"
                        placeholder="0,00"
                      />
                    </div>
                    <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1 ml-1">
                      Esse valor é abatido apenas deste mês e aparece identificado no cabeçalho e na planilha.
                    </p>
                  </div>
                )}
              </div>

              {isPlannedBudgetDeficit && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/40 text-[11px] font-medium text-amber-800 dark:text-amber-300 leading-relaxed">
                  Atenção: a soma de Fatura Inicial, Meta de Economia e Compromissos do mês já ultrapassa o teto informado. O orçamento das semanas iniciará negativo.
                </div>
              )}

              <button
                type="submit"
                className="w-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-bold text-base py-4 rounded-2xl hover:bg-black dark:hover:bg-gray-200 active:scale-[0.98] transition-all shadow-md"
              >
                {isOnboarding ? 'Começar a Usar' : 'Salvar Configurações'}
              </button>
            </form>
          )}

          {/* ABA 2: PREFERÊNCIAS */}
          {!isOnboarding && activeTab === 'preferences' && (
            <form onSubmit={handleSave} className="space-y-6">
              <div>
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                  Dia de Fechamento da Fatura
                </label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={closingDayInput}
                  onChange={(e) => {
                    setClosingDayInput(e.target.value);
                    if (formError) setFormError('');
                  }}
                  className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl p-3.5 focus:ring-2 focus:ring-violet-500 focus:border-transparent outline-none text-base font-semibold text-gray-900 dark:text-white placeholder-gray-300 dark:placeholder-gray-600"
                  placeholder="Ex: 28"
                />
                <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1 ml-1">
                  Deixe vazio (ou 1) para usar o mês civil (dia 1 até o último dia do mês).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-2 uppercase tracking-wider">
                  Distribuição Semanal ({formatCycleId(selectedCycleId)})
                </label>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setBudgetModeInput('equal')}
                    className={`w-full text-left p-3.5 rounded-xl border-2 transition-all ${
                      budgetModeInput === 'equal'
                        ? 'bg-violet-50/60 dark:bg-violet-900/20 border-violet-500 dark:border-violet-500'
                        : 'bg-gray-50 dark:bg-gray-800 border-gray-100 dark:border-gray-700 hover:border-gray-200 dark:hover:border-gray-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-bold ${budgetModeInput === 'equal' ? 'text-violet-700 dark:text-violet-300' : 'text-gray-800 dark:text-gray-200'}`}>
                        Igual por Semana
                      </span>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300">
                        Recomendado
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                      Divide o orçamento em parcelas iguais entre as semanas e agrupa sobras finais de até 3 dias.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBudgetModeInput('daily')}
                    className={`w-full text-left p-3.5 rounded-xl border-2 transition-all ${
                      budgetModeInput === 'daily'
                        ? 'bg-violet-50/60 dark:bg-violet-900/20 border-violet-500 dark:border-violet-500'
                        : 'bg-gray-50 dark:bg-gray-800 border-gray-100 dark:border-gray-700 hover:border-gray-200 dark:hover:border-gray-600'
                    }`}
                  >
                    <span className={`text-xs font-bold block ${budgetModeInput === 'daily' ? 'text-violet-700 dark:text-violet-300' : 'text-gray-800 dark:text-gray-200'}`}>
                      Proporcional aos Dias
                    </span>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                      Calcula o valor de cada semana proporcionalmente à quantidade exata de dias que ela possui.
                    </p>
                  </button>
                </div>
                <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1.5 ml-1">
                  Salvo por ciclo — alterar aqui não refatia meses passados.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                  Aparência do Aplicativo
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 dark:bg-gray-800 rounded-xl border border-gray-200/60 dark:border-gray-700/60">
                  <button
                    type="button"
                    onClick={() => theme !== 'light' && toggleTheme && toggleTheme()}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-bold transition-all ${
                      theme === 'light'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-200'
                    }`}
                  >
                    <Sun size={15} className="text-amber-500" />
                    Modo Claro
                  </button>
                  <button
                    type="button"
                    onClick={() => theme !== 'dark' && toggleTheme && toggleTheme()}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-bold transition-all ${
                      theme === 'dark'
                        ? 'bg-gray-700 text-white shadow-sm'
                        : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-200'
                    }`}
                  >
                    <Moon size={15} className="text-blue-400" />
                    Modo Escuro
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-bold text-base py-4 rounded-2xl hover:bg-black dark:hover:bg-gray-200 active:scale-[0.98] transition-all shadow-md"
              >
                Salvar Preferências
              </button>
            </form>
          )}

          {/* ABA 3: DADOS & BACKUP */}
          {!isOnboarding && activeTab === 'data' && (
            <div className="space-y-4">
              <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                Seus dados ficam salvos localmente apenas neste navegador. Exporte relatórios completos em Excel ou mantenha backups de segurança.
              </p>

              <button
                type="button"
                onClick={handleExportExcel}
                className="w-full flex items-center gap-3.5 p-4 bg-emerald-50 dark:bg-emerald-900/20 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800/40 rounded-2xl text-left transition-all active:scale-[0.99]"
              >
                <div className="p-2.5 bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
                  <FileSpreadsheet size={22} />
                </div>
                <div>
                  <span className="text-sm font-bold text-emerald-800 dark:text-emerald-300 block">
                    Exportar Planilha Excel (.xlsx)
                  </span>
                  <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 block mt-0.5">
                    Inclui Resumo do Ciclo, gastos semanais, parcelamentos, contas fixas, extras mensais e fatura inicial.
                  </span>
                </div>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleExport}
                  className="flex items-center gap-3 p-4 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700/80 border border-gray-200 dark:border-gray-700 rounded-2xl text-left transition-all active:scale-[0.99]"
                >
                  <div className="p-2 bg-gray-200/70 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-xl shrink-0">
                    <Download size={18} />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-gray-800 dark:text-gray-100 block">
                      Fazer Backup (.json)
                    </span>
                    <span className="text-[10px] text-gray-400 dark:text-gray-500 block mt-0.5">
                      Salva todo o histórico
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-3 p-4 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700/80 border border-gray-200 dark:border-gray-700 rounded-2xl text-left transition-all active:scale-[0.99]"
                >
                  <div className="p-2 bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 rounded-xl shrink-0">
                    <Upload size={18} />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-gray-800 dark:text-gray-100 block">
                      Restaurar Backup
                    </span>
                    <span className="text-[10px] text-gray-400 dark:text-gray-500 block mt-0.5">
                      Importar arquivo .json
                    </span>
                  </div>
                </button>

                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  ref={fileInputRef}
                  onChange={handleImport}
                />
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
