import { SearchableSelect } from '../../components/SearchableSelect';
import { AccountSecurity } from './AccountSecurity';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { todayInFortaleza, validReplenishmentDeadline } from '../../domain/dates';
import type { Item, Profile } from '../../domain/types';
import { supabase } from '../../lib/client';
import { useActionDialog } from '../../components/ActionDialogProvider';

type AuditEvent = {
  id: number;
  entidade: string;
  acao: string;
  criado_em: string;
  usuario_id: string | null;
  antes: Record<string, unknown> | null;
  depois: Record<string, unknown> | null;
};
const auditEntities: Record<string, string> = {
  insumos: 'Material',
  lotes: 'Lote',
  profiles: 'Conta',
  reposicoes: 'Reposição',
  estoque_config: 'Configuração de alertas',
  alerta_destinatarios: 'Destinatário',
  catalogo_opcoes: 'Opção do catálogo',
};
const auditActions: Record<string, string> = {
  INSERT: 'Cadastro realizado',
  UPDATE: 'Cadastro atualizado',
  DELETE: 'Cadastro removido',
  conferencia_fisica: 'Contagem conferida',
  bloqueio: 'Bloqueio de lote atualizado',
};
const auditFields: Record<string, string> = {
  nome: 'Nome',
  categoria: 'Categoria',
  unidade: 'Unidade',
  saldo: 'Saldo',
  estoque_minimo: 'Estoque mínimo',
  ativo: 'Ativo',
  codigo: 'Código',
  controla_lote: 'Controle por lote',
  bloqueado: 'Bloqueado',
  validade: 'Validade',
  status: 'Situação',
  quantidade: 'Quantidade',
  providencia: 'Providência',
  prazo: 'Prazo',
  observacao: 'Observação',
  papel: 'Perfil',
  motivo: 'Motivo',
  valor: 'Valor',
  validado: 'Validado',
};
function auditValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Não informado';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  const labels: Record<string, string> = {
    admin: 'Administrador',
    estoquista: 'Responsável pelo estoque',
    profissional: 'Profissional',
    aberta: 'Aberta',
    em_andamento: 'Em andamento',
    resolvida: 'Resolvida',
  };
  return labels[String(value)] || String(value);
}

