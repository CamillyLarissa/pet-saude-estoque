# Conecta Sa?de ? identidade visual

Interface de gest?o em sa?de limpa, profissional, minimalista e acess?vel, vinculada ao PET Sa?de Digital. A implementa??o compartilhada est? em `src/styles.css`.

| Token | Cor | Uso |
| --- | --- | --- |
| `--accent` | #1565C0 | Navega??o, bot?es principais e links |
| `--secondary` | #2196F3 | Gr?ficos, ?cones e destaques |
| `--success` | #009E87 | Indicadores positivos e confirma??es |
| `--success-soft` | #56C68B | Detalhes complementares |
| `--background` | #F4F8FB | Fundo geral |
| Branco | #FFFFFF | Cards, tabelas e formul?rios |
| `--text` | #1E293B | Texto principal |
| `--muted` | #64748B | Texto secund?rio |
| `--line` | #E2E8F0 | Bordas |
| `--warning` | #D97706 | Pend?ncias e aten??o |
| `--danger` | #DC2626 | Erros e situa??es cr?ticas |

Usar Inter com fallback system-ui e ?cones Lucide. A fonte ? carregada via Google Fonts com display=swap; sem conex?o, o fallback mant?m a interface utiliz?vel.

Reutilizar `.panel`, `.metric`, `.primary`, `.secondary`, `.tag`, os controles e os layouts responsivos existentes. Cards brancos com bordas sutis, raios de 10?16 px e sombras leves. Manter a hierarquia de t?tulos, espa?amento consistente e controles com ?reas de toque adequadas.

Status sempre incluem texto: verde para adequado/conclu?do/entrada, ?mbar para aten??o/estoque cr?tico, vermelho para erro/estoque zerado, azul ou neutro para informa??es. N?o depender s? da cor. O verde principal e o azul secund?rio devem ser usados como destaque, sem assumir contraste suficiente para texto pequeno sobre branco; usar tons mais escuros para r?tulos.

Gr?ficos usam azul e verde, com legenda textual consistente. Evitar gradientes decorativos, sombras fortes e novos estilos isolados. Preservar os arquivos de logomarca existentes e os fluxos funcionais. Mudan?as futuras devem seguir estes padr?es sem redesenhar telas fora do escopo.


## Implementação vigente — 27/11/2026

A aplicação carrega `styles.css` (que importa `tokens.css`), depois `interface.css` (que importa `base.css`) e `mobile.css`. A paleta e os aliases compartilhados ficam em `tokens.css`; evitar redefinir suas cores nos demais arquivos.

- Inter é a fonte da aplicação. `styles.css` carrega os pesos 400, 500, 600 e 700 via Google Fonts com `display=swap`; sem rede, usar os fallbacks de sistema. Os arquivos Manrope legados não são carregados pela aplicação.
- Azul principal: `#1565C0`; azul secundário: `#2196F3`; fundo: `#F4F8FB`; texto: `#1E293B`; borda: `#E2E8F0`.
- Verde complementar e rótulos de sucesso usam `#08745E`, um tom escuro para legibilidade. Avisos e erros também usam variantes escuras; não clarear textos de status apenas para igualar uma cor decorativa.
- Logomarca e ícones Lucide permanecem preservados. Reutilizar componentes existentes e status com texto.
- Alterações de tokens devem considerar a cascata final, inclusive os aliases `--cs-*`. A presença de um token no primeiro arquivo não garante que ele seja a cor efetivamente aplicada.

### Acessibilidade e consistência

- Placeholders usam `--placeholder` e situações neutras usam `--neutral-text`, ambos derivados do texto secundário `#5E6E81`. Manter contraste mínimo de 4,5:1 para texto comum sobre o fundo correspondente.
- Campos, seletores com busca e grupos de senha usam `--input-border: #8291A5`. Esse token é exclusivo de controles: bordas decorativas de cards e tabelas continuam usando `--line`.
- Os estilos básicos de campos ficam em `styles.css`; as etiquetas e suas variantes ficam em `interface.css`. Evitar duplicar essas definições.
- Etiquetas usam `--status-font-size: 0.875rem` (14 px). Preservar texto de situação e permitir a quebra nas tabelas compactas.
- Títulos compartilhados e do dashboard usam `--weight-heading: 600`; números dos indicadores do dashboard usam `--weight-metric: 700`.
- O menu lateral usa foco branco de 3 px, com afastamento de 2 px, para se destacar sobre o fundo azul. Manter o foco visível também nos itens selecionados.
- Controles básicos têm altura mínima de 44 px. Campos de texto no celular e em dispositivos de toque usam 16 px para leitura confortável e para evitar zoom automático no iOS.

### Padrões entre telas

- Usar `.desk-filters` para abas de navegação entre consultas ou seções. Acrescentar `.filter-options` quando os botões filtram resultados, como situação dos materiais, lotes, notificações e agrupamento de relatórios. Preservar `aria-pressed` e o nome do grupo.
- Títulos de página usam 24 px e peso 600; descrições ficam 8 px abaixo. Manter o cabeçalho compacto de Reposições, com sua orientação logo abaixo.
- Grades controlam a separação entre cards: painéis diretamente em `.feature-stack`, `.account-grid` e nas grades do dashboard não somam margem inferior ao espaçamento da grade.
- Tabelas compartilham borda, fundo e raio de 12 px em `.table-wrap`. No espaço compacto, a mesma estrutura vira cartões com rótulos em `data-label`.
- Usar `.empty-state` para listas sem resultados; `.empty`, `.lot-empty` e `.material-detail-empty` compartilham alinhamento e tipografia. Preservar orientações e ações de recuperação específicas de cada tela.
- Campos e seletores básicos usam altura mínima de 48 px para alinhamento. “Data inicial” e “Data final” são os rótulos dos filtros de período.
- Ações primárias seguem o azul institucional. Confirmações destrutivas usam `.primary.critical-action`, com `--danger` e `--danger-hover`; ações secundárias destrutivas usam `.secondary.danger-button`. Preservar os rótulos e as confirmações existentes.
- Em celulares, as seções de Configurações usam duas colunas, e as abas Setores, Categorias e Unidades ficam na mesma linha. As regras desses ajustes ficam em `mobile.css`.
