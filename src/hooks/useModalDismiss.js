import { useEffect } from 'react';

/**
 * Gerencia o fechamento de modais pela tecla ESC e por clique no fundo (backdrop).
 */
export function useModalDismiss(isOpen, onClose, enabled = true) {
  useEffect(() => {
    if (!isOpen || !enabled) return;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, enabled]);

  const handleBackdropClick = (event) => {
    if (enabled && event.target === event.currentTarget) {
      onClose();
    }
  };

  return { handleBackdropClick };
}