type Request = {
  id: string;
  insumo_id: string;
  quantidade: number;
  providencia: string;
  prazo: string;
  status: string;
  observacao: string;
  responsavel: string | null;
};
export function ReplenishmentsPage({
  items,
  canEdit,
  onChange,
  seed,
  onSeedConsumed,
}: {
  items: Item[];
  canEdit: boolean;
  onChange: () => Promise<void>;
  seed?: { item: string; alert: string };
  onSeedConsumed: () => void;
}) {
  const { notify, confirmAction } = useActionDialog();
  const [people, setPeople] = useState<{ id: string; nome: string }[]>([]);
  const [rows, setRows] = useState<Request[]>([]),
    [item, setItem] = useState(''),
    [qty, setQty] = useState(1),
    [action, setAction] = useState(''),
    [deadline, setDeadline] = useState(''),
    [busy, setBusy] = useState(false),
    [responsible, setResponsible] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [sourceAlert, setSourceAlert] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const initialForm = useRef('');
  const seedItem = useRef('');
  const closing = useRef(false);
  const openForm = (id = '', alert: string | null = null) => {
    setItem(id);
    setQty(1);
    setAction('');
    setDeadline('');
    setResponsible('');
    setSourceAlert(alert);
    seedItem.current = id;
    initialForm.current = JSON.stringify([id, 1, '', '', '']);
    setFormOpen(true);
  };
  const closeForm = async () => {
    if (busy || closing.current) return;
    closing.current = true;
    try {
      if (
        initialForm.current !== JSON.stringify([item, qty, action, deadline, responsible]) &&
        !(await confirmAction({
          title: 'Descartar solicita\u00e7\u00e3o?',
          description: 'Os dados preenchidos n\u00e3o ser\u00e3o salvos.',
          confirmLabel: 'Descartar',
          variant: 'danger',
        }))
      )
        return;
      setFormOpen(false);
    } finally {
      closing.current = false;
    }
  };
  useEffect(() => {
    if (!formOpen) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    previousFocus.current = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      previousFocus.current?.focus();
    };
  }, [formOpen]);
  useEffect(() => {
    if (seed) {
      openForm(seed.item, seed.alert);
      onSeedConsumed();
    }
  }, [seed]);
  const load = useCallback(async () => {
    const p = await supabase.rpc('listar_responsaveis');
    setPeople(p.data || []);
    const r = await supabase
      .from('reposicoes')
      .select('*')
      .order('criado_em', { ascending: false });
    if (r.error) notify('Não foi possível consultar as reposições.');
    else setRows(r.data || []);
  }, [notify]);
  useEffect(() => {
    void load();
  }, [load]);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      await load();
      await onChange();
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="feature-stack">
      <section className="panel">
        <div className="panel-title">
          <div>
            <h2>Materiais que precisam de reposição</h2>
            <p className="muted">
              Selecione um material para registrar a quantidade e o prazo de reposição.
            </p>
          </div>
          <button
            className="primary"
            onClick={() => openForm()}
            disabled={!items.some((i) => i.ativo)}
          >
            <Plus size={18} aria-hidden="true" /> Nova solicitação
          </button>
        </div>
        {items
          .filter(
            (i) =>
              i.ativo &&
              (i.saldo === 0 || (i.estoque_minimo !== null && i.saldo <= i.estoque_minimo)),
          )
          .map((i) => (
            <div className="recipient-row" key={i.id}>
              <span>
                {i.nome} · {i.saldo} {i.unidade} disponíveis · mínimo {i.estoque_minimo}
              </span>
              <button className="secondary" onClick={() => openForm(i.id)}>
                Solicitar reposição
              </button>
            </div>
          ))}
      </section>
      {formOpen && (
        <dialog
          ref={dialogRef}
          className="modal replenishment-modal"
          aria-labelledby="replenishment-title"
          onCancel={(event) => {
            event.preventDefault();
            void closeForm();
          }}
        >
          <div className="modal-title">
            <div>
              <h2 id="replenishment-title">Solicitar reposição</h2>
              <p className="muted">
                Defina o que precisa ser reposto e acompanhe a solicitação nesta tela.
              </p>
            </div>
            <button
              type="button"
              className="secondary icon-button"
              aria-label="Fechar solicitação"
              disabled={busy}
              onClick={() => void closeForm()}
            >
              <X size={20} />
            </button>
          </div>
          <form
            className="feature-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!validReplenishmentDeadline(deadline)) {
                notify(
                  'Escolha um prazo a partir de hoje. Datas anteriores n\u00e3o s\u00e3o permitidas.',
                );
                return;
              }
              void run(async () => {
                const r = await supabase.rpc('criar_reposicao', {
                  p_insumo: item,
                  p_quantidade: qty,
                  p_providencia: action,
                  p_prazo: deadline,
                  p_responsavel: responsible || null,
                  p_alerta: sourceAlert && seedItem.current === item ? sourceAlert : null,
                });
                if (r.error) throw r.error;
                setAction('');
                setFormOpen(false);
                notify('Solicitação de reposição registrada.', 'success');
              });
            }}
          >
            <label>
              Material
              <SearchableSelect value={item} required onChange={(e) => setItem(e.target.value)}>
                <option value="">Selecione</option>
                {items
                  .filter((i) => i.ativo)
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.nome}
                    </option>
                  ))}
              </SearchableSelect>
            </label>
            <div className="form-grid">
              <label>
                Quantidade solicitada
                <input
                  type="number"
                  min={1}
                  required
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                />
              </label>
              <label>
                Prazo
                <input
                  type="date"
                  min={todayInFortaleza()}
                  aria-describedby="replenishment-deadline-help"
                  onFocus={(event) => {
                    event.currentTarget.min = todayInFortaleza();
                  }}
                  required
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
                <span id="replenishment-deadline-help" className="help-text">
                  Informe hoje ou uma data futura para receber a reposição. Datas anteriores não são
                  permitidas.
                </span>
              </label>
            </div>
            <label>
              Providência / ação
              <textarea
                required
                minLength={3}
                maxLength={1000}
                value={action}
                onChange={(e) => setAction(e.target.value)}
              />
            </label>
            <label>
              Responsável (opcional)
              <SearchableSelect
                value={responsible}
                onChange={(e) => setResponsible(e.target.value)}
              >
                <option value="">Não atribuído</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </SearchableSelect>
            </label>
            <div className="feature-actions">
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => void closeForm()}
              >
                Cancelar
              </button>
              <button className="primary" disabled={busy}>
                {busy ? 'Salvando…' : 'Registrar solicitação'}
              </button>
            </div>
          </form>
        </dialog>
      )}
      <section className="panel">
        <h2>Acompanhamento das solicitações</h2>
        {rows.map((r) => (
          <article className="notification-card" key={r.id}>
            <strong>
              {items.find((i) => i.id === r.insumo_id)?.nome} · {r.quantidade} solicitados
            </strong>
            <p>{r.providencia}</p>
            <p>
              Prazo: {r.prazo} · {r.status} · Responsável:{' '}
              {people.find((p) => p.id === r.responsavel)?.nome || 'não atribuído'}
            </p>
            <p>{r.observacao}</p>
            {canEdit && (
              <form
                className="feature-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  void run(async () => {
                    const state = String(form.get('state'));
                    if (
                      !(await confirmAction({
                        title: 'Atualizar solicitação?',
                        description: `A solicitação passará para ${state}. A providência ficará no histórico.`,
                        confirmLabel: 'Atualizar status',
                      }))
                    )
                      return;
                    const result = await supabase.rpc('atualizar_reposicao', {
                      p_id: r.id,
                      p_status: state,
                      p_observacao: String(form.get('note')),
                    });
                    if (result.error) throw result.error;
                    notify('Solicitação atualizada.', 'success');
                  });
                }}
              >
                <label>
                  Status
                  <SearchableSelect name="state" defaultValue={r.status}>
                    <option value="aberta">Aberta</option>
                    <option value="em_andamento">Em andamento</option>
                    <option value="resolvida">Resolvida</option>
                  </SearchableSelect>
                </label>
                <label>
                  Providência / justificativa
                  <input name="note" required minLength={3} />
                </label>
                <button className="secondary" disabled={busy}>
                  Atualizar status
                </button>
              </form>
            )}
          </article>
        ))}
        {!rows.length && <p>Nenhuma solicitação registrada.</p>}
      </section>
    </div>
  );
}

