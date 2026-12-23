import { useRef, useLayoutEffect } from 'react';

const MAX_DIGITS = 11; // Limite seguro até R$ 999.999.999,99 sem perder precisão em centavos

const displayFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const formatCurrencyValue = (val) => {
  if (val === '' || val === null || val === undefined) return '';
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '';
  return displayFormatter.format(num);
};

export default function CurrencyInput({
  value,
  onChange,
  className,
  placeholder = '0,00',
  required = false,
  autoFocus = false
}) {
  const inputRef = useRef(null);
  const formattedValue = formatCurrencyValue(value);

  // Reposiciona o cursor no final de forma síncrona após o React atualizar o valor formatado no DOM
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input || document.activeElement !== input) return;
    const len = input.value.length;
    try {
      input.setSelectionRange(len, len);
    } catch {
      // Ignora caso o navegador não suporte setSelectionRange
    }
  }, [formattedValue]);

  const handleChange = (e) => {
    // Extrai apenas os dígitos e aplica teto seguro
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, MAX_DIGITS);

    if (digitsOnly === '') {
      onChange('');
      return;
    }

    const cents = parseInt(digitsOnly, 10);
    // Ao apagar até zerar (0,00), limpa o campo para liberar o placeholder e a validação required
    if (!Number.isFinite(cents) || cents <= 0) {
      onChange('');
      return;
    }

    onChange((cents / 100).toFixed(2));
  };

  const handleFocusOrClick = (e) => {
    // Mantém o cursor no final ao tocar no campo (preservando seleção completa como Ctrl+A)
    const input = e.target;
    if (input.selectionStart === input.selectionEnd) {
      const len = input.value.length;
      try {
        input.setSelectionRange(len, len);
      } catch {
        // Ignora caso o navegador não suporte setSelectionRange
      }
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      value={formattedValue}
      onChange={handleChange}
      onFocus={handleFocusOrClick}
      onClick={handleFocusOrClick}
      className={className}
      placeholder={placeholder}
      required={required}
      autoFocus={autoFocus}
    />
  );
}
