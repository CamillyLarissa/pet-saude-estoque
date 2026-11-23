# Interface Hallmark

Redesign solicitado para substituir a apresentação anterior, preservando funcionalidades.

## Direção

Área de trabalho de estoque: receber, retirar e consultar são as primeiras ações.
A lista de reposição antecede os detalhes analíticos; o histórico mensal fica em uma
seção recolhível, sem remover o gráfico ou suas informações. O login foi reconstruído
como uma página objetiva, sem slogans e sem áreas decorativas.

## Implementação

`src/interface.css` define os tokens e a apresentação compartilhada. `src/styles.css`
continua fornecendo as bases dos componentes, formulários e estados existentes.
O ponto de entrada principal importa a nova apresentação. A antiga folha de estilos
experimental de prévia foi removida. Marca, ícones Lucide e fonte Inter são preservados.

## Funcionalidades preservadas

Autenticação, aprovação de acesso, permissões, cadastros, busca, filtros, paginação,
movimentações, controle por lote, validades, reposições, notificações, relatórios e
exportações continuam usando os serviços e componentes existentes. Nenhuma alteração
foi feita nos serviços, migrações, regras de estoque ou integração com Supabase.

## Validação

- Build de produção e 39 testes passaram.
- Sloplint na folha nova: zero falhas, reflexos ou avisos.
- Dashboard autenticado conferido visualmente no desktop e em largura reduzida.
- Renderização automática do Sloplint indisponível por ausência de Puppeteer.

A prévia funcional usa o mesmo backend e opera sobre os dados reais configurados.

## Nova tela inicial

`StockWorkspace.tsx` substitui o dashboard anterior com uma composição própria:
tarefas em uma coluna, saldos compactos e lista de materiais com filtros locais.
Todos os comandos reutilizam os callbacks de cadastro, movimentação, edição e
desativação da aplicação. Validades, histórico e o gráfico mensal foram preservados.
A lista mostra até seis materiais; o botão de estoque completo leva à lista paginada.
Os filtros Prioridades e Todos foram conferidos no navegador com dados da aplicação.