export function UsersPage({ profile }: { profile: Profile }) {
  const { notify } = useActionDialog();
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(profile.papel === 'admin');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (profile.papel !== 'admin') return;
    let cancelled = false;
    void (async () => {
      const [events, people] = await Promise.all([
        supabase
          .from('auditoria')
          .select('id,entidade,acao,criado_em,usuario_id,antes,depois')
          .order('id', { ascending: false })
          .limit(50),
        supabase.from('profiles').select('id,nome'),
      ]);
      if (cancelled) return;
      setLoading(false);
      if (events.error || people.error) {
        setFailed(true);
        notify('Não foi possível carregar as atividades recentes.');
        return;
      }
      setAudit(events.data || []);
      setNames(Object.fromEntries((people.data || []).map((person) => [person.id, person.nome])));
    })();
    return () => {
      cancelled = true;
    };
  }, [profile.papel, notify]);
  return (
    <div className="feature-stack">
      <section className="panel">
        <AccountSecurity />
      </section>
      {profile.papel === 'admin' && (
        <section className="panel">
          <div className="panel-title">
            <div>
              <h2>Atividades recentes</h2>
              <p className="muted">Últimos 50 registros de alterações no sistema.</p>
            </div>
          </div>
          {loading && <p role="status">Carregando atividades…</p>}
          {failed && <p role="status">As atividades estão indisponíveis no momento.</p>}
          {!loading && !failed && !audit.length && (
            <p className="muted">Nenhuma atividade registrada.</p>
          )}
          <ol className="audit-list">
            {audit.map((event) => {
              const record = event.depois || event.antes;
              const title = record?.nome || record?.numero || record?.valor;
              const changes = Object.entries(auditFields).filter(
                ([field]) =>
                  event.depois &&
                  field in event.depois &&
                  (!event.antes ||
                    JSON.stringify(event.antes[field]) !== JSON.stringify(event.depois[field])),
              );
              return (
                <li key={event.id} className="audit-event">
                  <div className="audit-event-heading">
                    <strong>{auditActions[event.acao] || 'Alteração registrada'}</strong>
                    <time dateTime={event.criado_em}>
                      {new Date(event.criado_em).toLocaleString('pt-BR', {
                        timeZone: 'America/Fortaleza',
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </time>
                  </div>
                  <p>
                    {auditEntities[event.entidade] || 'Registro'}
                    {title ? `: ${title}` : ''}
                  </p>
                  {changes.length > 0 && (
                    <ul className="audit-changes">
                      {changes.map(([field, label]) => (
                        <li key={field}>
                          <span>{label}</span>{' '}
                          {event.antes && field in event.antes ? (
                            <>
                              <span className="muted">{auditValue(event.antes[field])}</span> →{' '}
                            </>
                          ) : null}
                          <strong>{auditValue(event.depois?.[field])}</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                  <small>
                    Por{' '}
                    {event.usuario_id
                      ? names[event.usuario_id] || 'Profissional da equipe'
                      : 'Sistema'}
                  </small>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
