import { useRef, useCallback } from 'react';
import { X } from 'lucide-react';

/**
 * Campo de texto com botão "X" para limpar rapidamente o conteúdo mantendo o foco ativo.
 */
export default function ClearableTextInput({
  ref,
  value,
  onChange,
  className = '',
  placeholder = '',
  required = false,
  ...rest
}) {
  const inputRef = useRef(null);
  const hasValue = Boolean(value && String(value).length > 0);

  const setRefs = useCallback((node) => {
    inputRef.current = node;
    if (typeof ref === 'function') {
      ref(node);
    } else if (ref && typeof ref === 'object') {
      ref.current = node;
    }
  }, [ref]);

  const handleClear = () => {
    onChange('');
    inputRef.current?.focus();
  };

  return (
    <div className="relative">
      <input
        ref={setRefs}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${className} ${hasValue ? 'pr-10' : ''}`}
        placeholder={placeholder}
        required={required}
        {...rest}
      />
      {hasValue && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClear}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-200 hover:bg-gray-200/70 dark:hover:bg-gray-700/70 active:scale-90 transition-all"
          aria-label="Limpar campo"
          title="Limpar campo"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}
