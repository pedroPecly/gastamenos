import { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, Info, RotateCcw, X } from 'lucide-react';

const ToastContext = createContext();

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  const dismissToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(({ message, type = 'info', actionLabel = null, onAction = null, duration = 4500 }) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const id = crypto.randomUUID();
    setToast({ id, message, type, actionLabel, onAction });

    if (duration > 0) {
      timerRef.current = setTimeout(() => {
        setToast(prev => (prev?.id === id ? null : prev));
        timerRef.current = null;
      }, duration);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleActionClick = () => {
    const action = toast?.onAction;
    dismissToast();
    if (action) action();
  };

  const Icon =
    toast?.type === 'success'
      ? CheckCircle2
      : toast?.type === 'error'
        ? AlertTriangle
        : Info;

  const iconColor =
    toast?.type === 'success'
      ? 'text-emerald-400'
      : toast?.type === 'error'
        ? 'text-red-400'
        : 'text-blue-400';

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 sm:bottom-6 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-md pointer-events-auto animate-slide-up"
        >
          <div className="bg-gray-900/95 dark:bg-gray-800/95 backdrop-blur-md text-white px-4 py-3 rounded-2xl shadow-xl border border-gray-800 dark:border-gray-700 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon size={18} className={`${iconColor} shrink-0`} />
              <span className="text-xs sm:text-sm font-medium leading-snug truncate">
                {toast.message}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={handleActionClick}
                  className="px-2.5 py-1.5 bg-white/15 hover:bg-white/25 text-white text-xs font-bold rounded-lg flex items-center gap-1 active:scale-95 transition-all"
                >
                  <RotateCcw size={12} />
                  {toast.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={dismissToast}
                className="p-1 text-gray-400 hover:text-white rounded-lg transition-colors"
                aria-label="Fechar aviso"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast deve ser usado dentro de um ToastProvider');
  }
  return context;
}
