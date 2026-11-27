import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ExpiryTutorial } from '../features/alerts/ExpiryTutorial';

type Destination =
  | 'Início'
  | 'Materiais'
  | 'Movimentações'
  | 'Reposições'
  | 'Relatórios'
  | 'Notificações'
  | 'Minha conta'
  | 'Configurações'
  | 'Lotes'
  | 'entrada'
  | 'saida'
  | 'Ações';

type Lesson = {
  title: string;
  steps: string[];
  destination?: Destination;
  image?: string;
  access?: 'stock' | 'admin';
  simulation?: boolean;
  preparation?: string;
  example?: string;
  result?: string;
  questions?: { question: string; answer: string }[];
};

const lessons: Lesson[] = [
  {
    title: 'Consultar as prioridades',
    preparation:
      'Comece por esta consulta ao iniciar o turno. Os indicadores contam materiais ou lotes, conforme o nome de cada cartão.',
    example:
      'Se houver 2 lotes vencidos, abra o cartão para identificar quais são. Isso não significa necessariamente dois tipos de material.',
    result: 'Você identifica o que precisa de conferência e pode abrir a consulta correspondente.',
    questions: [
      {
        question: 'O indicador de reposição já cria um pedido?',
        answer:
          'Não. Ele abre os materiais que precisam de atenção. Confira a necessidade e registre o pedido de reposição.',
      },
    ],
    destination: 'Início',
    steps: [
      'No Início, consulte materiais ativos, estoque baixo, sem estoque disponível, mínimo não definido e lotes vencidos ou a vencer. Clique no indicador para abrir a lista correspondente.',
      'Aplique as datas em Período das movimentações para conferir entradas, saídas e retiradas por setor. Esse período também será usado ao abrir Relatórios. As quantidades do estoque mostram a situação atual, e não uma posição histórica.',
    ],
  },
  {
    title: 'Encontrar um material',
    preparation:
      'Tenha o nome do material. Você pode buscar também pela categoria na lista de materiais.',
    example:
      'Ao consultar luvas, pode haver 100 caixas registradas e apenas 80 disponíveis: confira os lotes para entender as 20 indisponíveis.',
    result:
      'O detalhe reúne o total registrado, a disponibilidade para retirada, os lotes e o histórico.',
    questions: [
      {
        question: 'Não encontrei o material. O que faço?',
        answer:
          'Confira a escrita, limpe a busca e os filtros. Se continuar ausente, peça ao responsável para verificar se está desativado ou precisa de cadastro.',
      },
      {
        question: 'O que é estoque mínimo?',
        answer:
          'É a quantidade definida pela unidade para avisar que o material está baixo. Não é um limite de retirada.',
      },
    ],
    destination: 'Materiais',
    steps: [
      'Digite o nome na busca do topo ou use os filtros da lista de Materiais.',
      'Confira quanto pode ser retirado. Se houver quantidade fora de uso, abra o material e consulte a aba Lotes para ver o motivo.',
      'Clique no nome do material para consultar também o mínimo, as movimentações e as reposições.',
    ],
  },
  {
    title: 'Receber material',
    preparation:
      'Confira a entrega e a unidade de medida do cadastro. Tenha a embalagem com número do lote e validade.',
    example:
      'Se o cadastro está em caixas e chegaram 3 caixas com 100 luvas, informe 3, e não 300. Uma entrega com dois lotes precisa de um registro para cada lote.',
    result:
      'Após a confirmação, a entrada aumenta a quantidade registrada e aparece em Movimentações.',
    questions: [
      {
        question: 'O material não aparece na seleção.',
        answer:
          'Peça ao responsável para conferir o cadastro. Cadastrar um material novo e registrar uma entrega são tarefas diferentes.',
      },
      {
        question: 'O sistema pede para configurar lotes.',
        answer:
          'O responsável precisa cadastrar os lotes do estoque existente ou configurar o controle por lote. Depois, volte ao recebimento.',
      },
    ],
    destination: 'entrada',
    steps: [
      'No Início, use Receber material. Você também pode usar Registrar movimentação no topo e escolher Receber material. Pelo detalhe do material, ele já vem selecionado.',
      'Copie o número do lote e a validade da embalagem. Informe a quantidade na unidade mostrada. Se a entrega tiver mais de um lote, registre cada lote separadamente.',
      'Confira a data e a quantidade antes de confirmar o recebimento. Documento e observação são opcionais.',
    ],
  },
  {
    title: 'Retirar material',
    preparation:
      'Confira o material, a unidade, a quantidade necessária e o setor em que será usado. Separe a embalagem do lote que será registrado.',
    example:
      'Para entregar 2 caixas à sala de curativos, informe 2 na quantidade e Sala de curativos no setor. Confira se o lote selecionado corresponde à embalagem.',
    result: 'A saída reduz o estoque e registra o destino no histórico.',
    questions: [
      {
        question: 'A quantidade é maior que a disponível.',
        answer:
          'Confira a unidade e o lote. Se a opção Usar outros lotes aparecer, confira também essas embalagens. Se não houver quantidade suficiente, reduza a retirada ou providencie reposição.',
      },
      {
        question: 'Posso retirar um lote vencido ou bloqueado?',
        answer:
          'Esses lotes não ficam disponíveis para retirada. Peça ao responsável para conferir a situação.',
      },
    ],
    destination: 'saida',
    steps: [
      'Escolha Retirar material e selecione o material. O sistema sugere o lote disponível que vence primeiro.',
      'Informe a quantidade e o setor de destino. Se um lote só não cobrir a retirada e houver saldo suficiente nos demais, escolha Usar outros lotes.',
      'Confira o saldo que vai restar e confirme a saída.',
    ],
  },
  {
    title: 'Conferir lotes e validades',
    preparation: 'Tenha as embalagens para comparar o número do lote e a data com os registros.',
    example:
      'Dois lotes do mesmo material podem ter validades diferentes. Confira cada embalagem antes de escolher qual será usada.',
    result: 'Você identifica os lotes disponíveis, próximos do vencimento e vencidos.',
    questions: [
      {
        question: 'O que significa A vencer?',
        answer:
          'É um lote que está dentro do período de antecedência definido para o aviso. Confira a data exata de validade.',
      },
      {
        question: 'O lote está bloqueado.',
        answer:
          'Abra o detalhe e verifique o motivo. O responsável deve avaliar a situação antes de desbloquear.',
      },
    ],
    destination: 'Lotes',
    steps: [
      'Em Materiais, abra Lotes e validades. Busque pelo material ou número do lote.',
      'No filtro Situação dos lotes, escolha A vencer ou Vencidos para restringir a lista. Confira a data na embalagem e clique no número para abrir o lote.',
      'Lotes vencidos ou bloqueados ficam indisponíveis para retirada.',
    ],
  },
  {
    title: 'Consultar movimentações',
    preparation: 'Defina o período que deseja conferir e, se souber, o setor e o tipo de registro.',
    example:
      'Para conferir entregas à sala de vacina, filtre o período, escolha o tipo Saída e o setor correspondente.',
    result: 'A lista permite conferir o registro e consultar o histórico do material.',
    questions: [
      {
        question: 'Não apareceu o registro que procuro.',
        answer:
          'Amplie o período e retire os filtros de tipo e setor. A data da movimentação pode ser diferente do dia em que alguém a registrou.',
      },
      {
        question: 'O que são correções de aumento e redução?',
        answer:
          'São registros para corrigir a quantidade, como diferenças de contagem, perdas ou descarte. Não representam recebimentos ou retiradas regulares.',
      },
    ],
    destination: 'Movimentações',
    steps: [
      'Abra Movimentações para consultar entradas, saídas e ajustes já registrados.',
      'Use as datas, o tipo e o setor para encontrar o registro. A linha mostra quantidade, lote e quem registrou, quando esses dados estão disponíveis.',
    ],
  },
  {
    title: 'Entender os avisos',
    preparation:
      'Abra o sino e comece pelos avisos pendentes. Leia o assunto e a urgência de cada um.',
    example:
      'Marcar como lido um aviso de lote vencido registra a leitura; não torna esse lote disponível nem corrige sua situação.',
    result: 'Você entende a causa e acessa o material, o lote ou o pedido relacionado.',
    questions: [
      {
        question: 'Li o aviso, mas ele continua pendente.',
        answer:
          'Isso é esperado. A leitura não resolve a causa. Confira a ação indicada e peça ajuda ao responsável quando necessário.',
      },
      {
        question: 'A simulação altera meu estoque?',
        answer:
          'A demonstração é um exercício de alertas. Não use os formulários reais de receber ou retirar material para testar.',
      },
    ],
    destination: 'Notificações',
    simulation: true,
    steps: [
      'Abra o sino. Use Pendentes ou Resolvidos e combine os filtros Assunto e Urgência.',
      'Leia a causa na linha e use a ação indicada para consultar o lote, o material ou a reposição.',
      'Marcar como lido registra quem viu o aviso. A pendência continua aberta até a causa ser resolvida.',
    ],
  },
  {
    title: 'Registrar e acompanhar pedido de reposição',
    image: 'pedido',
    preparation:
      'Confira quanto precisa pedir e a data prevista para receber. O canal de envio ao almoxarifado continua sendo o utilizado pela UBS.',
    example:
      'Para pedir 10 caixas de luvas, selecione o material, informe 10, a data prevista e descreva o que será feito para obter o material.',
    result:
      'O pedido fica registrado para acompanhamento. O registro no sistema não envia o pedido ao almoxarifado.',
    questions: [
      {
        question: 'O que escrever na providência?',
        answer:
          'Descreva a ação concreta. Exemplo: Encaminhar pedido de 10 caixas ao almoxarifado pelo canal da unidade.',
      },
      {
        question: 'Preciso escolher um responsável?',
        answer:
          'É opcional. Se uma pessoa acompanha todo o estoque, não é necessário atribuir um responsável em cada pedido.',
      },
    ],
    destination: 'Reposições',
    steps: [
      'Em Reposições, clique em Registrar pedido de reposição e selecione o material. Você também pode iniciar pelo detalhe do material ou por um alerta.',
      'Informe a quantidade e preencha os dados do pedido. Na página Reposições, acompanhe a situação e o prazo.',
      'O pedido fica registrado no sistema. O envio ao almoxarifado é feito pelo canal usado pela unidade.',
    ],
  },
  {
    title: 'Acompanhar ações e prazos',
    destination: 'Ações',
    preparation:
      'Confira o material, a providência necessária, quem vai acompanhar e o prazo. Uma ação não movimenta estoque nem envia pedidos ao almoxarifado.',
    steps: [
      'Abra Ações e escolha Registrar ação. Um alerta também oferece o atalho Registrar ação, já com o material e a data preenchidos.',
      'Escolha o assunto: estoque zerado, estoque baixo, reposição, validade, divergência na contagem ou outro. Informe a providência, a data do alerta e o prazo. Atribua um responsável quando necessário.',
      'Use Atualizar ação para registrar andamento, observações ou conclusão. O sistema guarda a data de resolução e o histórico das alterações.',
      'Use os filtros Pendentes e Somente atrasadas para organizar a rotina. Dias em aberto são contados desde a data do alerta até a conclusão ou até hoje.',
    ],
    example:
      'Um lote precisa de conferência. Registre a providência de separar e verificar as embalagens, atribua um responsável e informe o prazo. Depois da conferência, atualize a ação para Resolvida.',
    result:
      'A equipe pode acompanhar a providência sem alterar o saldo do material. Se houver perda ou descarte, registre a correção de quantidade separadamente.',
    questions: [
      {
        question: 'Resolver uma ação encerra o alerta automaticamente?',
        answer:
          'Não. O alerta acompanha a causa no estoque. A ação registra o trabalho da equipe; o alerta é resolvido quando sua causa deixa de existir.',
      },
    ],
  },
  {
    title: 'Consultar e exportar relatórios',
    preparation:
      'Defina a data inicial e a final. Escolha material e setor se precisar de uma consulta específica.',
    example:
      'Para ver o consumo de luvas do mês, selecione o período e o material, clique em Consultar período e depois baixe a planilha.',
    result:
      'Você consulta os resultados do período e pode baixar um arquivo com os dados consultados.',
    questions: [
      {
        question: 'Mudei a data, mas o resultado parece igual.',
        answer:
          'Clique em Consultar período para aplicar o novo período antes de baixar o arquivo.',
      },
      {
        question: 'Por que separar as unidades de medida?',
        answer:
          'Caixas e unidades não representam a mesma quantidade. Compare materiais com a mesma unidade. Correções de estoque não entram como saídas para consumo.',
      },
    ],
    destination: 'Relatórios',
    steps: [
      'Escolha o período e, se precisar, filtre por material ou setor. Clique em Consultar período para aplicar mudanças.',
      'Compare as retiradas Por material ou Por setor. Escolha a unidade de medida se houver mais de uma.',
      'Use Baixar planilha Excel ou Baixar arquivo CSV para levar os resultados consultados para uma planilha.',
    ],
  },
  {
    title: 'Atualizar minha conta',
    preparation: 'Use sua própria conta. No celular, o acesso ao seu nome fica no menu Mais.',
    example:
      'Se seu nome estiver incompleto, abra Minha conta, atualize os dados da conta e salve.',
    result: 'As alterações disponíveis para sua conta ficam disponíveis em Minha conta.',
    destination: 'Minha conta',
    steps: [
      'Entre com o e-mail e a senha da sua conta. Dentro do sistema, clique no seu nome na barra lateral.',
      'Em Minha conta, você pode alterar seu nome ou sua senha. Use Sair da conta ao terminar em um computador compartilhado.',
    ],
  },
  {
    title: 'Cadastrar e editar materiais',
    preparation:
      'Verifique primeiro se o material já existe. Combine com a equipe o nome, a categoria e a unidade de medida.',
    example:
      'Para luvas controladas em caixas, cadastre a unidade caixa. Use o mesmo padrão ao receber, retirar e pedir reposição.',
    result:
      'O novo material é cadastrado sem quantidade em estoque. Informe o código do material, se conhecido. A entrega ou a contagem inicial precisa de um registro próprio.',
    questions: [
      {
        question: 'Não sei o estoque mínimo.',
        answer: 'Marque Estoque mínimo ainda não definido. O responsável poderá defini-lo depois.',
      },
      {
        question: 'Quando usar desativar?',
        answer:
          'Quando o cadastro não deve mais ser usado. Confira se escolheu o material correto e leia a confirmação antes de continuar.',
      },
    ],
    image: 'cadastro',
    destination: 'Materiais',
    access: 'stock',
    steps: [
      'Use Cadastrar novo material para um material novo. Informe nome, categoria, unidade e mínimo, quando conhecido.',
      'Um cadastro novo começa sem estoque. Use Receber material para uma entrega ou Registrar contagem inicial para informar o material que já existe na unidade.',
      'Abra o material para editar o cadastro ou desativá-lo. Para reativar, vá a Configurações → Materiais desativados.',
    ],
  },
  {
    title: 'Registrar contagem inicial',
    destination: 'Materiais',
    image: 'contagem-inicial',
    access: 'stock',
    preparation:
      'Faça a contagem física das embalagens. Este fluxo é usado uma única vez, antes de haver movimentações ou outra contagem registrada para o material.',
    steps: [
      'Abra o material e escolha Registrar contagem inicial. O cadastro de um material novo também oferece essa opção.',
      'Informe o total encontrado na unidade, na unidade de medida cadastrada. Se não houver material, informe zero.',
      'Se houver controle por lote, preencha número, validade e quantidade de cada embalagem ou grupo do mesmo lote. A soma deve corresponder ao total contado.',
      'Descreva como a conferência foi feita. Revise o total e confirme. Para diferenças futuras, use Corrigir saldo.',
    ],
    example:
      'Foram contadas 10 caixas: quatro do lote A e seis do lote B. Informe total 10 e distribua 4 e 6 nos respectivos lotes. Não registre essa contagem também como recebimento.',
    result:
      'O total e os lotes ficam registrados com autor e data. A contagem inicial não é considerada consumo nem uma nova entrega.',
  },
  {
    title: 'Corrigir saldo ou bloquear lote',
    preparation:
      'Confira fisicamente o material antes de corrigir. Anote a diferença, o lote e o motivo. Essa ação exige permissão de responsável pelo estoque.',
    example:
      'O sistema registra 100 caixas, mas a contagem encontrou 90. Escolha reduzir e informe 10. Não informe 90: o campo pede a diferença.',
    result:
      'A correção fica registrada no histórico com o motivo. Um bloqueio impede a retirada do lote.',
    questions: [
      {
        question: 'Como cadastrar lotes de uma quantidade que já existe?',
        answer:
          'No detalhe, use Cadastrar lotes do estoque existente. Confira as embalagens, preencha número, validade e quantidade de cada lote. O total distribuído deve ser igual ao total registrado. Essa tarefa organiza o estoque existente; não registra uma nova entrega.',
      },
      {
        question: 'O total contado é maior que o registrado.',
        answer:
          'Escolha aumentar e informe somente a diferença. Confira o total previsto antes de confirmar.',
      },
      {
        question: 'Corrigir quantidade é o mesmo que receber?',
        answer:
          'Não. Receber registra uma entrega real. Corrigir serve para diferenças de contagem, perdas e descarte, com justificativa.',
      },
    ],
    image: 'correcao',
    destination: 'Materiais',
    access: 'stock',
    steps: [
      'Abra o material e escolha Corrigir saldo. Informe o lote, a diferença a acrescentar ou retirar e o motivo. Confira o total previsto antes de confirmar.',
      'Na aba Lotes, abra a ação de bloqueio do lote para impedir retiradas. Confira as condições antes de desbloquear.',
    ],
  },
  {
    title: 'Registrar envio e recebimento de reposição',
    preparation:
      'Localize o pedido correto. Para registrar uma entrega, confira a quantidade efetivamente recebida e os lotes das embalagens.',
    example:
      'Foram pedidas 10 caixas e chegaram 4. Registre o recebimento de 4 pelo pedido; acompanhe as 6 restantes.',
    result: 'O recebimento é ligado ao pedido e a quantidade que falta é atualizada.',
    questions: [
      {
        question: 'Já registrei a entrega por este pedido. Preciso receber novamente no início?',
        answer:
          'Não. Isso duplicaria a entrada. Confira o histórico antes de fazer outro registro.',
      },
      {
        question: 'Quem pode registrar envio e recebimento?',
        answer: 'Essas ações ficam disponíveis para os responsáveis pela gestão do estoque.',
      },
    ],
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
    preparation:
      'Combine os padrões com a equipe antes de alterar as configurações. As opções administrativas dependem das permissões da sua conta.',
    example:
      'Ao cadastrar setores, use nomes padronizados, como Sala de vacina, para facilitar a consulta e os relatórios.',
    result: 'As opções passam a orientar os cadastros, os avisos e as estimativas do sistema.',
    questions: [
      {
        question: 'O que significa estoque estimado para mais dias?',
        answer:
          'É uma estimativa baseada nas saídas do período configurado. Não é garantia de duração, pois o consumo pode mudar.',
      },
      {
        question: 'Devo criar outro nome para um setor já existente?',
        answer: 'Confira as opções antes para evitar nomes diferentes para o mesmo setor.',
      },
    ],
    destination: 'Configurações',
    access: 'admin',
    steps: [
      'Em Opções de cadastro, gerencie setores, categorias e unidades. Valide com a equipe da UBS as opções que ela usa.',
      'Em Alertas, configure a antecedência dos avisos de vencimento e quando avisar sobre reposição pendente.',
      'Em Consumo, ajuste o período usado na estimativa de consumo, se necessário. O padrão é 30 dias.',
    ],
  },
  {
    title: 'Consultar atividades administrativas',
    preparation:
      'Use esta consulta para verificar alterações administrativas. Para entradas e retiradas de materiais, consulte Movimentações.',
    example:
      'Ao conferir uma alteração de cadastro, procure o registro nas atividades recentes e leia as informações disponíveis.',
    result: 'Você consulta o histórico administrativo disponível para sua conta.',
    questions: [
      {
        question: 'Não encontro uma entrada de material.',
        answer:
          'Abra Movimentações e filtre o período. Atividades administrativas e movimentações de estoque têm finalidades diferentes.',
      },
    ],
    destination: 'Minha conta',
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
  'Minha conta': 'conta',
  Configurações: 'configuracoes',
  Lotes: 'lotes',
  entrada: 'receber',
  saida: 'retirar',
  Ações: 'acoes',
};

export function UsageGuide({
  canEdit,
  admin,
  canMove,
  onOpen,
}: {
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
  const lessonHeading = useRef<HTMLHeadingElement>(null);
  const focusLesson = useRef(false);
  const chooseLesson = (next: number) => {
    focusLesson.current = true;
    setIndex(Math.max(0, Math.min(next, visible.length - 1)));
  };
  useEffect(() => {
    if (!focusLesson.current) return;
    focusLesson.current = false;
    lessonHeading.current?.focus({ preventScroll: true });
    lessonHeading.current?.scrollIntoView?.({ block: 'start' });
  }, [current]);
  const lessonNavigation = (
    <nav className="usage-guide-pagination" aria-label="Navegar entre assuntos do manual">
      <button
        type="button"
        className="secondary"
        disabled={current === 0}
        onClick={() => chooseLesson(current - 1)}
      >
        <ChevronLeft size={18} aria-hidden="true" /> Anterior
      </button>
      <span className="help-text">
        {current + 1} de {visible.length}
      </span>
      <button
        type="button"
        className="secondary"
        disabled={current === visible.length - 1}
        onClick={() => chooseLesson(current + 1)}
      >
        Próximo <ChevronRight size={18} aria-hidden="true" />
      </button>
    </nav>
  );

  return (
    <div className="usage-guide">
      <section className="panel usage-guide-intro" aria-labelledby="usage-manual-title">
        <h2 id="usage-manual-title">Manual de uso do estoque</h2>
        <p>
          Escolha um assunto para ver o preparo, o passo a passo, um exemplo e as dúvidas mais
          comuns. Você pode consultar este manual sempre que precisar.
        </p>
        <p className="help-text">
          As ações disponíveis dependem das permissões da sua conta. Os exemplos são ilustrativos;
          confirme registros apenas quando corresponderem ao trabalho real da unidade.
        </p>
      </section>
      <div className="usage-guide-reference">
        <aside className="usage-guide-sidebar" aria-label="Atalhos do manual">
          <div className="usage-guide-sidebar-actions">
            {movement && !canMove && (
              <p className="help-text">
                O atalho para registrar fica disponível após o carregamento e quando há materiais
                cadastrados.
              </p>
            )}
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
                    : destination === 'Minha conta'
                      ? 'Abrir Minha conta'
                      : destination === 'Lotes'
                        ? 'Abrir Lotes e validades'
                        : `Abrir ${destination}`}
              </button>
            )}
          </div>
          <nav className="usage-guide-tasks" aria-label="Tarefas da guia de uso">
            <h2>Assuntos do manual</h2>
            {visible.map(({ title }, taskIndex) => (
              <button
                key={title}
                type="button"
                aria-current={current === taskIndex ? 'true' : undefined}
                aria-controls="usage-guide-lesson-panel"
                onClick={() => chooseLesson(taskIndex)}
              >
                {title}
              </button>
            ))}
          </nav>
        </aside>
        <section
          id="usage-guide-lesson-panel"
          className="panel usage-guide-lesson"
          aria-labelledby="usage-guide-lesson"
        >
          {lessonNavigation}
          <div aria-live="polite">
            <h2 id="usage-guide-lesson" ref={lessonHeading} tabIndex={-1}>
              {lesson.title}
            </h2>
          </div>
          <h3>Antes de começar</h3>
          <p>{lesson.preparation}</p>
          <h3>Passo a passo</h3>
          <ol>
            {lesson.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <section className="usage-guide-example" aria-label="Exemplo da rotina">
            <h3>Exemplo da rotina</h3>
            <p>{lesson.example}</p>
          </section>
          <h3>O que acontece depois</h3>
          <p>{lesson.result}</p>
          {!!lesson.questions?.length && <h3>Dúvidas comuns</h3>}
          {lesson.questions?.map(({ question, answer }) => (
            <details className="usage-guide-question" key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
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
                Tela do sistema com dados simulados para orientação. Clique na imagem para ampliar.
              </figcaption>
            </figure>
          )}
          {lesson.simulation && <ExpiryTutorial />}
          {lessonNavigation}
        </section>
      </div>
    </div>
  );
}
