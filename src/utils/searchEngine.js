import { formatCycleId } from './dateEngine.js';
import {
  toCents,
  fromCents,
  roundCurrency,
  normalizeItemQuantity,
  resolveExpenseUnitCents
} from './money.js';

const formatShortDayMonth = (isoDate) => {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const formatFullDate = (isoDate) => {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR');
};

const parseSafeTimestamp = (isoDate) => {
  if (!isoDate) return 0;
  const t = new Date(isoDate).getTime();
  return Number.isNaN(t) ? 0 : t;
};

const cycleIdToTimestamp = (cycleId) => {
  if (!cycleId) return 0;
  const [y, m] = cycleId.split('-').map(Number);
  if (!y || !m) return 0;
  return new Date(y, m - 1, 15).getTime();
};

/**
 * Normaliza texto removendo acentos e padronizando para minúsculas.
 */
export const normalizeSearchText = (str) =>
  String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/**
 * Converte uma string numérica brasileira (ex: "1.200,50", "45,90", "45.9", "100")
 * em centavos inteiros, ou retorna null se não for um valor monetário válido.
 */
const parseBrlNumberToCents = (raw) => {
  const cleaned = String(raw || '').replace(/r\$/gi, '').trim();
  if (!cleaned || !/^\d[\d.,]*$/.test(cleaned)) return null;

  let normalized = cleaned;
  let hasDecimals = false;

  if (cleaned.includes(',') && cleaned.includes('.')) {
    // Ex: 1.200,50 -> remove pontos de milhar e troca vírgula por ponto
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
    hasDecimals = true;
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    if (parts.length !== 2 || parts[1].length > 2) return null;
    normalized = cleaned.replace(',', '.');
    hasDecimals = parts[1].length > 0;
  } else if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    // Se tiver exatamente 3 dígitos após o ponto (ex: 1.200), trata como separador de milhar
    if (parts.length >= 2 && parts.slice(1).every((p) => p.length === 3)) {
      normalized = cleaned.replace(/\./g, '');
      hasDecimals = false;
    } else if (parts.length === 2 && parts[1].length <= 2) {
      normalized = cleaned;
      hasDecimals = parts[1].length > 0;
    } else {
      return null;
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return null;

  return {
    exactCents: Math.round(num * 100),
    hasDecimals,
    cleanDigits: normalized.replace('.', ',')
  };
};

/**
 * Quebra a consulta do usuário em tokens estruturados (operadores de faixa, valores ou texto).
 */
const tokenizeQuery = (rawQuery) => {
  const prepared = normalizeSearchText(rawQuery)
    // Une operadores de comparação e prefixo "r$" ao número seguinte (ex: "> 100" -> ">100", "r$ 45,90" -> "45,90")
    .replace(/([<>]=?)\s*(?:r\$\s*)?/g, '$1')
    .replace(/\br\$\s*(?=\d)/g, '');

  if (!prepared) return [];

  return prepared
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const rangeMatch = token.match(/^(>=|<=|>|<)(.+)$/);
      if (rangeMatch) {
        const parsed = parseBrlNumberToCents(rangeMatch[2]);
        if (parsed) {
          return {
            type: 'range',
            raw: token,
            op: rangeMatch[1],
            cents: parsed.exactCents
          };
        }
      }

      const money = parseBrlNumberToCents(token);
      if (money) {
        return {
          type: 'money',
          raw: token,
          exactCents: money.exactCents,
          hasDecimals: money.hasDecimals,
          cleanDigits: money.cleanDigits
        };
      }

      return {
        type: 'text',
        raw: token
      };
    });
};

const formatCentsPlainVariants = (cents) => {
  const abs = Math.abs(cents);
  const reais = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, '0');
  const plainComma = `${reais},${rem}`;
  const formattedReais = reais.toLocaleString('pt-BR');
  return [plainComma, `${formattedReais},${rem}`, String(reais)];
};

/**
 * Avalia um token monetário contra uma lista de valores em centavos de um item.
 * Retorna pontuação > 0 em caso de correspondência ou 0 caso não corresponda.
 */
