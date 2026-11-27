import { useState } from 'react';
import { ExpiryTutorial } from '../features/alerts/ExpiryTutorial';

type Destination =
  | 'Início'
  | 'Materiais'
  | 'Movimentações'
  | 'Reposições'
  | 'Relatórios'
  | 'Notificações'
  | 'Usuários'
  | 'Configurações'
  | 'Lotes'
  | 'entrada'
  | 'saida';

type Lesson = {
  title: string;
  steps: string[];
  destination?: Destination;
  image?: string;
  access?: 'stock' | 'admin';
  simulation?: boolean;
};

const lessons: Lesson[] = [
  {
    title: 'Consultar as prioridades',
    destination: 'Início',
    steps: [
      'No Início, escolha Lotes vencidos, Lotes a vencer ou Precisam de reposição para abrir a lista correspondente.',
      'Confira as movimentações recentes e os gráficos para acompanhar entradas, saídas e retiradas por setor.',
    ],
  },
  {
    title: 'Encontrar um material',
    destination: 'Materiais',
    steps: [
      'Digite o nome na busca do topo ou use os filtros da lista de Materiais.',
      'Confira quanto pode ser retirado. Se houver quantidade fora de uso, abra o material e consulte a aba Lotes para ver o motivo.',
      'Clique no nome do material para consultar também o mínimo, as movimentações e as reposições.',
    ],
  },
  {
    title: 'Receber material',
    destination: 'entrada',
    steps: [
      'No topo, escolha Registrar movimentação e depois Receber material. Pelo detalhe do material, ele já vem selecionado.',
      'Copie o número do lote e a validade da embalagem. Informe a quantidade na unidade mostrada. Se a entrega tiver mais de um lote, registre cada lote separadamente.',
      'Confira a data e a quantidade antes de confirmar o recebimento. Documento e observação são opcionais.',
    ],
  },
  {
    title: 'Retirar material',
    destination: 'saida',
    steps: [
      'Escolha Retirar material e selecione o material. O sistema sugere o lote disponível que vence primeiro.',
      'Informe a quantidade e o setor de destino. Se um lote só não cobrir a retirada e houver saldo suficiente nos demais, escolha Usar outros lotes.',
      'Confira o saldo que vai restar e confirme a saída.',
    ],
  },
  {
    title: 'Conferir lotes e validades',
    destination: 'Lotes',
    steps: [
      'Em Materiais, abra Lotes e validades. Busque pelo material ou número do lote.',
      'Use A vencer ou Vencidos para restringir a lista. Confira a data na embalagem e clique no número para abrir o lote.',
      'Lotes vencidos ou bloqueados ficam indisponíveis para retirada.',
    ],
  },
  {
    title: 'Consultar movimentações',
    destination: 'Movimentações',
    steps: [
      'Abra Movimentações para consultar entradas, saídas e ajustes já registrados.',
      'Use as datas, o tipo e o setor para encontrar o registro. A linha mostra quantidade, lote e quem registrou, quando esses dados estão disponíveis.',
    ],
  },
  {
    title: 'Entender os avisos',
    destination: 'Notificações',
    simulation: true,
    steps: [
      'Abra o sino. Use Pendentes ou Resolvidos e combine os filtros Assunto e Urgência.',
      'Leia a causa na linha e use a ação indicada para consultar o lote, o material ou a reposição.',
      'Marcar como lido registra quem viu o aviso. A pendência continua aberta até a causa ser resolvida.',
    ],
  },
  {
    title: 'Solicitar e acompanhar reposição',
    destination: 'Reposições',
    steps: [
      'Abra um material, escolha Reposição e clique em Solicitar reposição. Um alerta de estoque também pode levar ao pedido.',
      'Informe a quantidade e preencha os dados do pedido. Na página Reposições, acompanhe a situação e o prazo.',
      'O pedido fica registrado no sistema. O envio ao almoxarifado é feito pelo canal usado pela unidade.',
    ],
  },
  {
    title: 'Consultar e exportar relatórios',
    destination: 'Relatórios',
    steps: [
      'Escolha o período e, se precisar, filtre por material ou setor. Clique em Consultar período para aplicar mudanças.',
      'Compare as retiradas Por material ou Por setor. Escolha a unidade de medida se houver mais de uma.',
      'Use Exportar Excel ou Exportar CSV para levar os resultados consultados para uma planilha.',
    ],
  },
  {
    title: 'Atualizar minha conta',
    destination: 'Usuários',
    steps: [
      'Entre com o e-mail e a senha da sua conta. Dentro do sistema, clique no seu nome na barra lateral.',
      'Em Minha conta, você pode alterar seu nome ou sua senha. Use Sair da conta ao terminar em um computador compartilhado.',
    ],
  },
  {
    title: 'Cadastrar e editar materiais',
    image: 'cadastro',
    destination: 'Materiais',
    access: 'stock',
    steps: [
      'Use Cadastrar tipo de material para um material novo. Informe nome, categoria, unidade e mínimo, quando conhecido.',
      'Um cadastro novo começa sem estoque. Use Receber material para uma entrega ou Corrigir saldo para uma contagem física inicial.',
      'Abra o material para editar o cadastro ou desativá-lo. Para reativar, vá a Configurações → Materiais desativados.',
    ],
  },
  {
    title: 'Corrigir saldo ou bloquear lote',
    image: 'detalhe',
    destination: 'Materiais',
    access: 'stock',
    steps: [
      'Abra o material e escolha Corrigir saldo. Informe o lote, a quantidade e o motivo conforme a operação.',
      'Na aba Lotes, abra a ação de bloqueio do lote para impedir retiradas. Confira as condições antes de desbloquear.',
    ],
  },
  {
    title: 'Registrar envio e recebimento de reposição',
    destination: 'Reposições',
    access: 'stock',
    steps: [
      'Depois de enviar o pedido pelo canal da unidade, clique em Registrar envio ao almoxarifado.',
      'Quando o material chegar, use Registrar recebimento na linha do pedido. Informe o lote, a validade e a quantidade que chegou.',
      'Se chegar só uma parte, registre essa quantidade. O pedido continua aberto até completar o recebimento.',
    ],
  },
  {
    title: 'Configurar cadastros, alertas e opções avançadas',
    destination: 'Configurações',
    access: 'admin',
    steps: [
      'Em Opções de cadastro, gerencie setores, categorias e unidades. Valide com a equipe da UBS as opções que ela usa.',
      'Em Alertas, configure a antecedência dos avisos de vencimento e quando avisar sobre reposição pendente.',
      'Em Configurações avançadas, ajuste o período usado na estimativa de consumo, se necessário. O padrão é 30 dias.',
    ],
  },
  {
    title: 'Consultar atividades administrativas',
    destination: 'Usuários',
    access: 'admin',
    steps: [
      'Clique no seu nome e abra Atividades recentes para consultar as alterações registradas no sistema.',
    ],
  },
];

