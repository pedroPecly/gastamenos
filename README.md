# GastaMenos 💰

O **GastaMenos** é um aplicativo web progressivo (**PWA**) de controle financeiro pessoal pensado para uso rápido no celular. Em vez de gráficos complexos ou dezenas de categorias, ele responde em poucos segundos à pergunta mais importante do dia a dia:

> **Quanto eu ainda posso gastar nesta semana sem estourar meu mês nem invadir minha meta de economia?**

---

## Funcionalidades Principais

### Controle Semanal & Ciclo Financeiro
- **Ciclo flexível por mês:** configure o dia de fechamento da fatura (ex.: dia 28) ou utilize o mês civil (dia 1 até o último dia do mês), com transição contínua de datas sem sobreposições nem lacunas entre ciclos.
- **Orçamento semanal inteligente:** divide automaticamente o saldo disponível entre as semanas do ciclo no modo **Igual por Semana** (agrupando sobras finais de até 3 dias) ou **Proporcional aos Dias**, salvo de forma independente por ciclo.
- **Redistribuição transparente em centavos inteiros:** todo o motor financeiro opera em centavos inteiros com distribuição euclidiana de resto (*Largest Remainder*), evitando erros de arredondamento (`R$ 0,01` fantasma ou `-R$ 0,00`). Sobras de semanas encerradas aumentam as semanas ativas e estouros da semana atual são absorvidos uma única vez pelas semanas futuras — exibindo no card a origem exata do ajuste.
- **Foco na semana atual:** destaca a semana ativa no topo da tela, mostra a **média livre diária** para os dias restantes da semana e recolhe automaticamente semanas encerradas em um resumo expansível.
- **Economia Blindada:** separa sua meta de economia antes de calcular o orçamento semanal e alerta imediatamente caso os gastos do cartão/ciclo comecem a consumir esse valor.

### Cartão/Ciclo Unificado & Vale Refeição (VR / VA)
- **Saldo único mensal + benefício integrado:** unifica o orçamento regular no ciclo mensal e integra opcionalmente o saldo de **Vale Refeição / Alimentação (VR/VA)**.
- **Fluxo realista de VR:** saldo positivo não gasto avança automaticamente para o próximo ciclo, atualizações de saldo no meio do mês não descontam gastos já lançados em duplicidade, e o seletor `Cartão | VR` permanece oculto para quem não usa VR (com ativação rápida em 1 toque).
- **Fatura inicial opcional:** opção recolhida (*"Comecei no meio do mês"*) para abater gastos já ocorridos antes do início do uso do aplicativo, exibida com transparência no detalhamento do ciclo e na planilha.

### Lançamentos Semanais, Mensais & Dinheiro a Receber
- **Lançamentos rápidos por semana:** adicione despesas ou receitas extras pelo botão `+` ou diretamente dentro de qualquer semana expandida, com chips de **sugestões rápidas** baseados no seu histórico, edição em 1 toque e **Toast com Desfazer** ao excluir.
- **Parcelamentos, Contas Fixas & Compras em 1x:** cadastre compromissos mensais em `1x`, parcelados (`2x` a `72x`, com divisão exata de centavos) ou contas fixas recorrentes (com opção de **encerrar a partir do mês atual** preservando o histórico anterior).
- **Dinheiro Extra no Mês Inteiro (serviço inverso):** registre entradas extras (`1x`, parceladas ou renda fixa mensal) no Cartão ou VR, diluídas automaticamente em todas as semanas do ciclo.
- **Dinheiro a Receber (Dívidas pendentes):** controle valores que terceiros te devem e, ao confirmar o recebimento, escolha aplicar em uma semana específica ou **diluído no mês inteiro**.

### Relatórios, Privacidade & Experiência
- **Offline-First & Privado:** todos os dados ficam armazenados localmente no dispositivo (`localStorage`), sem servidores externos.
- **Planilha Excel (`.xlsx`) completa:** exportação em duas abas (**Resumo do Ciclo** e **Movimentações**), incluindo gastos semanais, parcelamentos, contas fixas, compras em 1x, extras mensais e fatura inicial, com totais separados entre Cartão e VR.
- **Backup & Restauração JSON:** exporte e restaure todo o seu histórico com facilidade.
- **Tema Claro/Escuro & Ergonomia:** suporte completo a Dark Mode, cabeçalho compacto com detalhamento expansível em 1 toque, botão **Hoje** para voltar ao ciclo atual e fechamento de modais via tecla `ESC` ou clique fora.

---

## Tecnologias Utilizadas

- **React 19**
- **Vite 8**
- **Tailwind CSS 3**
- **Lucide React** (ícones)
- **SheetJS (`xlsx`)** (exportação de planilhas Excel com carregamento sob demanda)
- **Vite PWA Plugin** (suporte a instalação PWA e cache offline)

---

## Estrutura do Projeto

```text
src/
├── components/
│   ├── AddExpenseModal.jsx       # Modal de criação e edição de despesas/receitas semanais
│   ├── ClearableTextInput.jsx    # Campo de texto com botão X para limpar rapidamente
│   ├── CurrencyInput.jsx         # Input monetário em BRL com máscara segura
│   ├── DashboardHeader.jsx       # Cabeçalho compacto, saldo livre e resumo expansível
│   ├── InitialSetupModal.jsx     # Onboarding rápido e configurações em abas (Orçamento, Preferências, Dados)
│   ├── InstallmentsModal.jsx     # Parcelamentos, compras 1x, contas fixas e dinheiro extra mensal
│   ├── PendingIncomesModal.jsx   # Controle e recebimento de dívidas pendentes
│   ├── TransactionItem.jsx       # Item de lançamento com edição e exclusão com Desfazer
│   └── WeeklyCard.jsx            # Card semanal com progresso real, ajustes e média diária
├── contexts/
│   ├── FinanceContext.jsx        # Provedor global do estado financeiro
│   └── ToastContext.jsx          # Sistema de notificações Toast com ação de Desfazer
├── hooks/
│   ├── useFinance.js             # Motor de estado, migrações, rolagem de VR e cálculos do ciclo
│   ├── useModalDismiss.js        # Fechamento de modais com tecla ESC e clique no backdrop
│   └── useTheme.js               # Alternância e persistência de tema claro/escuro
└── utils/
    ├── dateEngine.js             # Motor de ciclos, semanas, parcelas e rateio semanal
    └── money.js                  # Aritmética em centavos inteiros e distribuição euclidiana
```

---

## Como Rodar Localmente

### 1. Clonar o repositório
```bash
git clone https://github.com/pedroPecly/gastamenos.git
cd gastamenos
```

### 2. Instalar dependências
Certifique-se de ter o **Node.js 18+** instalado:
```bash
npm install
```

### 3. Executar em ambiente de desenvolvimento
```bash
npm run dev
```
A aplicação estará disponível localmente (por padrão em `http://localhost:5173`).

### 4. Lint, Build de Produção e Preview
```bash
npm run lint
npm run build
npm run preview
```

---

## Contribuindo

Se desejar contribuir, faça um _fork_ do repositório, crie uma _branch_ com suas alterações e abra um _Pull Request_.
