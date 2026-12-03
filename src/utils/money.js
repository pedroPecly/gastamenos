const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL'
});

/**
 * Converte um número monetário ou string numérica para centavos inteiros.
 */
export const toCents = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  const c = Math.round(n * 100);
  return c === 0 ? 0 : c;
};

/**
 * Converte centavos inteiros de volta para valor decimal em BRL sem gerar -0.
 */
export const fromCents = (cents) => {
  const r = Math.round(Number(cents) || 0);
  return r === 0 ? 0 : r / 100;
};

/**
 * Arredonda qualquer valor monetário numérico para precisão exata de 2 casas decimais.
 */
export const roundCurrency = (value) => fromCents(toCents(value));

/**
 * Formata um valor em BRL sem jamais produzir "-R$ 0,00" por resíduos de ponto flutuante.
 */
export const formatCurrency = (value) => currencyFormatter.format(roundCurrency(value));

/**
 * Distribui centavos inteiros entre faixas ponderadas usando quociente euclidiano
 * e maior resto, garantindo que a soma das partes seja estritamente igual a totalCents.
 */
export const allocateCents = (totalCents, weights) => {
  if (!Array.isArray(weights) || weights.length === 0) return [];

  const totalWeight = weights.reduce((sum, w) => sum + (Number(w) || 0), 0);
  if (totalWeight <= 0) return weights.map(() => 0);

  const roundedTotal = Math.round(Number(totalCents) || 0);
  if (roundedTotal === 0) return weights.map(() => 0);

  const sign = roundedTotal < 0 ? -1 : 1;
  const absTotal = Math.abs(roundedTotal);

  const items = weights.map((rawWeight, index) => {
    const w = Math.max(0, Number(rawWeight) || 0);
    const num = absTotal * w;
    const quotient = Math.floor(num / totalWeight);
    const remainder = num % totalWeight;
    return { index, quotient, remainder };
  });

  const allocatedSum = items.reduce((sum, item) => sum + item.quotient, 0);
  const leftover = absTotal - allocatedSum;

  const sortedByRemainder = [...items].sort(
    (a, b) => b.remainder - a.remainder || a.index - b.index
  );

  for (let i = 0; i < leftover; i++) {
    sortedByRemainder[i].quotient += 1;
  }

  return items.map((item) => (item.quotient === 0 ? 0 : sign * item.quotient));
};
