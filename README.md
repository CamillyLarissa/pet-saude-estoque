# PET Estoque — PET-Saúde Digital / UFPI

Aplicação web **Mobile First** para demonstração com dados fictícios. Frontend React + TypeScript + Vite; backend Supabase Auth, PostgreSQL, RLS e operação RPC transacional/idempotente.

## Inicialização

1. `npm install` (primeiro build). Recomenda-se gerar e versionar `package-lock.json` para builds reproduzíveis.
2. Copie `.env.example` para `.env` e configure a **chave publicável** do Supabase.
3. `npm run dev`.
4. No Supabase: aplicar a migração em `supabase/migrations/202610220001_initial.sql` se ainda não aplicada.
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
