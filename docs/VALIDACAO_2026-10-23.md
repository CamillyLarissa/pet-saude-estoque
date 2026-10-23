# Validação — 23/10/2026

## Confronto com a planilha piloto

Fonte consultada em 23/10/2026: [Monitoramento de Estoque — UBS Buenos Aires](https://docs.google.com/spreadsheets/d/1Bn3wn2RrzEtNd0q6UvRfSArKxqtCK__BR1mg5Ae7Hwk/edit). Foram lidos trechos delimitados das oito abas. A implementação segue os campos e regras principais: cadastro com código, categoria, unidade, mínimo, situação e ativo; entradas, saídas e ajustes com quantidade positiva e setor obrigatório na saída; controle de lote e validade; consumo por setor e período; alertas; providências com responsável, prazo e estado; listas configuráveis e parâmetros de 30 dias.

O alinhamento é **funcional**, não uma cópia dos valores. A planilha piloto mostra 26 insumos ativos no painel, enquanto o banco de homologação mostra 8; os saldos, mínimos e lançamentos da planilha não foram importados. A planilha orienta contagem física para definir saldo inicial e validação dos parâmetros pela UBS. O aplicativo exige conferência explícita para saldos legados. Histórico, entrega externa de e-mails e comportamento em aparelhos físicos ainda exigem homologação própria.

## Resultado executado

- `npm.cmd test`: os 35 testes existentes passaram.
- `node --test tests/screen-flows.test.mjs`: os quatro novos testes passaram.
- `npm.cmd run build`: TypeScript e bundle de produção aprovados. O Vite emitiu aviso de chunks maiores que 500 kB; não impediu o build.

## Cobertura

Os testes existentes verificam confirmações e cancelamentos, navegação por teclado no seletor, pesquisa sem acentos, exportação CSV/Excel, prazos de reposição e operações em PostgreSQL embarcado. Incluem idempotência, saídas concorrentes, proteção contra saldo negativo, permissões, FEFO, histórico, alertas e reposições.

Os novos testes de componentes verificam formulário de login com campos inválidos e válidos, preservação da senha ao alternar a visibilidade, envio dos valores preenchidos, bloqueio de novo envio durante a autenticação, destino das ações por ícones e ausência de ações de edição para consulta. A autenticação externa não é executada nesses testes.

Nenhuma falha foi encontrada nesses cenários. Isso não comprova o funcionamento completo em produção.

## Pendente: testes ponta a ponta reais

Atualização: Selenium com Edge em modo headless foi executado com a conta admin de homologação. O roteiro `tests/selenium_e2e.py` passou em viewports reais de 320×700, 390×844, 768×900 e 1440×900. Verificou login, título, navegação desktop e mobile, abertura do menu "Mais", acesso a Insumos, Relatórios e Reposições e ausência de rolagem horizontal nessas páginas. O driver foi obtido automaticamente pelo Selenium.

Ampliação: o Selenium registrou uma entrada e uma saída de homologação para “Atadura de crepe”, fechou os avisos de sucesso e confirmou o retorno ao formulário de login após sair da conta. Uma entrada ficou registrada por uma tentativa interrompida; a execução seguinte fez uma saída compensatória de duas unidades. Depois, uma execução completa registrou uma entrada e uma saída de uma unidade. O saldo líquido dessas tentativas é zero, embora os registros históricos permaneçam. As capturas `tests/.selenium-screenshots/dashboard-390.png` e `dashboard-1440.png` foram inspecionadas visualmente: título, cards, ícones, navegação e espaçamento aparecem sem sobreposição visível.

Ainda não foram verificados foco nativo, teclado virtual ou comportamento em dispositivos físicos. As capturas são emulação do Edge. Os testes de componentes usam JSDOM, que não renderiza o layout.

Com o navegador disponível e uma conta de homologação, conferir:

1. Login inválido.
2. Navegação por todas as páginas, menu mobile, Escape e restauração de foco.
3. Pesquisa e filtros, seleção por teclado e paginação de materiais.
4. Cadastro, edição e desativação de um material de teste, com confirmação e cancelamento.
5. Rejeição de saldo insuficiente e conferência detalhada de dashboard e histórico após entrada e saída.
6. Solicitação de reposição, validação do prazo e atualização da situação.
7. Relatórios e download dos arquivos exportados.
8. Layout em 320, 375, 390, 768, 1024 e 1440 pixels, incluindo menus abertos, rolagem e ausência de sobreposição.

Não foram alterados dados operacionais nem enviados e-mails nesta validação.