const scoreMoneyToken = (token, candidateCentsList) => {
  let best = 0;

  for (const cents of candidateCentsList) {
    if (cents === null || cents === undefined) continue;
    const absCents = Math.abs(cents);

    // Correspondência exata em centavos (ex: "45,90" == 4590 ou "45" == 4500)
    if (absCents === token.exactCents) {
      best = Math.max(best, 120);
      continue;
    }

    // Mesma parte inteira quando o usuário digitou só o valor inteiro (ex: "45" -> R$ 45,90)
    if (!token.hasDecimals && Math.floor(absCents / 100) === Math.floor(token.exactCents / 100)) {
      best = Math.max(best, 95);
      continue;
    }

    // Correspondência parcial na representação formatada (ex: "45,9" em "45,90" ou "45" em "145,00")
    const variants = formatCentsPlainVariants(absCents);
    if (variants.some((v) => v.includes(token.cleanDigits))) {
      best = Math.max(best, 40);
    }
  }

  return best;
};

const matchesRangeToken = (token, candidateCentsList) => {
  return candidateCentsList.some((cents) => {
    if (cents === null || cents === undefined) return false;
    const absCents = Math.abs(cents);
    if (token.op === '>') return absCents > token.cents;
    if (token.op === '>=') return absCents >= token.cents;
    if (token.op === '<') return absCents < token.cents;
    if (token.op === '<=') return absCents <= token.cents;
    return false;
  });
};

/**
 * Constrói o índice unificado de pesquisa a partir de todas as coleções financeiras.
 */
