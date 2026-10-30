import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Search,
  Plus,
  Pencil,
  Ban,
  Archive,
  ChevronRight,
  CheckCheck,
} from 'lucide-react';
import type { Item } from '../domain/types';
import { getStockStatus } from '../domain/stock';
import './StockWorkspace.css';

type Props = {
  items: Item[];
  loading: boolean;
  canEdit: boolean;
  expired: number;
  onReceive: () => void;
  onWithdraw: () => void;
  onBrowse: () => void;
  onCreate: () => void;
  onEdit: (item: Item) => void;
  onRemove: (item: Item) => void;
  onFilter: (filter: string) => void;
  onLots: () => void;
  onHistory: () => void;
  children: ReactNode;
};

export function StockWorkspace(props: Props) {
  const [view, setView] = useState('Prioridades');
  const critical = props.items.filter((i) => getStockStatus(i) === 'Crítico');
  const empty = props.items.filter((i) => getStockStatus(i) === 'Zerado');
  const normal = props.items.filter((i) => getStockStatus(i) === 'Normal');
  const priority = [...empty, ...critical];
  const rows = (view === 'Todos' ? props.items : view === 'Sem estoque' ? empty : priority).slice(
    0,
    6,
  );
  const value = (n: number) => (props.loading ? '—' : n.toLocaleString('pt-BR'));
  return (
    <div className="stock-desk">
      <aside className="desk-tasks" aria-label="Tarefas de estoque">
        <div className="desk-task-heading">
          <h2>O que vamos fazer?</h2>
          <p>Escolha uma tarefa para começar.</p>
        </div>
        <button
          className="desk-task desk-receive"
          onClick={props.onReceive}
          disabled={props.loading || !props.items.length}
        >
          <ArrowDownToLine size={24} aria-hidden="true" />
          <span>
            <strong>Receber materiais</strong>
            <small>Registrar uma entrada</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
        <button
          className="desk-task"
          onClick={props.onWithdraw}
          disabled={props.loading || !props.items.length}
        >
          <ArrowUpFromLine size={24} aria-hidden="true" />
          <span>
            <strong>Retirar materiais</strong>
            <small>Registrar uma saída</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
        <button className="desk-task" onClick={props.onBrowse}>
          <Search size={24} aria-hidden="true" />
          <span>
            <strong>Encontrar um material</strong>
            <small>Consultar o estoque completo</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
        {props.canEdit && (
          <button className="desk-create" onClick={props.onCreate}>
            <Plus size={18} aria-hidden="true" /> Cadastrar material
          </button>
        )}
        {!props.loading && !props.items.length && (
          <p className="desk-guidance">
            {props.canEdit
              ? 'Comece cadastrando o primeiro material.'
              : 'Peça ao responsável que cadastre os materiais da unidade.'}
          </p>
        )}
        <section className="desk-reminders" aria-labelledby="desk-reminders-title">
          <h2 id="desk-reminders-title">Não deixe passar</h2>
          <button onClick={props.onLots}>
            <Archive size={18} aria-hidden="true" />
            <span>
              Validades dos lotes
              <small>
                {props.loading
                  ? 'Carregando…'
                  : `${props.expired} ${props.expired === 1 ? 'lote vencido' : 'lotes vencidos'}`}
              </small>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          <button onClick={props.onHistory}>
            <CheckCheck size={18} aria-hidden="true" />
            <span>
              Movimentações<small>Conferir entradas e saídas</small>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </section>
      </aside>
      <div className="desk-ledger">
        <div className="desk-balance" aria-label="Resumo do estoque" aria-busy={props.loading}>
          <div>
            <strong>{value(props.items.length)}</strong>
            <span>Materiais ativos</span>
          </div>
          <button onClick={() => props.onFilter('Normal')}>
            <strong>{value(normal.length)}</strong>
            <span>Estoque adequado</span>
          </button>
          <button onClick={() => props.onFilter('Crítico')}>
            <strong>{value(critical.length)}</strong>
            <span>Estoque baixo</span>
          </button>
          <button onClick={() => props.onFilter('Zerado')}>
            <strong>{value(empty.length)}</strong>
            <span>Sem estoque</span>
          </button>
        </div>
        <section
          className="desk-queue"
          aria-labelledby="desk-queue-title"
          aria-busy={props.loading}
        >
          <div className="desk-queue-heading">
            <div>
              <h2 id="desk-queue-title">Acompanhe os materiais</h2>
              <p>Confira o saldo e resolva o que precisa de atenção.</p>
            </div>
            <button className="desk-link" onClick={props.onBrowse}>
              Ver estoque completo
            </button>
          </div>
          <div className="desk-filters" aria-label="Filtrar lista de materiais">
            {['Prioridades', 'Sem estoque', 'Todos'].map((label) => (
              <button key={label} onClick={() => setView(label)} aria-pressed={view === label}>
                {label}
              </button>
            ))}
          </div>
          <div className="desk-queue-labels" aria-hidden="true">
            <span>Material</span>
            <span>Disponível</span>
            <span>Situação</span>
            <span>Ações</span>
          </div>
          {props.loading ? (
            <p className="desk-empty" role="status">
              Carregando os materiais…
            </p>
          ) : rows.length ? (
            <ul className="desk-materials">
              {rows.map((item) => {
                const status = getStockStatus(item);
                return (
                  <li key={item.id}>
                    <div className="desk-material-name">
                      <strong>{item.nome}</strong>
                      <span>{item.categoria}</span>
                    </div>
                    <div className="desk-quantity">
                      <strong>{item.saldo.toLocaleString('pt-BR')}</strong>
                      <span>{item.unidade}</span>
                    </div>
                    <span
                      className={
                        'desk-state ' +
                        (status === 'Zerado'
                          ? 'desk-state-empty'
                          : status === 'Crítico'
                            ? 'desk-state-low'
                            : '')
                      }
                    >
                      {status === 'Zerado'
                        ? 'Sem estoque'
                        : status === 'Crítico'
                          ? 'Estoque baixo'
                          : status === 'Normal'
                            ? 'Adequado'
                            : status}
                    </span>
                    <div className="desk-row-actions">
                      {props.canEdit ? (
                        <>
                          <button
                            onClick={() => props.onEdit(item)}
                            aria-label={'Editar ' + item.nome}
                          >
                            <Pencil size={17} aria-hidden="true" />
                          </button>
                          <button
                            onClick={() => props.onRemove(item)}
                            aria-label={'Desativar ' + item.nome}
                          >
                            <Ban size={17} aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <span>Consulta</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="desk-empty">
              <CheckCheck size={28} aria-hidden="true" />
              <h3>
                {props.items.length ? 'Nenhum material nesta situação' : 'Seu estoque começa aqui'}
              </h3>
              <p>
                {props.items.length
                  ? 'Consulte todos os materiais para continuar.'
                  : 'Os materiais cadastrados aparecerão nesta lista.'}
              </p>
              <button className="desk-link" onClick={props.onBrowse}>
                Consultar materiais
              </button>
            </div>
          )}
          <div className="desk-queue-footer">
            <span>
              {props.loading
                ? 'Atualizando…'
                : `${rows.length} ${rows.length === 1 ? 'material exibido' : 'materiais exibidos'}`}
            </span>
            <span>Saldo atualizado a cada movimentação</span>
          </div>
        </section>
        <div className="desk-analysis">{props.children}</div>
      </div>
    </div>
  );
}
