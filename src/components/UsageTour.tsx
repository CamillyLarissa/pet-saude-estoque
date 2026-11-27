import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const stops = [
  {
    page: 'Início',
    target: '.stock-dashboard-cards',
    title: 'Veja o que precisa de atenção',
    text: 'Estes atalhos abrem os lotes vencidos, os próximos do vencimento e os materiais que precisam de reposição.',
  },
  {
    page: 'Início',
    target: '.header-search',
    title: 'Encontre um material',
    text: 'Digite o nome aqui para consultar o estoque. Na lista de lotes, esta busca também aceita o número do lote.',
  },
  {
    page: 'Início',
    target: '.movement-menu > summary',
    title: 'Registre uma entrada ou saída',
    text: 'Abra este botão e escolha Receber material ou Retirar material. Na entrada, copie o lote e a validade da embalagem. Na saída, confira o lote sugerido e informe o setor.',
  },
  {
    page: 'Materiais',
    target: '.material-view-toolbar',
    title: 'Consulte materiais e lotes',
    text: 'Alterne entre a lista de materiais e Lotes e validades. Na lista, clique no nome para abrir o estoque, os lotes, as movimentações e a reposição daquele material.',
  },
  {
    page: 'Movimentações',
    target: '.history-filters',
    title: 'Encontre um registro',
    text: 'Use os filtros de data, tipo e setor para localizar entradas, saídas e ajustes.',
  },
  {
    page: 'Notificações',
    target: '.alerts-toolbar',
    title: 'Entenda os alertas',
    text: 'Escolha Pendentes ou Resolvidos e filtre por assunto ou urgência. Marcar como lido registra a leitura. A pendência continua até a causa ser resolvida.',
  },
  {
    page: 'Reposições',
    target: '.content > .heading h1',
    title: 'Acompanhe um pedido',
    text: 'Use Registrar pedido de reposição nesta página ou no detalhe do material. O registro não envia o pedido ao almoxarifado. O responsável registra o envio ao almoxarifado e a entrada quando o material chega.',
  },
  {
    page: 'Relatórios',
    target: '.report-filters',
    title: 'Consulte e exporte relatórios',
    text: 'Escolha período, material ou setor. Consulte os resultados, compare as retiradas e exporte em Excel ou CSV.',
  },
  {
    page: 'Minha conta',
    target: '.sidebar-account',
    title: 'Gerencie sua conta',
    text: 'Clique no seu nome para atualizar seus dados e sua senha. No celular, seu nome fica no menu Mais.',
  },
  {
    page: 'Configurações',
    target: '.settings-navigation, #inactive-materials-title',
    title: 'Ajuste as opções da unidade',
    text: 'Use as seções de Configurações para gerenciar as opções disponíveis para sua conta.',
    restricted: true,
  },
] as const;

export type TourPage = (typeof stops)[number]['page'];

export function UsageTour({
  canEdit,
  onVisit,
  onClose,
}: {
  canEdit: boolean;
  onVisit: (page: TourPage) => void;
  onClose: () => void;
}) {
  const steps = canEdit ? stops : stops.filter((step) => !('restricted' in step));
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const panel = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<{
    left: number;
    top: number;
    arrow: number;
    above: boolean;
    target?: DOMRect;
  }>();

  useEffect(() => {
    close.current?.focus();
  }, []);

  useEffect(() => {
    const candidate = document.querySelector(step.target);
    const element = candidate?.getClientRects().length
      ? candidate
      : document.querySelector('.content > .heading h1');
    const update = () => {
      if (!panel.current) return;
      const { width, height } = panel.current.getBoundingClientRect();
      const rect = element?.getBoundingClientRect();
      const target =
        rect && rect.width && rect.height && rect.bottom > 0 && rect.top < window.innerHeight
          ? rect
          : undefined;
      const middle = target ? target.left + target.width / 2 : window.innerWidth / 2;
      const left = Math.max(12, Math.min(middle - width / 2, window.innerWidth - width - 12));
      const above = Boolean(
        target && target.bottom + height + 20 > window.innerHeight && target.top >= height + 20,
      );
      const top = target
        ? above
          ? target.top - height - 12
          : target.bottom + 12
        : (window.innerHeight - height) / 2;
      const fits = top >= 12 && top + height <= window.innerHeight - 12;
      setPosition({
        left,
        top: Math.max(12, Math.min(top, window.innerHeight - height - 12)),
        above,
        arrow: Math.max(16, Math.min(width - 16, middle - left)),
        target: fits ? target : undefined,
      });
    };
    const frame = requestAnimationFrame(() => {
      element?.scrollIntoView({ block: 'nearest' });
      update();
    });
    const observer = new ResizeObserver(update);
    if (panel.current) observer.observe(panel.current);
    if (element) observer.observe(element);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [step]);

  const goTo = (next: number) => {
    onVisit(steps[next].page);
    setIndex(next);
  };

  return createPortal(
    <>
      <div className="usage-tour-backdrop" aria-hidden="true" />
      <section
        ref={panel}
        className="panel usage-tour"
        role="dialog"
        aria-modal="true"
        aria-label="Tutorial interativo"
        style={position && { left: position.left, top: position.top }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            onClose();
          }
          if (event.key === 'Tab') {
            const buttons =
              event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
            const first = buttons[0];
            const last = buttons[buttons.length - 1];
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first.focus();
            }
          }
        }}
      >
        {position?.target && (
          <>
            <div
              className="usage-tour-highlight"
              aria-hidden="true"
              style={{
                left: position.target.left,
                top: position.target.top,
                width: position.target.width,
                height: position.target.height,
              }}
            />
            <div
              className="usage-tour-arrow"
              aria-hidden="true"
              data-above={position.above}
              style={{ left: position.arrow }}
            />
          </>
        )}
        <div className="usage-tour-header">
          <span className="help-text">
            Etapa {index + 1} de {steps.length}
          </span>
          <button ref={close} type="button" className="text-button" onClick={onClose}>
            Sair do tutorial
          </button>
        </div>
        <div aria-live="polite" aria-atomic="true">
          <h2>{step.title}</h2>
          <p>{step.text}</p>
        </div>
        <div className="usage-guide-actions">
          <button
            type="button"
            className="secondary"
            disabled={index === 0}
            onClick={() => goTo(index - 1)}
          >
            Voltar
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => (index === steps.length - 1 ? onClose() : goTo(index + 1))}
          >
            {index === steps.length - 1 ? 'Concluir' : 'Próxima etapa'}
          </button>
        </div>
      </section>
    </>,
    document.body,
  );
}