export const buildSearchIndex = ({
  allExpenses = [],
  allExtraIncome = [],
  installments = [],
  pendingIncomes = [],
  selectedCycleId,
  getCycleIdForDate
}) => {
  const index = [];

  // 1. Gastos semanais (todos os ciclos)
  allExpenses.forEach((exp) => {
    const cycleId = getCycleIdForDate ? getCycleIdForDate(exp.date) : selectedCycleId;
    const cycleShort = formatCycleId(cycleId, 'short');
    const cycleLong = formatCycleId(cycleId, 'long');
    const shortDate = formatShortDayMonth(exp.date);
    const fullDate = formatFullDate(exp.date);
    const amount = roundCurrency(exp.amount);
    const amountCents = toCents(amount);
    const quantity = normalizeItemQuantity(exp.quantity);
    const unitAmountCents = resolveExpenseUnitCents(exp, quantity);
    const unitAmount = fromCents(unitAmountCents);
    const isMeal = exp.source === 'meal';

    const candidateCents = [amountCents];
    if (quantity > 1 && unitAmountCents !== amountCents) {
      candidateCents.push(unitAmountCents);
    }

    const subtitleParts = [cycleShort];
    if (exp.weekNumber) subtitleParts.push(`Sem. ${exp.weekNumber}`);
    if (shortDate) subtitleParts.push(shortDate);

    index.push({
      uid: `expense:${exp.id}`,
      id: exp.id,
      kind: 'expense',
      category: 'expenses',
      description: exp.description || '',
      normalizedDescription: normalizeSearchText(exp.description),
      amount,
      amountCents,
      quantity,
      unitAmount: quantity > 1 ? unitAmount : null,
      candidateCents,
      isOutflow: true,
      isInflow: false,
      isPending: false,
      source: isMeal ? 'meal' : 'credit',
      cycleId,
      cycleShort,
      cycleLong,
      weekNumber: exp.weekNumber || null,
      isInSelectedCycle: cycleId === selectedCycleId,
      dateLabel: fullDate,
      dateTimestamp: parseSafeTimestamp(exp.date),
      subtitle: subtitleParts.join(' • '),
      badgeText: quantity > 1 ? `${quantity}x` : null,
      searchCorpus: normalizeSearchText(
        [
          exp.description,
          cycleShort,
          cycleLong,
          fullDate,
          shortDate,
          exp.weekNumber ? `semana ${exp.weekNumber} sem ${exp.weekNumber}` : '',
          quantity > 1 ? `${quantity}x ${quantity} unidades` : '',
          isMeal ? 'vr vale refeicao' : 'cartao credito',
          'gasto despesa compra saida'
        ].join(' ')
      ),
      rawItem: exp
    });
  });

  // 2. Saldo novo / Dinheiro extra semanal (todos os ciclos)
  allExtraIncome.forEach((inc) => {
    const cycleId = getCycleIdForDate ? getCycleIdForDate(inc.date) : selectedCycleId;
    const cycleShort = formatCycleId(cycleId, 'short');
    const cycleLong = formatCycleId(cycleId, 'long');
    const shortDate = formatShortDayMonth(inc.date);
    const fullDate = formatFullDate(inc.date);
    const amount = roundCurrency(inc.amount);
    const amountCents = toCents(amount);
    const isMeal = inc.source === 'meal';

    const subtitleParts = [cycleShort];
    if (inc.weekNumber) subtitleParts.push(`Sem. ${inc.weekNumber}`);
    if (shortDate) subtitleParts.push(shortDate);

    index.push({
      uid: `extraIncome:${inc.id}`,
      id: inc.id,
      kind: 'extraIncome',
      category: 'incomes',
      description: inc.description || '',
      normalizedDescription: normalizeSearchText(inc.description),
      amount,
      amountCents,
      candidateCents: [amountCents],
      isOutflow: false,
      isInflow: true,
      isPending: false,
      source: isMeal ? 'meal' : 'credit',
      cycleId,
      cycleShort,
      cycleLong,
      weekNumber: inc.weekNumber || null,
      isInSelectedCycle: cycleId === selectedCycleId,
      dateLabel: fullDate,
      dateTimestamp: parseSafeTimestamp(inc.date),
      subtitle: subtitleParts.join(' • '),
      badgeText: null,
      searchCorpus: normalizeSearchText(
        [
          inc.description,
          cycleShort,
          cycleLong,
          fullDate,
          shortDate,
          inc.weekNumber ? `semana ${inc.weekNumber} sem ${inc.weekNumber}` : '',
          isMeal ? 'vr vale refeicao' : 'cartao credito',
          'receita extra entrada saldo novo dinheiro'
        ].join(' ')
      ),
      rawItem: inc
    });
  });

  // 3. Lançamentos do mês (parcelamentos, fixas, compras 1x e extras mensais)
  installments.forEach((inst) => {
    const { cycleInfo } = inst;
    const isIncome = inst.direction === 'income';
    const isMeal = inst.source === 'meal';
    const isSingle = !inst.isRecurring && inst.installmentCount === 1;
    const isMulti = !inst.isRecurring && (inst.installmentCount || 1) > 1;
    const isActive = Boolean(cycleInfo?.isActive);
    const isPaid = Boolean(cycleInfo?.isPaid);
    const isFuture = cycleInfo?.status === 'future';

    const displayAmount = roundCurrency(
      isActive ? cycleInfo.amount : inst.installmentAmount
    );
    const amountCents = toCents(displayAmount);
    const totalAmountCents = isMulti ? toCents(inst.totalAmount) : null;
    const startShort = formatCycleId(inst.startCycleId, 'short');
    const startLong = formatCycleId(inst.startCycleId, 'long');
    const endShort = cycleInfo?.endCycleId ? formatCycleId(cycleInfo.endCycleId, 'short') : '';
    const endLong = cycleInfo?.endCycleId ? formatCycleId(cycleInfo.endCycleId, 'long') : '';

    let subtitle;
    let badgeText = null;
    let modalityKeywords;

    if (inst.isRecurring) {
      modalityKeywords = isIncome ? 'renda fixa mensal recorrente extra entrada saldo novo' : 'conta fixa mensal recorrente cobranca assinatura';
      if (isPaid) {
        subtitle = `Fixa • encerrada em ${endShort || startShort}`;
        badgeText = 'Encerrada';
      } else if (isFuture) {
        subtitle = `${isIncome ? 'Renda fixa' : 'Fixa'} • inicia ${startShort}`;
        badgeText = 'Em breve';
      } else if (cycleInfo?.isEndedRecurring) {
        subtitle = `Fixa • encerra ${endShort}`;
      } else {
        subtitle = isIncome ? 'Renda fixa mensal' : 'Fixa mensal';
      }
    } else if (isSingle) {
      modalityKeywords = isIncome ? 'extra mensal unico 1x entrada saldo novo' : 'compra 1x unica avulsa mensal cobranca';
      subtitle = `${isIncome ? 'Extra mensal (1x)' : 'Avulsa (1x)'} • ${startShort}`;
      if (isFuture) badgeText = 'Em breve';
      else if (isPaid) badgeText = 'Concluído';
    } else {
      modalityKeywords = isIncome
        ? `parcelado ${inst.installmentCount}x extra mensal entrada saldo novo`
        : `parcelamento parcelado parcela ${inst.installmentCount}x mensal cobranca compra`;
      if (isPaid) {
        subtitle = `${inst.installmentCount}/${inst.installmentCount} • concluído ${endShort}`;
        badgeText = 'Quitado';
      } else if (isFuture) {
        subtitle = `${inst.installmentCount}x • inicia ${startShort}`;
        badgeText = 'Em breve';
      } else {
        subtitle = `Parcela ${cycleInfo.current}/${inst.installmentCount} • acaba ${endShort}`;
      }
    }

    const candidateCents = [amountCents];
    if (totalAmountCents !== null && totalAmountCents !== amountCents) {
      candidateCents.push(totalAmountCents);
    }

    index.push({
      uid: `installment:${inst.id}`,
      id: inst.id,
      kind: 'installment',
      category: 'monthly',
      description: inst.description || '',
      normalizedDescription: normalizeSearchText(inst.description),
      amount: displayAmount,
      amountCents,
      totalAmount: isMulti ? roundCurrency(inst.totalAmount) : null,
      candidateCents,
      isOutflow: !isIncome,
      isInflow: isIncome,
      isPending: false,
      isPaid,
      isFuture,
      source: isMeal ? 'meal' : 'credit',
      cycleId: isActive ? selectedCycleId : inst.startCycleId,
      cycleShort: startShort,
      cycleLong: startLong,
      endShort,
      weekNumber: null,
      isInSelectedCycle: isActive,
      dateLabel: isMulti && endShort ? `${startShort} → ${endShort}` : startLong,
      dateTimestamp:
        parseSafeTimestamp(inst.createdAt) || cycleIdToTimestamp(inst.startCycleId),
      subtitle,
      badgeText,
      searchCorpus: normalizeSearchText(
        [
          inst.description,
          startShort,
          startLong,
          endShort,
          endLong,
          modalityKeywords,
          isMeal ? 'vr vale refeicao' : 'cartao credito',
          isPaid ? 'quitado concluido encerrado' : '',
          isFuture ? 'agendado futuro breve' : ''
        ].join(' ')
      ),
      rawItem: inst
    });
  });

  // 4. Dinheiro a receber / Dívidas pendentes
  pendingIncomes.forEach((item) => {
    const amount = roundCurrency(item.amount);
    const amountCents = toCents(amount);
    const fullDate = formatFullDate(item.date);
    const shortDate = formatShortDayMonth(item.date);

    index.push({
      uid: `pending:${item.id}`,
      id: item.id,
      kind: 'pending',
      category: 'pending',
      description: item.description || '',
      normalizedDescription: normalizeSearchText(item.description),
      amount,
      amountCents,
      candidateCents: [amountCents],
      isOutflow: false,
      isInflow: false,
      isPending: true,
      source: null,
      cycleId: null,
      cycleShort: null,
      cycleLong: null,
      weekNumber: null,
      isInSelectedCycle: true,
      dateLabel: fullDate,
      dateTimestamp: parseSafeTimestamp(item.date),
      subtitle: fullDate ? `A receber • ${fullDate}` : 'A receber',
      badgeText: null,
      searchCorpus: normalizeSearchText(
        [
          item.description,
          fullDate,
          shortDate,
          'receber pendente divida emprestimo cobranca saldo'
        ].join(' ')
      ),
      rawItem: item
    });
  });

  return index;
};

