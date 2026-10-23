# PET Estoque — PET-Saúde Digital / UFPI

Aplicação web **Mobile First** para demonstração com dados fictícios. Frontend React + TypeScript + Vite; backend Supabase Auth, PostgreSQL, RLS e operação RPC transacional/idempotente.

## Inicialização

1. `npm install` (primeiro build). Recomenda-se gerar e versionar `package-lock.json` para builds reproduzíveis.
2. Copie `.env.example` para `.env` e configure a **chave publicável** do Supabase.
3. `npm run dev`.
4. No Supabase: aplicar as migrações pendentes de `supabase/migrations/` em ordem. No projeto vinculado, as quatro versões já estão aplicadas; não reaplicar o baseline.
5. Em **Authentication → Users**, crie uma conta de teste. Novos usuários recebem perfil **inativo**. No SQL Editor, para um e-mail de teste autorizado, execute:

```sql
update public.profiles p
set ativo=true, papel='admin'
from auth.users u
where p.id=u.id and u.email='EMAIL_DA_CONTA_DE_TESTE';
```

Nunca configure cadastro aberto em produção sem aprovação e regras institucionais. Não inserir dados reais de pacientes.

## Deploy via GitHub Pages

- Envie a aplicação para o repositório `CamillyLarissa/pet-saude-estoque`.
- Em Settings → Pages, escolha **GitHub Actions**.
- Em Settings → Secrets and variables → Actions → Variables, configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` (publicáveis no frontend por projeto; **não** usar secret/service_role).
- A action gera `dist/` e publica em `https://camillylarissa.github.io/pet-saude-estoque/`.

## Segurança

- Dados de estoque são protegidos por RLS; novos usuários são inativos até aprovação.
- Usuários não podem escrever `saldo` diretamente, apenas a função `registrar_movimentacao` atualiza o saldo dentro de uma transação.
- A transação usa `request_id` único, lock por requisição e atualização condicional para evitar saldo negativo.
- Exclusão de produto é lógica (`ativo=false`) para preservar o histórico.
- Controle completo de lotes por movimentação e gestão de usuários pela UI ainda não estão implementados.
- É obrigatório realizar testes de concorrência, idempotência, permissões e backups antes de uso operacional.

## Organização do código

- `src/App.tsx`: sessão, navegação, estado dos formulários e composição das telas.
- `src/components/`: componentes reutilizáveis de indicadores, listas, paginação e pop-ups de ações.
- `src/domain/types.ts`: tipos dos dados utilizados pela aplicação.
- `src/domain/stock.ts`: classificação da situação do estoque.
- `src/lib/client.ts`: configuração do cliente Supabase.
- `src/lib/inventory.ts`: consultas e operações de estoque.
- `src/styles.css`: estilos da interface e adaptações responsivas.
- `supabase/migrations/`: migrações do banco de dados.

## Formatação e verificação

O projeto usa Prettier e EditorConfig para padronizar indentação, espaçamento e quebras de linha.

```sh
npm run format        # Formata os arquivos suportados
npm run format:check  # Verifica a formatação sem alterar arquivos
npm test              # Testa confirmação, cancelamento e fila dos pop-ups
npm run check         # Verifica os tipos do TypeScript
npm run build         # Gera a compilação de produção
```

A migração SQL possui formatação própria e não é alterada pelo Prettier.

## Confirmações de ações

`ActionDialogProvider` centraliza as mensagens e confirmações. Use `useActionDialog()` para exibir resultados com `notify` e aguardar decisões com `confirmAction`.

Entradas e saídas, edição de materiais, desativação, encerramento de sessão e descarte de formulários alterados exigem confirmação. Cancelar preserva os dados e os pop-ups são exibidos em fila.

Os testes em `tests/action-dialog.test.mjs` verificam a lógica dos diálogos em DOM de teste. A apresentação e o comportamento nativo do navegador exigem conferência visual separada.

## Continuação do sistema de gestão

A análise prévia, os módulos implementados e os limites de homologação estão em [docs/RELATORIO.md](docs/RELATORIO.md). A estrutura e as regras da planilha fornecida foram conferidas por leitura, sem importação de saldos; consulte [docs/AUDITORIA.md](docs/AUDITORIA.md).

As novas migrações e Edge Functions estão no repositório, mas **não foram implantadas**: a revisão automática recusou a alteração do banco ativo. O envio de e-mails não está ativo. Siga [docs/IMPLANTACAO.md](docs/IMPLANTACAO.md) para revisar implantação, segredos, destinatários e o roteiro da demonstração.

Novos módulos em `src/features/`: `alerts`, `operations`, `reports` e `admin`. Não use a chave administrativa nem credenciais de e-mail em variáveis `VITE_`.

Comandos adicionais de validação:

```sh
npm test
npx deno check supabase/functions/alert-dispatch/index.ts supabase/functions/admin-users/index.ts
```

Os testes de banco usam PostgreSQL embarcado (PGlite) e criam dados exclusivamente na memória do processo de testes. Não consultam nem alteram dados da UBS.
