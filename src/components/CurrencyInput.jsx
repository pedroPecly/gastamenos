const MAX_DIGITS = 11; // Limite seguro até R$ 999.999.999,99 sem perder precisão em centavos

const displayFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

export default function CurrencyInput({
  value,
  onChange,
  className,
  placeholder = '0,00',
  required = false,
  autoFocus = false
}) {
  const moveCaretToEnd = (input) => {
    if (!input) return;
    const len = input.value.length;
    requestAnimationFrame(() => {
      try {
        input.setSelectionRange(len, len);
      } catch {
        // Ignora caso o tipo de input não suporte seleção em algum navegador
      }
    });
  };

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
    moveCaretToEnd(e.target);
  };

  const handleFocusOrClick = (e) => {
    // Mantém o cursor no final para evitar deslocamento acidental das casas decimais
    const input = e.target;
    if (input.selectionStart === input.selectionEnd) {
      moveCaretToEnd(input);
    }
  };

  const formatDisplay = (val) => {
    if (val === '' || val === null || val === undefined) return '';
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return '';
    return displayFormatter.format(num);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      value={formatDisplay(value)}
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
