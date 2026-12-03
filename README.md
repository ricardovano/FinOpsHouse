# FinOps House

Portal financeiro da família: orçamento, gastos, reservas e contas em um painel único, com autenticação por membro e importação de extratos bancários.

## Stack

- **Next.js 16** (App Router, Turbopack, React 19)
- **TypeScript**
- **SQLite + Prisma 7** (driver adapter `better-sqlite3`)
- **Tailwind CSS 4** com um design system próprio (sem bibliotecas de UI)
- **lucide-react** para ícones
- **bcryptjs** para senhas e sessões no banco
- **zod** para validação das server actions e da ingestão

## Como rodar

Pré-requisito: Node.js 20.9 ou superior.

```bash
npm install

# copie as variáveis de ambiente
cp .env.example .env

# gera o Prisma Client, aplica as migrations e carrega os dados de demonstração
npm run setup

npm run dev
```

Abra [http://localhost:3200](http://localhost:3200).

### Credenciais de demonstração

| Membro | E-mail | Permissão |
| --- | --- | --- |
| Administrador | `admin@finopshouse.local` | Administrador |
| Membro Demo | `membro@finopshouse.local` | Membro |
| Leitor Demo 1 | `leitor1@finopshouse.local` | Somente leitura |
| Leitor Demo 2 | `leitor2@finopshouse.local` | Somente leitura |

Senha inicial: definida por `SEED_DEMO_PASSWORD` ou gerada aleatoriamente e exibida no console do seed.

O seed cria a casa **Casa de Demonstração**, 5 contas, categorias, orçamentos dos últimos 3 meses, 4 reservas, regras de categorização e cerca de 110 transações distribuídas em 4 meses.

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm start` | Serve o build |
| `npm run typecheck` | Checagem de tipos |
| `npm run lint` | ESLint |
| `npm test` | Testes unitários (`node --test` + tsx) |
| `npm run db:generate` | Gera o Prisma Client |
| `npm run db:migrate` | Cria/aplica migrations em desenvolvimento |
| `npm run db:seed` | Recarrega os dados de demonstração |
| `npm run db:reset` | Recria o banco do zero + seed |
| `npm run db:studio` | Prisma Studio |

## Estrutura

```
prisma/
  schema.prisma          # modelo de dados
  migrations/            # migrations versionadas
  seed.ts                # demo determinístico
src/
  app/
    (app)/               # área autenticada
      dashboard/         # KPIs, tendências, orçamento, últimas transações
      transactions/      # filtros, tabela, categoria inline, paginação
      budgets/           # limites por categoria + copiar mês anterior
      goals/             # reservas e aportes
      accounts/          # contas, saldos e histórico de importação
      import/            # assistente de importação (upload → preview → commit)
      categories/        # categorias e regras de categorização
      settings/          # casa, membros, permissões e senha
    actions/             # server actions (auth, contas, transações, etc.)
    api/
      events/            # SSE para atualização em tempo real
      import/            # preview e commit da ingestão
  components/            # UI, gráficos SVG, diálogos, sidebar
  lib/
    auth.ts              # sessões, guards e permissões
    finance.ts           # agregações usadas pelas páginas
    ingestion/           # adapters OFX/CSV/JSON + serviço de importação
    money.ts, dates.ts   # centavos e calendário (America/São_Paulo)
prisma.config.ts         # configuração do Prisma CLI
```

## Modelo financeiro

- Valores são **inteiros em centavos**. Negativo = saída, positivo = entrada.
- Datas de transação são normalizadas para **meia-noite UTC**; o mês corrente é calculado no fuso `America/Sao_Paulo`.
- **Transferências** entram no saldo das contas, mas ficam fora de receita, despesa e taxa de poupança. O filtro usa a categoria com `kind = TRANSFER`.
- O saldo de uma conta é `openingBalanceCents + soma das transações`, exceto em contas conectadas por Open Finance, que usam o saldo informado pelo banco (`externalBalanceCents`).
- Limites de orçamento são por categoria e por mês (chave única `categoryId + month`).

## Importação de extratos

Fluxo do MVP:

1. Upload em `/import` com a conta de destino.
2. `POST /api/import/preview` decodifica o arquivo, detecta o adapter e devolve uma prévia normalizada.
3. O assistente permite desmarcar linhas, ajustar categorias e ver duplicadas.
4. `POST /api/import/commit` grava tudo em transação, cria um `ImportBatch` e publica o evento SSE.

Adapters em `src/lib/ingestion/`:

- `ofx.ts` — OFX/QFX (tags `STMTTRN`, `DTPOSTED`, `TRNAMT`, `FITID`)
- `csv.ts` — CSV/TXT com detecção de separador, colunas e valores brasileiros; suporta débito/crédito separados
- `json.ts` — lista normalizada de transações, pensada para API/MCP

Deduplicação usa `externalId` por conta (`@@unique([accountId, externalId])`). O OFX usa o `FITID`; CSV/JSON geram um identificador estável a partir de data, valor, descrição e ocorrência. Ao commitar, linhas já existentes são ignoradas.

Categorização automática:

- A categoria sugerida pelo arquivo tem prioridade.
- Depois, a primeira regra ativa que combinar (menor `priority` primeiro).
- Regras aceitam `CONTAINS`, `STARTS_WITH` e `REGEX`, com texto normalizado (sem acentos e sem caixa).

## Open Finance com Meu Pluggy

O portal lê contas de Itaú, Nubank e outras instituições pela API oficial da [Pluggy](https://pluggy.ai), usando o plano gratuito **Meu Pluggy** (uso pessoal, até 5 conexões do mesmo titular).

O vínculo é feito **fora do portal**:

1. Crie a conta gratuita em [meu.pluggy.ai](https://meu.pluggy.ai) e conecte seus bancos.
2. No [dashboard.pluggy.ai](https://dashboard.pluggy.ai), crie uma aplicação e copie **Client ID** e **Client Secret**.
3. Ative o conector **MeuPluggy** nessa aplicação e autorize cada banco já conectado.
4. Em **Conexões** (`/connections`), clique em **Buscar conexões** e conecte o item encontrado. Se a listagem não estiver habilitada para a aplicação, copie o `itemId` e use o campo manual.

Configure as credenciais no `.env` e reinicie o servidor:

```bash
PLUGGY_CLIENT_ID="..."
PLUGGY_CLIENT_SECRET="..."
```

Como funciona:

- `GET /api/pluggy/items` busca automaticamente os itens da aplicação quando a listagem está habilitada.
- `POST /api/pluggy/link` valida o `itemId`, cria a conta local e o `BankConnection`, e dispara a primeira sincronização (365 dias).
- `POST /api/pluggy/sync` sincroniza uma conexão (`connectionId`) ou todas. Não há webhook: a atualização é sob demanda pelo botão **Sincronizar**.
- A sincronização incremental busca o que chegou recentemente (`createdAtFrom` de 7 dias) e relê os últimos 45 dias para refletir `PENDING → POSTED`.
- Em cartão de crédito, compras da fatura aberta entram como **Pendente**; em conta corrente, `PENDING` (agendamentos futuros) é ignorado.
- O saldo exibido vem do banco (`externalBalanceCents`); no cartão, a dívida é armazenada como valor negativo.
- Desconectar remove apenas o vínculo; contas e transações já importadas continuam no histórico.
- A sincronização é incremental e não apaga transações locais. Categoria escolhida no portal e anotações nunca são sobrescritas; uma categoria do banco só preenche uma transação que ainda esteja sem categoria.

O plano gratuito não expõe `GET /v2/items` (listagem opt-in), por isso o `itemId` é informado manualmente. Categorização automática da Pluggy é recurso pago e normalmente vem nula — as regras da casa continuam valendo.

## Tempo real

As mutações publicam eventos em um `EventEmitter` interno. O endpoint `/api/events` expõe um stream SSE por casa, e o componente `LiveSync` chama `router.refresh()` quando algo muda. É a base para futuras integrações que empurram dados (API/MCP/Open Finance).

## Segurança e permissões

- Sessões de 30 dias: token aleatório no cookie `httpOnly` `finops_session`; o banco guarda apenas o hash SHA-256.
- O cookie recebe `Secure` automaticamente quando a requisição chega por HTTPS (via `x-forwarded-proto`) ou quando `COOKIE_SECURE=true`; assim o login também funciona em HTTP na rede local.
- Senhas com bcrypt (custo 12).
- Toda consulta é filtrada pelo `householdId` da sessão.
- Papéis: `ADMIN` gerencia casa e membros; `MEMBER` cria e edita dados financeiros; `VIEWER` apenas consulta.
- A última pessoa administradora não pode ser rebaixada nem removida.
- Rotas de API de importação exigem sessão e permissão de escrita.

## Testes

```bash
npm test
```

Cobrem dinheiro (`parseAmountToCents`, formatação), calendário, regras de categorização, totais financeiros, os adapters OFX/CSV e o mapeamento da Pluggy (sinal de cartão, datas, `PENDING`, `externalId` e saldo).

## Roadmap

- Ingestão via API autenticada e webhooks.
- Servidor MCP para agentes financeiros consultarem e lançarem dados.
- Open Finance: agendamento automático da sincronização (hoje sob demanda) e conciliação de transferências internas.
- Metas com projeção automática e alertas de orçamento.
- Relatórios exportáveis (CSV/PDF) e fechamento mensal.
- Migração opcional de SQLite para Postgres (o schema já está preparado para relacionamentos e índices).

## Limitações conhecidas

- O MVP usa SQLite local; não há multiusuário concorrente de larga escala.
- A importação por arquivo é manual; a sincronização Open Finance é sob demanda (sem webhook/agendador).
- O Meu Pluggy limita a 5 conexões do mesmo titular e não expõe a listagem de itens (`GET /v2/items`).
- Reconectar um banco no Meu Pluggy gera novos IDs de transação; o MVP não faz conciliação por atributos nesse caso.
- O SSE é local ao processo; em múltiplas instâncias seria necessário um broker (ex.: Redis).
- `npm audit` pode acusar uma dependência de desenvolvimento do CLI do Prisma; não afeta o runtime.
