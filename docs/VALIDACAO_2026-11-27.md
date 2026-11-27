# Correções da revisão de usabilidade — 27/11/2026

## Escopo

Implementadas as correções confirmadas no código após a revisão, sem adicionar recuperação de senha. Nenhuma migração, alteração de permissões no banco, envio de e-mail ou publicação foi executada.

## Entregue

- Movimentações: removido o recorte fixo de 300 registros. Consultas percorrem páginas de 1.000 registros do servidor com ordenação por data e ID antes de aplicar os filtros da interface. Uma falha intermediária invalida a leitura, em vez de exibir uma lista incompleta como completa.
- Notificações, eventos, fila e tentativas de e-mail: removidos os recortes silenciosos de 100/200 registros pelo mesmo mecanismo. Falhas no histórico de eventos agora são informadas.
- Reposições no detalhe do material: removido o recorte das últimas dez solicitações e adicionada paginação de cinco solicitações na interface.
- Histórico: limite defensivo de 50.000 registros por consulta gera erro explícito. Esta implementação carrega páginas sucessivas e agrega os resultados no cliente; não é paginação sob demanda por filtro. Grandes volumes ainda exigem evolução para consultas independentes por período e cancelamento de leituras.
- Sugestões de setores, categorias e unidades: aviso de falha, preservação das sugestões anteriores e botão para tentar novamente. O preenchimento manual continua disponível.
- Ajuste de saldo: comparação dos valores dos campos ao fechar, clicar fora, pressionar Escape ou voltar aos detalhes. Cancelar o descarte preserva o formulário; operações em andamento bloqueiam a saída. Operações já confirmadas não são desfeitas.
- Relatórios: exportação com nome do responsável quando disponível, ID preservado em coluna própria, tipos legíveis e datas em formato brasileiro. Datas da tabela também seguem esse formato.
- Navegação: nome interno e destinos do guia e tour padronizados como Minha conta; guia aponta para a seção Consumo atual.
- Identidade: tokens finais alinhados ao azul institucional, fundo, texto e bordas; Inter carregada conforme a documentação. Tons escuros de status preservados para legibilidade, junto com logomarca e Lucide.

## Correções da avaliação inicial

Configurações já estava oculta no menu para o perfil de consulta; essa restrição foi preservada. O CSS final já declarava Inter, apesar do token legado Manrope: foram alinhados o token e o carregamento efetivo da fonte. Esses dois pontos não devem ser apresentados como novos defeitos de acesso ou de fonte final.

## Validação

- `npm test`: 49 testes passaram, incluindo três novos testes de paginação e falha sem retorno parcial.
- `npm run build`: aprovado. Permanece o aviso de tamanho do chunk ExcelJS, carregado sob demanda.
- `git diff --check`: sem erros de whitespace.
- A suíte usa componentes em JSDOM e PostgreSQL embarcado. Ela não comprova o layout nem a integração com o Supabase implantado.

## Pendências de homologação

O navegador integrado não conseguiu alcançar o servidor local (timeout). O Firefox disponível na sessão anterior também não era controlável pela ferramenta. Não houve validação visual autenticada nesta execução.

Ainda precisam ser conferidos em ambiente acessível: viewports de celular e desktop, zoom de 200%, teclado e foco nativos, estados vazios e de erro, todas as ações por perfil e correspondência das imagens do guia à aplicação atual. As confirmações de descarte novas foram verificadas por leitura e compilação, mas não têm teste de interação dedicado nesta entrega.

Implantação de migrações e Edge Functions, configuração de destinatários e entrega real de e-mails continuam pendentes de conferência do ambiente. O código mantém a interface de e-mails desabilitada por `EMAIL_UI_ENABLED = false`; esta revisão não ativou envio. Não foi presumido que as notas históricas do README descrevem o estado atual do servidor.
