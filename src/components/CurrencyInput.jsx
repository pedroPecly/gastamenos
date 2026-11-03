export default function CurrencyInput({ value, onChange, className, placeholder = "0,00", required = false }) {
  const handleChange = (e) => {
    // Extrai apenas os números do valor digitado
    const digitsOnly = e.target.value.replace(/\D/g, '');
    
    if (digitsOnly === '') {
      onChange('');
      return;
    }

    // Divide por 100 para transformar em decimal (ex: "123" vira 1.23)
    const numericValue = parseInt(digitsOnly, 10) / 100;
    
    // Converte para string com ponto decimal fixo (ex: "1.23")
    onChange(numericValue.toFixed(2));
  };

  const formatDisplay = (val) => {
    if (!val || isNaN(val)) return '';
    return new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(val);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      value={formatDisplay(value)}
      onChange={handleChange}
      className={className}
      placeholder={placeholder}
      required={required}
    />
  );
}
