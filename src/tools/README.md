# Tools Structure

Este diretório contém a implementação modular das ferramentas do ChatAgent, organizadas por tópico para melhor manutenibilidade.

## Estrutura dos Arquivos

### `memory.js`

Ferramentas relacionadas à memória e insights:

- `saveToMemory()` - Salva insights e memórias de longo prazo

### `anamnesis.js`

Ferramentas para coleta e gerenciamento da anamnese:

- `saveAnamnesisData()` - Salva dados da anamnese progressivamente
- `markAnamnesisComplete()` - Marca anamnese como completa
- `checkAnamnesisStatus()` - Verifica status atual da anamnese
- `saveAnamnesisToAgent()` - Salva anamnese no SQL do agente

### `tasks.js`

Ferramentas para gerenciamento de tarefas e atividades:

- `createTask()` - Cria tarefas de cura
- `createScheduleActivity()` - Agenda atividades de bem-estar
- `checkWeeklyAiSuggestionLimits()` - Verifica limites semanais de sugestões
- `getUserTasks()` - Obtém tarefas existentes do usuário
- `getUserScheduledActivities()` - Obtém atividades agendadas

### `acquaintances.js`

Ferramentas para gerenciamento de pessoas conhecidas:

- `saveAcquaintance()` - Salva informações sobre pessoas mencionadas
- `getKnownPeople()` - Recupera pessoas conhecidas
- `findPersonByReference()` - Busca pessoas por referência indireta

### `reminders.js`

Ferramentas para lembretes e notificações:

- `scheduleReminder()` - Agenda lembretes
- `getScheduledReminders()` - Lista lembretes agendados
- `cancelReminder()` - Cancela lembretes
- `checkPendingNotifications()` - Verifica notificações pendentes

### `therapy-sessions.js`

Ferramentas para sessões terapêuticas formais:

- `startTherapySession()` - Inicia sessão terapêutica
- `endTherapySession()` - Finaliza sessão com resumo
- `scheduleTherapySession()` - Agenda sessão futura
- `checkWeeklySessionStatus()` - Verifica status da sessão semanal

### `index.js`

Arquivo principal que combina todas as ferramentas e exporta a função `buildTools()`.

## Como Usar

```javascript
import { buildTools } from './tools/index.js';

const agent = /* sua instância do agente */;
const tools = buildTools(agent);

// Agora você tem acesso a todas as ferramentas
console.log(Object.keys(tools));
```

## Vantagens da Modularização

1. **Organização**: Cada categoria de ferramentas tem seu próprio arquivo
2. **Manutenibilidade**: Mais fácil de encontrar e editar ferramentas específicas
3. **Reutilização**: Funções auxiliares podem ser compartilhadas
4. **Testabilidade**: Cada módulo pode ser testado independentemente
5. **Legibilidade**: Código mais limpo e organizado

## Adicionando Novas Ferramentas

Para adicionar uma nova ferramenta:

1. Identifique a categoria apropriada (ou crie uma nova)
2. Adicione a ferramenta no arquivo correspondente
3. Certifique-se de incluí-la no objeto de retorno da função `build*Tools()`
4. Se criou um novo arquivo, importe-o no `index.js`
