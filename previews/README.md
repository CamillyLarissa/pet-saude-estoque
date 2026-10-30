# Prévia da interface simplificada

## Prévia funcional com a aplicação real

Com `npm run dev`, abra `/pet-saude-estoque/previews/aplicacao.html`.
Essa versão reutiliza `src/main.tsx`, incluindo autenticação, permissões, formulários,
estoque, lotes, relatórios, reposições, alertas e configurações. Apenas a folha de estilos
adicional é exclusiva da prévia. O endereço normal da aplicação continua com seu visual atual.

A composição foi refeita com navegação horizontal no desktop, ações antes dos
indicadores, alertas mais discretos e acesso em duas áreas. No celular, a navegação
preserva o menu acessível da aplicação. A tela de acesso foi conferida visualmente
no navegador; a conferência visual das telas internas depende de autenticação.

O acesso exige a mesma configuração do Supabase e as mesmas credenciais da aplicação.
As operações feitas nesta versão usam o backend configurado e alteram dados reais.
Esta entrada é servida pelo Vite em desenvolvimento; não integra o build de produção.

## Protótipo anterior com dados fictícios

Proposta Hallmark independente do frontend em produção. Abra `conecta-saude.html` no navegador ou acesse `/pet-saude-estoque/previews/conecta-saude.html` com o servidor Vite iniciado por `npm run dev`.

## O que experimentar

- Navegação entre início, materiais e movimentações.
- Busca sem diferenciação de acentos e filtros de situação do estoque.
- Simulação de entradas, saídas e cadastro de materiais.
- Bloqueio de saída superior ao saldo disponível.
- Acesso às demais áreas pelo menu Mais.

Todos os dados são fictícios e ficam somente na memória da página. Recarregar a página reinicia a demonstração. Não há autenticação, persistência ou conexão com Supabase. Lotes, reposições, relatórios, notificações, usuários e configurações apresentam somente a organização proposta; suas funcionalidades reais continuam na aplicação existente.

## Direção visual

Ações do dia a dia em destaque, navegação horizontal, detalhes progressivos, azul institucional, verde para situações adequadas e tipografia com fallback de sistema. A marca original foi preservada em uma miniatura incorporada à prévia. O código da aplicação não foi modificado.

## Verificações

Navegação, registro de entrada, busca e bloqueio de saldo insuficiente foram verificados com JSDOM. O Sloplint em escopo de aplicativo encontrou zero falhas e zero reflexos. Os avisos de rótulos longos foram mantidos porque os botões permitem texto em múltiplas linhas. A inspeção visual automatizada não foi executada por indisponibilidade do Puppeteer.
