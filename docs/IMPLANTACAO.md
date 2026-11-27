# Implantação e demonstração — PET Estoque

## Estado desta entrega

As três migrações incrementais foram aplicadas ao Supabase ativo por solicitação do usuário. Histórico local e remoto reconciliados. As Edge Functions não foram publicadas nesta etapa; envio de e-mails permanece desabilitado. Testes locais: 28 aprovados; build de produção aprovado.

Projeto identificado por leitura da conta e da URL já existente: `pet-saude-estoque` / `hyehzfxwermgpwrxofzj`. Nenhum e-mail foi enviado. O usuário informou que ainda não definiu o destinatário.

## Migrações incrementais (nesta ordem)

1. `20261023024807_alerts_and_notifications.sql`: configurações, destinatários, demonstrações isoladas, notificações/eventos, reposições, auditoria, outbox, reservas, tentativas, permissões e funções.
2. `20261023024819_transactional_inventory.sql`: ajustes, lotes FEFO, vínculo movimento/lote, histórico imutável, identificação e validação de materiais, resumo completo e listas da planilha piloto.
3. `20261023024848_scheduled_alerts.sql`: `pg_cron`/`pg_net`, avaliação a cada 5 minutos e processamento de e-mails a cada minuto. As versões dos nomes correspondem ao histórico remoto.

O baseline local foi recuperado do histórico remoto em `20261022134250_initial_pet_inventory_schema.sql`. Os arquivos incrementais usam as versões registradas pelo MCP. A primeira migração incremental também reconcilia as validações de categoria/unidade e a permissão da função de criação de perfil. Não reaplicar a migração inicial em bancos já provisionados.

A migração de agendamento depende de extensões disponíveis na plataforma Supabase. Não é executada no PostgreSQL embarcado dos testes.

## Configuração de e-mail (somente servidor)

No Supabase Edge Functions, definir:

- `RESEND_API_KEY`: chave do provedor Resend.
- `ALERT_FROM`: remetente de domínio verificado, por exemplo `PET Estoque <estoque@SEU_DOMINIO>`.
- `ALERT_CRON_SECRET`: segredo aleatório forte dedicado ao agendador.
- `ALLOWED_ORIGINS`: origens autorizadas separadas por vírgula; o Pages existente é `https://camillylarissa.github.io`.
- `APP_URL`: URL de retorno dos convites, terminando em `/pet-saude-estoque/` para o Pages existente.

`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` são variáveis do runtime das funções. Nunca colocá-las no React, no Git ou em variáveis `VITE_`. A chave publicável do frontend continua sendo a configuração já existente.

Publicar as funções `alert-dispatch` e `admin-users` com a configuração de `supabase/config.toml`. `verify_jwt=false` é intencional: o corpo verifica o usuário no Supabase Auth e exige administrador ativo, ou, exclusivamente para o agendador, um segredo dedicado. Isso não é um endpoint de envio anônimo.

No Vault, cadastrar por canal administrativo seguro:

```sql
select vault.create_secret('https://hyehzfxwermgpwrxofzj.supabase.co', 'pet_estoque_project_url');
-- Usar o MESMO segredo configurado em ALERT_CRON_SECRET. Não versionar o valor.
select vault.create_secret('SUBSTITUIR_POR_SEGREDO_FORTE', 'pet_estoque_cron_secret');
```

Sem os valores do Vault, a avaliação visual agendada pode funcionar, mas o job de e-mail não invoca a função. Sem Resend/remetente, a função retorna configuração pendente sem consumir a fila. A ausência de configuração não é apresentada como envio bem-sucedido.

Em **Configurações**, autorizar explicitamente o e-mail de demonstração. Autorizações operacionais e de demonstração são independentes. `email_ativo` começa falso e os destinatários começam vazios. Saldos legados sem conferência física não geram e-mails operacionais.

Para convites de usuários, configurar SMTP, Site URL e redirect allowlist no Supabase Auth. Convidados iniciam inativos e podem definir a senha da própria conta; um administrador precisa habilitar o perfil. Não existe cadastro público.

## Roteiro para a professora

Após as migrações:

1. Entrar com administrador ativo e abrir **Demonstração de alertas**.
2. Escolher o nome de um material ou digitar um nome de demonstração.
3. Selecionar estoque baixo, zerado, validade em 7 dias ou vencido.
4. Simular: o registro nasce em `demo_insumos` e `notificacoes`, sem alterar `insumos`, `lotes` ou saldos operacionais.
5. Mostrar o sino, o dashboard e a central com o marcador DEMONSTRAÇÃO.
6. Abrir a prévia do e-mail e explicar que ainda não houve envio.
7. Somente após definir/autorizar um destinatário, selecioná-lo e confirmar **Enviar e-mail de teste**.
8. Conferir `email_fila`, tentativas e o ID aceito pelo provedor. Em caso de configuração ausente/falha, mostrar o estado pendente/falhou; não dizer que o e-mail foi entregue.
9. Encerrar a demonstração, mantendo seu histórico. Não transformar a simulação em dado operacional.

Para demonstrar operação sem o site aberto: após configurar o provedor e os segredos, deixar um teste autorizado na fila, fechar o site e verificar o registro do job e o histórico do envio depois. **Este teste externo ainda não foi executado.**

