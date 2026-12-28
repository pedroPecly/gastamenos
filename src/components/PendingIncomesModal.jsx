import { useState, useCallback } from 'react';
import { X, HandCoins, CheckCircle2, Trash2, Plus, CreditCard, Utensils } from 'lucide-react';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import { useModalDismiss } from '../hooks/useModalDismiss';
import { formatCurrency, toCents, fromCents } from '../utils/money';
import CurrencyInput from './CurrencyInput';
import ClearableTextInput from './ClearableTextInput';

export default function PendingIncomesModal({ isOpen, onClose }) {
  const { pendingIncomes, addPendingIncome, deletePendingIncome, receivePendingIncome, weeklyData, hasMeal } = useFinance();
  const { showToast } = useToast();

  const [isAdding, setIsAdding] = useState(false);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  
  // Estado do fluxo de recebimento
  const [receivingId, setReceivingId] = useState(null);
  const [receiveWeek, setReceiveWeek] = useState('');
  const [receiveSource, setReceiveSource] = useState('credit');
  const [showMealSelector, setShowMealSelector] = useState(false);

  const showSourceSelector = hasMeal || receiveSource === 'meal' || showMealSelector;

  const defaultWeek = weeklyData.find(w => w.status === 'current')?.weekNumber || (weeklyData[0]?.weekNumber || 1);
  const effectiveReceiveWeek =
    receiveWeek === 'month'
      ? 'month'
      : (receiveWeek && weeklyData.some(w => w.weekNumber === Number(receiveWeek))
        ? receiveWeek
        : defaultWeek);
  const pendingTotal = fromCents(
    pendingIncomes.reduce((acc, curr) => acc + toCents(curr.amount), 0)
  );

  const handleClose = useCallback(() => {
    setIsAdding(false);
    setReceivingId(null);
    setDescription('');
    setAmount('');
    setDate('');
    setReceiveWeek('');
    setReceiveSource('credit');
    setShowMealSelector(false);
    onClose();
  }, [onClose]);

  const { handleBackdropClick } = useModalDismiss(isOpen, handleClose);

  if (!isOpen) return null;

  const handleAdd = (e) => {
    e.preventDefault();
    if (description && Number(amount) > 0) {
      addPendingIncome({
        description,
        amount: Number(amount),
        date: date ? new Date(`${date}T12:00:00`).toISOString() : undefined // Evita fuso horário adiantando a data
      });
      setDescription('');
      setAmount('');
      setDate('');
      setIsAdding(false);
    }
  };

  const handleReceiveSubmit = (e, id) => {
    e.preventDefault();
    if (effectiveReceiveWeek) {
      const targetAllocation = effectiveReceiveWeek === 'month' ? 'month' : Number(effectiveReceiveWeek);
      receivePendingIncome(id, targetAllocation, receiveSource);
      showToast({
        message:
          targetAllocation === 'month'
            ? 'Valor recebido e diluído no mês inteiro!'
            : `Valor recebido na Semana ${targetAllocation}!`,
        type: 'success',
        duration: 3000
      });
      setReceivingId(null);
      setReceiveWeek('');
      setReceiveSource('credit');
      setShowMealSelector(false);
    }
  };

  return (
    <div
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 dark:bg-black/60 backdrop-blur-sm transition-opacity px-0 sm:p-4"
    >
      <div className="bg-white dark:bg-gray-900 w-full sm:max-w-lg md:max-w-xl rounded-t-3xl sm:rounded-3xl shadow-2xl transform transition-transform animate-slide-up flex flex-col max-h-[90vh] overflow-hidden border border-transparent dark:border-gray-800">
        
        {/* Cabeçalho */}
        <div className="flex justify-between items-center p-6 sm:p-8 pb-5 shrink-0 border-b border-gray-100 dark:border-gray-800">
          <div className="flex flex-col">
            <h3 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <HandCoins className="text-amber-500" /> Dinheiro a Receber
            </h3>
            {pendingIncomes.length > 0 && (
              <span className="text-sm font-semibold text-amber-500 mt-1">
                Total acumulado: {formatCurrency(pendingTotal)}
              </span>
            )}
          </div>
          <button onClick={handleClose} className="p-2 bg-gray-100 dark:bg-gray-800 rounded-full text-gray-500 dark:text-gray-400 active:scale-95 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Corpo */}
        <div className="overflow-y-auto p-6 sm:p-8 pt-5 flex-1 bg-gray-50/50 dark:bg-gray-900/50">
          
          {/* Formulário de Cadastro */}
          {isAdding ? (
            <form onSubmit={handleAdd} className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm mb-6 animate-fade-in">
              <h4 className="text-sm font-bold text-gray-800 dark:text-gray-200 mb-4">Novo valor a receber</h4>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase">Descrição</label>
                  <ClearableTextInput
                    value={description}
                    onChange={setDescription}
                    className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700 rounded-xl p-3 focus:ring-2 focus:ring-amber-500 outline-none text-sm text-gray-900 dark:text-white"
                    placeholder="Ex: perilo como sempre"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase">Valor</label>
                  <div className="relative">
                    <span className="absolute left-3 top-3 text-gray-400 dark:text-gray-500 font-semibold text-sm">R$</span>
                    <CurrencyInput
                      value={amount}
                      onChange={(val) => setAmount(val)}
                      className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700 rounded-xl p-3 pl-10 focus:ring-2 focus:ring-amber-500 outline-none text-sm font-semibold text-gray-900 dark:text-white"
                      placeholder="0,00"
                      required
                    />
                  </div>
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase">
                    Data da Dívida <span className="text-[10px] text-gray-400 normal-case font-normal">(Opcional)</span>
                  </label>
                  <div className="relative min-w-0 overflow-hidden rounded-xl">
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="block w-full min-w-0 max-w-full box-border appearance-none min-h-[46px] bg-gray-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700 rounded-xl p-3 focus:ring-2 focus:ring-amber-500 outline-none text-sm text-gray-900 dark:text-white dark:[color-scheme:dark]"
                    />
                  </div>
                </div>
                <div className="flex gap-2 pt-2">
                  <button type="button" onClick={() => setIsAdding(false)} className="flex-1 py-3 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl font-bold text-sm">Cancelar</button>
                  <button type="submit" className="flex-1 py-3 bg-amber-500 text-white rounded-xl font-bold text-sm shadow-md shadow-amber-500/20">Salvar</button>
                </div>
              </div>
            </form>
          ) : (
            <button 
              onClick={() => setIsAdding(true)}
              className="w-full flex items-center justify-center gap-2 py-4 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-2xl text-gray-500 dark:text-gray-400 font-bold hover:border-amber-400 hover:text-amber-500 dark:hover:border-amber-500 dark:hover:text-amber-400 transition-colors mb-6"
            >
              <Plus size={18} /> Registrar Dinheiro Pendente
            </button>
          )}

          {/* Lista */}
          <div className="space-y-3">
            {pendingIncomes.length === 0 ? (
              <div className="text-center py-8 text-gray-400 dark:text-gray-500 text-sm">
                Ninguém está te devendo dinheiro no momento.
              </div>
            ) : (
              pendingIncomes.map(item => (
                <div key={item.id} className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm flex flex-col gap-3">
                  
                  {receivingId === item.id ? (
                    <form onSubmit={(e) => handleReceiveSubmit(e, item.id)} className="space-y-3 animate-fade-in">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-sm font-bold text-gray-800 dark:text-gray-200">Recebendo: {item.description}</span>
                        <span className="text-emerald-500 font-bold">+{formatCurrency(item.amount)}</span>
                      </div>
                      
                      <div className={showSourceSelector ? 'grid grid-cols-2 gap-3' : 'space-y-2'}>
                        {showSourceSelector && (
                          <div>
                            <label className="block text-[10px] font-semibold text-gray-500 dark:text-gray-400 mb-1 uppercase">Destino</label>
                            <div className="flex gap-1 bg-gray-100 dark:bg-gray-900 p-1 rounded-lg">
                              <button
                                type="button"
                                onClick={() => setReceiveSource('credit')}
                                className={`flex-1 flex justify-center py-1.5 rounded-md transition-colors ${receiveSource === 'credit' ? 'bg-white dark:bg-gray-700 shadow-sm text-gray-800 dark:text-white' : 'text-gray-400'}`}
                                title="Cartão/Ciclo"
                              >
                                <CreditCard size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setReceiveSource('meal')}
                                className={`flex-1 flex justify-center py-1.5 rounded-md transition-colors ${receiveSource === 'meal' ? 'bg-white dark:bg-gray-700 shadow-sm text-orange-500' : 'text-gray-400'}`}
                                title="Vale Refeição (VR)"
                              >
                                <Utensils size={14} />
                              </button>
                            </div>
                          </div>
                        )}

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[10px] font-semibold text-gray-500 dark:text-gray-400 uppercase">Onde aplicar</label>
                            {!showSourceSelector && (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowMealSelector(true);
                                  setReceiveSource('meal');
                                }}
                                className="text-[10px] font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-0.5"
                              >
                                <Utensils size={10} /> Receber no VR
                              </button>
                            )}
                          </div>
                          <select 
                            value={effectiveReceiveWeek} 
                            onChange={(e) => setReceiveWeek(e.target.value)}
                            className="w-full bg-gray-100 dark:bg-gray-900 border-0 rounded-lg p-1.5 text-xs font-semibold text-gray-800 dark:text-gray-200 outline-none focus:ring-1 focus:ring-emerald-500 h-[28px]"
                          >
                            <option value="month">Mês inteiro (diluído)</option>
                            {weeklyData.map(w => (
                              <option key={w.weekNumber} value={w.weekNumber}>Semana {w.weekNumber}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex gap-2 pt-1">
                        <button type="button" onClick={() => setReceivingId(null)} className="flex-1 py-2 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-lg text-xs font-bold">Cancelar</button>
                        <button type="submit" className="flex-1 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1">
                          <CheckCircle2 size={14} /> Confirmar
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex justify-between items-start">
                        <div>
                          <h5 className="font-bold text-gray-800 dark:text-gray-200 leading-tight">{item.description}</h5>
                          <p className="text-xs text-gray-400 mt-1">Registrado em {new Date(item.date).toLocaleDateString('pt-BR')}</p>
                        </div>
                        <span className="font-bold text-amber-500 bg-amber-50 dark:bg-amber-900/20 px-2.5 py-1 rounded-lg text-sm">
                          {formatCurrency(item.amount)}
                        </span>
                      </div>
                      
                      <div className="flex gap-2 mt-1 border-t border-gray-50 dark:border-gray-700/50 pt-3">
                        <button 
                          onClick={() => setReceivingId(item.id)}
                          className="flex-1 py-2 bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <HandCoins size={14} /> Receber Agora
                        </button>
                        <button 
                          onClick={() => deletePendingIncome(item.id)}
                          className="p-2 bg-red-50 text-red-500 dark:bg-red-900/10 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-xl transition-colors"
                          title="Excluir"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </>
                  )}

                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