/**
 * Executa a busca global com filtros, pontuação por relevância, agrupamento e somatórios em centavos.
 */
export const executeGlobalSearch = (
  index,
  { query = '', scope = 'all', category = 'all', sourceFilter = 'all' } = {}
) => {
  const tokens = tokenizeQuery(query);

  // 1. Filtra por escopo (todos os meses vs ciclo atual), origem (VR) e consulta
  const matched = [];

  for (const item of index) {
    if (scope === 'cycle' && !item.isInSelectedCycle) continue;
    if (sourceFilter === 'meal' && item.source !== 'meal') continue;

    let score = 0;
    let allTokensMatch = true;

    for (const token of tokens) {
      if (token.type === 'range') {
        if (!matchesRangeToken(token, item.candidateCents)) {
          allTokensMatch = false;
          break;
        }
        score += 30;
      } else if (token.type === 'money') {
        const moneyScore = scoreMoneyToken(token, item.candidateCents);
        const textFallback =
          item.normalizedDescription.includes(token.raw)
            ? 50
            : item.searchCorpus.includes(token.raw)
              ? 15
              : 0;
        const bestTokenScore = Math.max(moneyScore, textFallback);
        if (bestTokenScore === 0) {
          allTokensMatch = false;
          break;
        }
        score += bestTokenScore;
      } else {
        let tokenScore = 0;
        if (item.normalizedDescription.startsWith(token.raw)) {
          tokenScore = 70;
        } else if (item.normalizedDescription.includes(token.raw)) {
          tokenScore = 45;
        } else if (item.searchCorpus.includes(token.raw)) {
          tokenScore = 15;
        }

        if (tokenScore === 0) {
          allTokensMatch = false;
          break;
        }
        score += tokenScore;
      }
    }

    if (!allTokensMatch) continue;

    // Leve prioridade para itens ativos no ciclo atual em caso de empate
    if (item.isInSelectedCycle) score += 5;

    matched.push({ ...item, score });
  }

  // Contagens por categoria ANTES do filtro de categoria (para os chips)
  const counts = {
    all: matched.length,
    expenses: 0,
    incomes: 0,
    monthly: 0,
    pending: 0
  };

  for (const item of matched) {
    counts[item.category] += 1;
  }

  // 2. Aplica filtro de categoria selecionada e ordena por relevância + recência
  const filtered = (
    category === 'all' ? matched : matched.filter((item) => item.category === category)
  ).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.dateTimestamp - a.dateTimestamp;
  });

  // 3. Totais exatos em centavos para a faixa de resumo dos resultados
  let outflowCents = 0;
  let inflowCents = 0;
  let pendingCents = 0;

  for (const item of filtered) {
    if (item.isPending) {
      pendingCents += item.amountCents;
    } else if (item.isInflow) {
      inflowCents += item.amountCents;
    } else if (item.isOutflow) {
      outflowCents += item.amountCents;
    }
  }

  // 4. Agrupamento ordenado por seção
  const sectionDefs = [
    { key: 'expenses', title: 'Gastos', tone: 'expense' },
    { key: 'incomes', title: 'Saldo Novo & Extras', tone: 'income' },
    { key: 'monthly', title: 'Lançamentos do Mês', tone: 'monthly' },
    { key: 'pending', title: 'Dinheiro a Receber', tone: 'pending' }
  ];

  const sections = [];
  for (const def of sectionDefs) {
    const items = filtered.filter((item) => item.category === def.key);
    if (items.length === 0) continue;

    const sectionCents = items.reduce((acc, curr) => {
      if (def.key === 'monthly') {
        return acc + (curr.isInflow ? curr.amountCents : -curr.amountCents);
      }
      return acc + curr.amountCents;
    }, 0);

    sections.push({
      ...def,
      items,
      subtotalCents: sectionCents,
      subtotal: fromCents(Math.abs(sectionCents)),
      subtotalIsPositive: def.key === 'incomes' || (def.key === 'monthly' && sectionCents > 0)
    });
  }

  return {
    items: filtered,
    sections,
    counts,
    summary: {
      totalCount: filtered.length,
      outflow: fromCents(outflowCents),
      outflowCents,
      inflow: fromCents(inflowCents),
      inflowCents,
      pending: fromCents(pendingCents),
      pendingCents
    }
  };
};