## Regras técnicas de entrega

- Uma notificação por causa/material, lote ou reposição; mudança de faixa/gravidade ou recorrência abre nova geração.
- Reconhecimento não resolve artificialmente falta de estoque; a avaliação resolve quando a causa deixa de existir.
- Outbox com unicidade por alerta/geração/destinatário, reserva de 5 minutos e rechecagem da autorização antes do envio.
- Até 5 tentativas, backoff exponencial e registro de falhas. Reenvios conservam a mesma chave `Idempotency-Key` no Resend.
- Prazo máximo de recuperação de 20 horas evita reenvios automáticos além da janela de idempotência do provedor. Após esse prazo, conferir os logs antes de qualquer nova solicitação.
- Demonstração: limite de 5 solicitações por destinatário por hora. Operação: intervalo configurável por alerta/destinatário, sem lembretes repetitivos automáticos da mesma geração.
- “Enviado” significa aceito pelo provedor, não confirmação de entrega à caixa postal. Webhook de entrega/bounce ainda não foi implementado.
- Histórico recente: central/eventos até 200 registros e envios/tentativas até 100, com indicação na interface. O banco preserva os demais registros. Relatórios de movimentação consultam páginas de 1000, com limite explícito de 50 mil por exportação; exceder esse limite retorna erro em vez de truncar dados.

## Homologação necessária

- Backup, aplicação revisada das migrações e validação das permissões na instância Supabase real.
- Verificar `cron.job`, `cron.job_run_details`, logs das funções e painel do provedor.
- Testar concorrência com múltiplas conexões PostgreSQL reais. PGlite testa transações e solicitações concorrentes enfileiradas, mas não substitui carga multi-conexão.
- Conferir visualmente celular/tablet/desktop e os fluxos com contas de cada perfil; não havia navegador de teste disponível nesta sessão.
- Validar listas, mínimos, unidades e controle de validade com a UBS. Fazer contagem física antes de marcar saldos como conferidos. Não foram importadas as linhas operacionais da planilha piloto.
- A verificação de segurança somente leitura do projeto já indicava proteção contra senhas vazadas desabilitada e funções SECURITY DEFINER públicas intencionais. Habilitar proteção de senhas no Auth conforme o plano e revisar as funções/grants após implantação; as funções novas validam papel no servidor.

Referências oficiais: [agendamento Supabase](https://supabase.com/docs/guides/functions/schedule-functions), [idempotência Resend](https://resend.com/docs/dashboard/emails/idempotency-keys), [proteção de senhas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

## Alinhamento com a planilha — 27/11/2026

A migração `20261127010000_worksheet_alignment.sql` prepara `acoes_estoque`, o registro de contagem inicial e a avaliação de alertas pela quantidade de lotes disponíveis. O frontend usa essas funções; o código local não comprova que a migração esteja aplicada na instância conectada. Aplicar em homologação e conferir as permissões antes de publicar essa versão.

- Conferir previamente códigos inválidos ou em branco em `insumos.codigo`. A nova restrição aceita códigos nulos ou de 1 a 120 caracteres; foi criada como NOT VALID para não revalidar todo o legado automaticamente.
- Validar com contas profissional e responsável pelo estoque a criação/atualização de ações, conclusão e bloqueio de edição concorrente. Nenhuma ação altera saldo ou resolve artificialmente uma notificação.
- Testar contagem inicial com dois lotes, contagem zero, repetição da mesma requisição e rejeição para materiais que já tenham histórico. A contagem deve ser feita fisicamente, não copiada do saldo antigo da planilha.
- Reavaliar os alertas após a migração (`avaliar_alertas`, por conta autorizada), para atualizar as pendências antigas. Lotes vencidos, bloqueados ou sem validade não compõem a disponibilidade para retirada.
- As datas do painel e dos relatórios são compartilhadas durante a sessão. Os indicadores de quantidade representam o estoque atual; não são reconstituição histórica de saldo.
- `src/data/worksheetMaterials.json` contém somente os 26 cadastros de referência (código, nome, categoria, unidade, mínimo e ativação). A referência fica preservada para conferência técnica; a tela de comparação foi retirada da interface por solicitação da equipe. Não importa saldos, movimentações, responsáveis nem lotes.
- Quantidades permanecem inteiras. O uso de unidades fracionadas ainda não foi definido com a equipe da UBS; introduzir decimais exige uma decisão explícita sobre as unidades e outra migração.

Nenhuma alteração desta implementação aplica migrações, publica o frontend, modifica o banco conectado ou envia e-mails automaticamente. A suíte de integração usa exclusivamente PostgreSQL embarcado com dados de teste.

### Edição direta do código do material

A migração `20261127020000_material_code_edit.sql` permite editar o código pelo cabeçalho do detalhe. Aplicar antes de disponibilizar o botão de salvar no ambiente conectado. A função exige acesso de administrador ou responsável pelo estoque, mantém a unicidade do código e não altera quantidades nem o controle por lote. Se outra pessoa alterar o código durante a edição, a gravação é recusada para permitir nova conferência. O histórico existente registra a alteração.
