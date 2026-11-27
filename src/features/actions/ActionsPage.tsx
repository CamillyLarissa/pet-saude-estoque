import { withReadTimeout } from '../../lib/withReadTimeout';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { Item, Profile } from '../../domain/types';
import { daysOpen } from '../../domain/monitoring';
import { todayInFortaleza } from '../../domain/dates';
import { SearchableSelect } from '../../components/SearchableSelect';
import { Pagination } from '../../components/Pagination';
import { useActionDialog } from '../../components/ActionDialogProvider';
import { usePagedList } from '../../lib/usePageSize';
import { readPages } from '../../lib/readPages';
import { supabase } from '../../lib/client';
import { userMessage } from '../../lib/userMessage';

type Action = {
  id: string;
  insumo_id: string;
  alerta_id: string | null;
  tipo: string;
  data_alerta: string;
  providencia: string;
  responsavel: string | null;
  prazo: string;
  status: string;
  observacao: string;
  criado_por: string;
  atualizado_em: string;
  resolvido_em: string | null;
};
const types = {
  zerado: 'Estoque zerado',
  baixo: 'Estoque baixo',
  reposicao: 'Reposição',
  validade: 'Validade',
  divergencia: 'Divergência na contagem',
  outro: 'Outro',
};
const statuses = { aberta: 'Aberta', em_andamento: 'Em andamento', resolvida: 'Resolvida' };
const dateLabel = (date: string) => date.split('-').reverse().join('/');
export type ActionSeed = { item: string; alert: string; type: string; date: string };
export function ActionsPage({
  items,
  profile,
  seed,
  onSeedConsumed,
}: {
  items: Item[];
  profile: Profile;
  seed?: ActionSeed;
  onSeedConsumed: () => void;
}) {
  const { notify, confirmAction } = useActionDialog();
  const [rows, setRows] = useState<Action[]>([]);
  const [people, setPeople] = useState<{ id: string; nome: string }[]>([]);
  const [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false),
    [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('pendentes'),
    [query, setQuery] = useState(''),
    [overdue, setOverdue] = useState(false);
  const [draft, setDraft] = useState<Partial<Action> | null>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    previousFocus = useRef<HTMLElement | null>(null);
  const initial = useRef('');
  const closing = useRef(false);
  const generation = useRef(0);
  const today = todayInFortaleza();
  const load = useCallback(async () => {
    const token = ++generation.current;
    setLoading(true);
    setFailed(false);
    try {
      const [actions, responsibles] = await withReadTimeout(
        Promise.all([
          readPages<Action>((from, to) =>
            supabase.from('acoes_estoque').select('*').order('prazo').order('id').range(from, to),
          ),
          supabase.rpc('listar_responsaveis'),
        ]),
      );
      if (token !== generation.current) return;
      if (actions.error) throw actions.error;
      setRows(actions.data || []);
      if (responsibles.error) throw responsibles.error;
      setPeople(responsibles.data || []);
    } catch (error) {
      if (token === generation.current) {
        setFailed(true);
        notify('Não foi possível carregar as ações. ' + userMessage(error));
      }
    } finally {
      if (token === generation.current) setLoading(false);
    }
  }, [notify]);
  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [load]);
  const open = (action?: Partial<Action>) => {
    const value = action ?? {
      insumo_id: '',
      tipo: 'outro',
      data_alerta: today,
      providencia: '',
      responsavel: '',
      prazo: today,
      status: 'aberta',
      observacao: '',
      alerta_id: null,
    };
    initial.current = JSON.stringify(value);
    setDraft(value);
  };
  useEffect(() => {
    if (!seed) return;
    open({
      insumo_id: seed.item,
      alerta_id: seed.alert,
      tipo: seed.type,
      data_alerta: seed.date,
      providencia: '',
      responsavel: '',
      prazo: today,
      status: 'aberta',
      observacao: '',
    });
    onSeedConsumed();
  }, [seed]);
  const isOpen = draft !== null;
  useEffect(() => {
    if (!isOpen) return;
    previousFocus.current = document.activeElement as HTMLElement | null;
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      previousFocus.current?.focus();
    };
  }, [isOpen]);
  const close = async () => {
    if (busy || closing.current) return;
    closing.current = true;
    try {
      if (
        JSON.stringify(draft) !== initial.current &&
        !(await confirmAction({
          title: 'Descartar o preenchimento?',
          description: 'As alterações desta ação não serão salvas.',
          confirmLabel: 'Descartar',
          variant: 'danger',
        }))
      )
        return;
      setDraft(null);
    } finally {
      closing.current = false;
    }
  };
  const update = (field: keyof Action, value: string) =>
    setDraft((current) => ({ ...current, [field]: value }));
  const filtered = rows.filter((action) => {
    const material = items.find((item) => item.id === action.insumo_id);
    return (
      (filter === 'todos' ||
        (filter === 'pendentes' ? action.status !== 'resolvida' : action.status === filter)) &&
      (!overdue || (action.status !== 'resolvida' && action.prazo < today)) &&
      `${material?.nome ?? ''} ${action.providencia}`
        .toLocaleLowerCase('pt-BR')
        .includes(query.toLocaleLowerCase('pt-BR').trim())
    );
  });
  const page = usePagedList(filtered);
  return (
    <div className="feature-stack">
      <div className="material-view-toolbar">
        <p className="help-text">Registrar uma ação não envia pedidos nem altera o estoque.</p>
        <div className="feature-actions">
          <button
            type="button"
            className="text-button"
            disabled={loading || busy}
            onClick={() => void load()}
          >
            Atualizar lista
          </button>
          <button
            type="button"
            className="secondary"
            disabled={!items.some((item) => item.ativo)}
            onClick={() => open()}
          >
            <Plus size={18} aria-hidden="true" /> Registrar ação
          </button>
        </div>
      </div>
      <section className="panel" aria-label="Lista de ações de estoque">
        <div className="history-filters actions-filters">
          <label>
            Buscar material ou providência
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                page.pagination.onChange(1);
              }}
            />
          </label>
          <label>
            Situação
            <SearchableSelect
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                page.pagination.onChange(1);
              }}
            >
              <option value="pendentes">Pendentes</option>
              <option value="todos">Todas</option>
              {Object.entries(statuses).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SearchableSelect>
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={overdue}
              onChange={(e) => {
                setOverdue(e.target.checked);
                page.pagination.onChange(1);
              }}
            />
            Somente atrasadas
          </label>
        </div>
        {loading ? (
          <p role="status">Carregando ações…</p>
        ) : failed ? (
          <div className="notice feature-actions" role="alert">
            <span>Não foi possível atualizar a lista. Confira a conexão e tente novamente.</span>
            <button type="button" className="secondary" onClick={() => void load()}>
              Tentar novamente
            </button>
          </div>
        ) : page.items.length ? (
          <>
            <div className="table-wrap stock-actions-table">
              <table role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    {[
                      'Material e providência',
                      'Alerta',
                      'Responsável',
                      'Prazo',
                      'Situação',
                      'Ações',
                    ].map((label) => (
                      <th key={label} scope="col">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {page.items.map((action) => {
                    const late = action.status !== 'resolvida' && action.prazo < today;
                    const end = action.resolvido_em
                      ? todayInFortaleza(new Date(action.resolvido_em))
                      : today;
                    const canEdit =
                      profile.papel !== 'profissional' ||
                      action.criado_por === profile.id ||
                      action.responsavel === profile.id;
                    return (
                      <tr key={action.id} role="row">
                        <td role="cell" data-label="Material e providência">
                          <strong className="table-title">
                            {items.find((item) => item.id === action.insumo_id)?.nome ??
                              'Material indisponível'}
                          </strong>
                          <p className="help-text">{action.providencia}</p>
                          {action.observacao && (
                            <p className="help-text">Observação: {action.observacao}</p>
                          )}
                        </td>
                        <td role="cell" data-label="Alerta">
                          {types[action.tipo as keyof typeof types]}
                          <div className="help-text action-date">
                            {dateLabel(action.data_alerta)}
                          </div>
                        </td>
                        <td role="cell" data-label="Responsável">
                          {people.find((person) => person.id === action.responsavel)?.nome ??
                            (action.responsavel ? 'Nome indisponível' : 'Não atribuído')}
                        </td>
                        <td role="cell" data-label="Prazo">
                          <span className="action-date">{dateLabel(action.prazo)}</span>
                          {late && <span className="help-text action-overdue">Prazo vencido</span>}
                        </td>
                        <td role="cell" data-label="Situação">
                          <span
                            className={
                              'tag ' +
                              (late
                                ? 'zerado'
                                : action.status === 'resolvida'
                                  ? 'normal'
                                  : 'neutral')
                            }
                          >
                            {statuses[action.status as keyof typeof statuses]}
                          </span>
                          <div className="help-text">
                            {action.resolvido_em
                              ? `Resolvida em ${dateLabel(end)} · ${daysOpen(action.data_alerta, end)} dias em aberto`
                              : `${daysOpen(action.data_alerta, today)} dias em aberto`}
                          </div>
                        </td>
                        <td role="cell" data-label="Ações">
                          {canEdit ? (
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => open(action)}
                            >
                              Atualizar ação
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination {...page.pagination} />
          </>
        ) : (
          <p className="empty-state">
            Nenhuma ação encontrada. Registre uma providência ou ajuste os filtros.
          </p>
        )}
      </section>
      {draft && (
        <dialog
          ref={dialog}
          className="modal"
          aria-labelledby="stock-action-title"
          onCancel={(e) => {
            e.preventDefault();
            void close();
          }}
        >
          <div className="modal-title">
            <h2 id="stock-action-title">{draft.id ? 'Atualizar ação' : 'Registrar ação'}</h2>
            <button
              type="button"
              className="ghost icon-button"
              aria-label="Fechar formulário"
              disabled={busy}
              onClick={() => void close()}
            >
              <X size={22} />
            </button>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              if (
                !(await confirmAction({
                  title: draft.status === 'resolvida' ? 'Concluir esta ação?' : 'Salvar esta ação?',
                  description:
                    'Esta providência ficará no histórico. Nenhuma quantidade de estoque será alterada.',
                  confirmLabel: 'Salvar ação',
                }))
              )
                return;
              setBusy(true);
              try {
                const result = await supabase.rpc('salvar_acao_estoque', {
                  p_id: draft.id ?? null,
                  p_insumo: draft.insumo_id,
                  p_alerta: draft.alerta_id ?? null,
                  p_tipo: draft.tipo,
                  p_data: draft.data_alerta,
                  p_providencia: draft.providencia,
                  p_responsavel: draft.responsavel || null,
                  p_prazo: draft.prazo,
                  p_status: draft.status,
                  p_observacao: draft.observacao ?? '',
                  p_versao: draft.atualizado_em ?? null,
                });
                if (result.error) throw result.error;
                setDraft(null);
                notify('Ação salva no histórico.', 'success');
                await load();
              } catch (error) {
                notify(userMessage(error));
              } finally {
                setBusy(false);
              }
            }}
          >
            <fieldset disabled={busy}>
              <label>
                Material
                <SearchableSelect
                  required
                  value={draft.insumo_id ?? ''}
                  disabled={Boolean(draft.alerta_id)}
                  onChange={(e) => update('insumo_id', e.target.value)}
                >
                  <option value="" disabled>
                    Selecione o material
                  </option>
                  {items
                    .filter((item) => item.ativo || item.id === draft.insumo_id)
                    .map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.nome}
                      </option>
                    ))}
                </SearchableSelect>
              </label>
              <label>
                Assunto
                <SearchableSelect
                  value={draft.tipo}
                  onChange={(e) => update('tipo', e.target.value)}
                >
                  {Object.entries(types).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </SearchableSelect>
              </label>
              <div className="form-grid">
                <label>
                  Data do alerta
                  <input
                    type="date"
                    required
                    max={today}
                    value={draft.data_alerta}
                    onChange={(e) => update('data_alerta', e.target.value)}
                  />
                </label>
                <label>
                  Prazo para agir
                  <input
                    type="date"
                    required
                    min={draft.data_alerta}
                    value={draft.prazo}
                    onChange={(e) => update('prazo', e.target.value)}
                  />
                </label>
              </div>
              <label>
                O que será feito?
                <textarea
                  required
                  minLength={3}
                  maxLength={1000}
                  rows={3}
                  value={draft.providencia}
                  onChange={(e) => update('providencia', e.target.value)}
                />
              </label>
              <label>
                Responsável (opcional)
                <SearchableSelect
                  value={draft.responsavel ?? ''}
                  onChange={(e) => update('responsavel', e.target.value)}
                >
                  <option value="">Não atribuído</option>
                  {people.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.nome}
                    </option>
                  ))}
                </SearchableSelect>
              </label>
              <label>
                Situação
                <SearchableSelect
                  value={draft.status}
                  onChange={(e) => update('status', e.target.value)}
                >
                  {Object.entries(statuses).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </SearchableSelect>
              </label>
              <label>
                Observação (opcional)
                <textarea
                  maxLength={1000}
                  rows={3}
                  value={draft.observacao}
                  onChange={(e) => update('observacao', e.target.value)}
                />
              </label>
            </fieldset>
            <div className="form-actions">
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => void close()}
              >
                Cancelar
              </button>
              <button className="primary" disabled={busy}>
                {busy ? 'Salvando…' : 'Salvar ação'}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  );
}