const screenshots = import.meta.glob<string>('../assets/manual/*.jpg', {
  eager: true,
  query: '?url',
  import: 'default',
});
const screenByDestination: Record<Destination, string> = {
  Início: 'inicio',
  Materiais: 'materiais',
  Movimentações: 'movimentacoes',
  Reposições: 'reposicoes',
  Relatórios: 'relatorios',
  Notificações: 'notificacoes',
  Usuários: 'conta',
  Configurações: 'configuracoes',
  Lotes: 'lotes',
  entrada: 'receber',
  saida: 'retirar',
};

export function UsageGuide({
  onStartTour,
  canEdit,
  admin,
  canMove,
  onOpen,
}: {
  onStartTour: () => void;
  canEdit: boolean;
  admin: boolean;
  canMove: boolean;
  onOpen: (destination: Destination) => void;
}) {
  const visible = lessons.filter(({ access }) => !access || (access === 'admin' ? admin : canEdit));
  const [index, setIndex] = useState(0);
  const current = Math.min(index, visible.length - 1);
  const lesson = visible[current];
  const destination = lesson.destination;
  const imageName = lesson.image ?? (destination && screenByDestination[destination]);
  const screenshot = imageName && screenshots[`../assets/manual/${imageName}.jpg`];
  const movement = destination === 'entrada' || destination === 'saida';

  return (
    <div className="usage-guide">
      <section className="usage-guide-intro" aria-label="Tutorial interativo">
        <div>
          <h2>Tutorial interativo</h2>
          <p>Percorra as telas com orientações sobre cada recurso.</p>
        </div>
        <button type="button" className="primary" onClick={onStartTour}>
          Iniciar tutorial
        </button>
      </section>
      <div className="usage-guide-reference">
        <nav className="usage-guide-tasks" aria-label="Tarefas da guia de uso">
          <h2>O que você precisa fazer?</h2>
          {visible.map(({ title }, taskIndex) => (
            <button
              key={title}
              type="button"
              aria-current={current === taskIndex ? 'true' : undefined}
              aria-controls="usage-guide-lesson-panel"
              onClick={() => setIndex(taskIndex)}
            >
              {title}
            </button>
          ))}
        </nav>
        <section
          id="usage-guide-lesson-panel"
          className="panel usage-guide-lesson"
          aria-labelledby="usage-guide-lesson"
        >
          <div aria-live="polite">
            <h2 id="usage-guide-lesson">{lesson.title}</h2>
          </div>
          <ol>
            {lesson.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {screenshot && (
            <figure className="usage-guide-screenshot">
              <a href={screenshot} target="_blank" rel="noreferrer">
                <img
                  src={screenshot}
                  alt={`Ampliar captura da tarefa: ${lesson.title}`}
                  loading="lazy"
                />
              </a>
              <figcaption className="help-text">
                Exemplo com dados simulados. Clique na imagem para ver no tamanho original.
              </figcaption>
            </figure>
          )}
          {lesson.simulation && <ExpiryTutorial />}
          {movement && canMove && (
            <p className="help-text">
              Confirme apenas se estiver registrando uma movimentação real.
            </p>
          )}
          {destination && (!movement || canMove) && (
            <button type="button" className="secondary" onClick={() => onOpen(destination)}>
              {destination === 'entrada'
                ? 'Abrir recebimento'
                : destination === 'saida'
                  ? 'Abrir retirada'
                  : destination === 'Usuários'
                    ? 'Abrir Minha conta'
                    : destination === 'Lotes'
                      ? 'Abrir Lotes e validades'
                      : `Abrir ${destination}`}
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