/**
 * Divide um texto em segmentos para destacar correspondências ignorando acentos e maiúsculas.
 */
export const getHighlightSegments = (text, query) => {
  const source = String(text || '');
  if (!source) return [{ text: '', match: false }];

  const terms = tokenizeQuery(query)
    .filter((t) => t.type === 'text' && t.raw.length > 0)
    .map((t) => t.raw);

  if (terms.length === 0) return [{ text: source, match: false }];

  // Mapeia cada caractere normalizado de volta ao índice original
  const normChars = [];
  const indexMap = [];
  for (let i = 0; i < source.length; i++) {
    const stripped = source[i]
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    for (let j = 0; j < stripped.length; j++) {
      normChars.push(stripped[j]);
      indexMap.push(i);
    }
  }
  const normalizedFull = normChars.join('');

  const ranges = [];
  for (const term of terms) {
    let pos = 0;
    while (pos < normalizedFull.length) {
      const found = normalizedFull.indexOf(term, pos);
      if (found === -1) break;
      const startOrig = indexMap[found];
      const endOrig = indexMap[found + term.length - 1] + 1;
      ranges.push([startOrig, endOrig]);
      pos = found + term.length;
    }
  }

  if (ranges.length === 0) return [{ text: source, match: false }];

  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [ranges[0]];
  for (let i = 1; i < ranges.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = ranges[i];
    if (curr[0] <= prev[1]) {
      prev[1] = Math.max(prev[1], curr[1]);
    } else {
      merged.push(curr);
    }
  }

  const segments = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      segments.push({ text: source.slice(cursor, start), match: false });
    }
    segments.push({ text: source.slice(start, end), match: true });
    cursor = end;
  }
  if (cursor < source.length) {
    segments.push({ text: source.slice(cursor), match: false });
  }

  return segments;
};
