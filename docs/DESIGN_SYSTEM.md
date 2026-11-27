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

A aplicação carrega `styles.css` e depois `interface.css`. Este último importa `tokens.css` e `base.css`; suas variáveis finais precisam permanecer alinhadas às diretrizes institucionais.

- Inter é a fonte da aplicação. `styles.css` carrega os pesos 400, 500, 600 e 700 via Google Fonts com `display=swap`; sem rede, usar os fallbacks de sistema. Os arquivos Manrope legados não são carregados pela aplicação.
- Azul principal: `#1565C0`; azul secundário: `#2196F3`; fundo: `#F4F8FB`; texto: `#1E293B`; borda: `#E2E8F0`.
- Verde complementar e rótulos de sucesso usam `#08745E`, um tom escuro para legibilidade. Avisos e erros também usam variantes escuras; não clarear textos de status apenas para igualar uma cor decorativa.
- Logomarca e ícones Lucide permanecem preservados. Reutilizar componentes existentes e status com texto.
- Alterações de tokens devem considerar a cascata final, inclusive os aliases `--cs-*`. A presença de um token no primeiro arquivo não garante que ele seja a cor efetivamente aplicada.
