import { userMessage } from '../../lib/userMessage';
import { usePagedList } from '../../lib/usePageSize';
import { Pagination } from '../../components/Pagination';
import { MaterialIcon } from '../../components/MaterialIcon';
import { SearchableSelect } from '../../components/SearchableSelect';
import { AccountSecurity } from './AccountSecurity';
import { useCallback, useEffect, useRef, useState } from 'react';
import { X, UserRound, ShieldCheck, History, Plus } from 'lucide-react';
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
  acoes_estoque: 'Ação de estoque',
  estoque_config: 'Configuração de alertas',
  alerta_destinatarios: 'Destinatário',
  catalogo_opcoes: 'Opção do catálogo',
};
const auditActions: Record<string, string> = {
  INSERT: 'Cadastro realizado',
  UPDATE: 'Cadastro atualizado',
  DELETE: 'Cadastro removido',
  conferencia_fisica: 'Contagem conferida',
  contagem_inicial: 'Contagem inicial registrada',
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
  papel: 'Tipo de acesso',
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

const requestStatusLabels: Record<string, string> = {
  aberta: 'A solicitar',
  em_andamento: 'Aguardando entrega',
  resolvida: 'Encerrada',
};

type Request = {
  id: string;
  insumo_id: string;
  quantidade: number;
  quantidade_recebida?: number;
  providencia: string;
  prazo: string;
  status: string;
  observacao: string;
  responsavel: string | null;
  criado_em: string;
  resolvido_em: string | null;
};
export function ReplenishmentsPage({
  items,
  showList,
  canManage,
  receiptVersion,
  onReceive,
  onChange,
  seed,
  onSeedConsumed,
  onInspect,
}: {
  items: Item[];
  showList: boolean;
  canManage: boolean;
  receiptVersion: number;
  onReceive: (request: { id: string; itemId: string; remaining: number }) => void;
  onChange: () => Promise<void>;
  seed?: { item: string; alert: string | null };
  onSeedConsumed: () => void;
  onInspect?: (item: Item) => void;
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
  const closing = useRef(false);
  const openForm = (id = '', alert: string | null = null) => {
    setItem(id);
    setQty(1);
    setAction('');
    setDeadline('');
    setResponsible('');
    setSourceAlert(alert);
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
    if (r.error)
      notify(
        'Não foi possível consultar os pedidos. Confira sua conexão e abra Reposições novamente.',
      );
    else setRows(r.data || []);
  }, [notify]);
  useEffect(() => {
    void load();
  }, [load, receiptVersion]);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      await load();
      await onChange();
    } catch (e) {
      notify(userMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const requests = usePagedList(rows);
  return (
    <div className={showList ? 'feature-stack' : undefined}>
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
              <h2 id="replenishment-title">Registrar pedido de reposição</h2>
              <p className="muted">
                Registre o pedido que a equipe vai fazer. O envio ao almoxarifado é feito pelo canal
                que a UBS já usa.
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
                  p_alerta: sourceAlert,
                });
                if (r.error) throw new Error(r.error.message);
                setAction('');
                setFormOpen(false);
                notify(
                  'Pedido registrado. Envie ao almoxarifado pelo canal utilizado pela UBS.',
                  'success',
                );
              });
            }}
          >
            <label>
              Material
              <SearchableSelect
                required
                value={item}
                onChange={(event) => setItem(event.target.value)}
              >
                <option value="" disabled>
                  Selecione o material
                </option>
                {items
                  .filter((material) => material.ativo)
                  .map((material) => (
                    <option key={material.id} value={material.id}>
                      {material.nome} — {material.unidade}
                    </option>
                  ))}
              </SearchableSelect>
            </label>
            <div className="form-grid">
              <label>
                Quantidade solicitada{' '}
                {item && `(${items.find((material) => material.id === item)?.unidade ?? ''})`}
                <input
                  type="number"
                  min={1}
                  required
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                />
              </label>
              <label>
                Data prevista para receber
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
              O que será feito para conseguir o material?
              <textarea
                required
                minLength={3}
                maxLength={1000}
                value={action}
                onChange={(e) => setAction(e.target.value)}
              />
            </label>
            <label>
              Responsável pelo acompanhamento (opcional)
              <SearchableSelect
                value={responsible}
                onChange={(e) => setResponsible(e.target.value)}
              >
                <option value="">Não atribuído (opcional)</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </SearchableSelect>
            </label>
            <p className="help-text">
              Opcional. Se uma pessoa cuida de todo o estoque da unidade, não é necessário
              selecionar um responsável a cada pedido.
            </p>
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
                {busy ? 'Salvando…' : 'Registrar pedido'}
              </button>
            </div>
          </form>
        </dialog>
      )}
      {showList && (
        <section aria-label="Solicitações de reposição">
          <div className="feature-actions replenishments-actions">
            <p className="help-text replenishments-intro">
              {canManage
                ? 'Envie o pedido pelo canal do almoxarifado. Registre o envio aqui e, quando o material chegar, registre o recebimento.'
                : 'Você pode acompanhar os pedidos aqui. O responsável pelo estoque ou o administrador marca o pedido como solicitado e registra a entrega.'}
            </p>

            <button
              type="button"
              className="secondary"
              disabled={busy || !items.some((material) => material.ativo)}
              onClick={() => openForm()}
            >
              <Plus size={18} aria-hidden="true" /> Registrar pedido de reposição
            </button>
          </div>
          {rows.length > 0 ? (
            <div className="table-wrap replenishment-table">
              <table role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col">Material</th>
                    <th scope="col">Quantidade</th>
                    <th scope="col">Prazo</th>
                    <th scope="col">Situação</th>
                    <th scope="col">Responsável</th>
                    {canManage && <th scope="col">Ações</th>}
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {requests.items.map((request) => {
                    const material = items.find((item) => item.id === request.insumo_id);
                    const responsible = people.find((person) => person.id === request.responsavel);
                    const received = request.quantidade_recebida ?? 0;
                    const remaining = request.quantidade - received;
                    const status =
                      request.status === 'resolvida' && remaining === 0
                        ? 'Recebido'
                        : (requestStatusLabels[request.status] ?? request.status);
                    const pending = request.status !== 'resolvida';
                    const today = todayInFortaleza();
                    const overdue = pending && request.prazo < today;
                    const elapsed = Math.max(
                      0,
                      (Date.parse(today) -
                        Date.parse(todayInFortaleza(new Date(request.criado_em)))) /
                        86400000,
                    );
                    return (
                      <tr role="row" key={request.id}>
                        <td role="cell" data-label="Material">
                          <div className="table-identity">
                            <MaterialIcon name={material?.nome ?? 'Material indisponível'} />
                            {material && onInspect ? (
                              <button
                                type="button"
                                className="material-name-link"
                                onClick={() => onInspect(material)}
                              >
                                {material.nome}
                              </button>
                            ) : (
                              <b className="table-title">
                                {material?.nome ?? 'Material indisponível'}
                              </b>
                            )}
                          </div>
                          {request.providencia?.trim() && (
                            <div className="help-text">{request.providencia}</div>
                          )}
                          {request.observacao?.trim() && (
                            <div className="help-text">{request.observacao}</div>
                          )}
                        </td>
                        <td role="cell" data-label="Quantidade">
                          {request.quantidade} {material?.unidade}
                          {received > 0 && (
                            <div className="help-text">
                              {received} de {request.quantidade} recebidos
                            </div>
                          )}
                        </td>
                        <td role="cell" data-label="Prazo">
                          {request.prazo?.split('-').reverse().join('/') || 'Sem prazo'}
                        </td>
                        <td role="cell" data-label="Situação">
                          <span
                            className={`tag ${
                              overdue
                                ? 'zerado'
                                : !pending
                                  ? 'normal'
                                  : request.status === 'em_andamento'
                                    ? 'entrada'
                                    : 'critico'
                            }`}
                          >
                            {status}
                          </span>
                          {overdue && (
                            <div className="help-text replenishment-overdue">Prazo vencido</div>
                          )}
                          {pending && !overdue && (
                            <div className="help-text">
                              {elapsed === 0
                                ? 'Hoje'
                                : `${elapsed} ${elapsed === 1 ? 'dia' : 'dias'} em aberto`}
                            </div>
                          )}
                          {!pending && request.resolvido_em && (
                            <div className="help-text">
                              {new Date(request.resolvido_em).toLocaleDateString('pt-BR', {
                                timeZone: 'America/Fortaleza',
                              })}
                            </div>
                          )}
                        </td>
                        <td role="cell" data-label="Responsável">
                          {responsible?.nome ||
                            (request.responsavel ? 'Nome indisponível' : 'Sem responsável')}
                        </td>
                        {canManage && (
                          <td role="cell" data-label="Ações">
                            {request.status === 'aberta' && (
                              <button
                                type="button"
                                className="text-button"
                                disabled={busy}
                                onClick={() =>
                                  void run(async () => {
                                    const observation = request.observacao?.trim();
                                    const { error } = await supabase.rpc('atualizar_reposicao', {
                                      p_id: request.id,
                                      p_status: 'em_andamento',
                                      p_observacao:
                                        observation && observation.length >= 3
                                          ? request.observacao
                                          : 'Pedido solicitado ao almoxarifado.',
                                    });
                                    if (error) throw new Error(error.message);
                                    notify('Pedido marcado como solicitado.', 'success');
                                  })
                                }
                              >
                                Registrar envio ao almoxarifado
                              </button>
                            )}
                            {request.status === 'em_andamento' &&
                              material?.ativo &&
                              remaining > 0 && (
                                <button
                                  type="button"
                                  className="text-button"
                                  disabled={busy}
                                  onClick={() =>
                                    onReceive({
                                      id: request.id,
                                      itemId: request.insumo_id,
                                      remaining,
                                    })
                                  }
                                >
                                  Registrar recebimento
                                </button>
                              )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty-state">Nenhuma solicitação registrada.</p>
          )}
          {requests.pagination.total > 1 && <Pagination {...requests.pagination} />}
        </section>
      )}
    </div>
  );
}

export function UsersPage({
  profile,
  onNameChange,
}: {
  profile: Profile;
  onNameChange: (name: string) => void;
}) {
  const { notify } = useActionDialog();
  const [name, setName] = useState(profile.nome.includes('@') ? '' : profile.nome);
  const [savingName, setSavingName] = useState(false);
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
        notify(
          'Não foi possível carregar as atividades recentes. Confira sua conexão e abra Minha conta novamente.',
        );
        return;
      }
      setAudit(events.data || []);
      setNames(Object.fromEntries((people.data || []).map((person) => [person.id, person.nome])));
    })();
    return () => {
      cancelled = true;
    };
  }, [profile.papel, notify]);
  const activity = usePagedList(audit);
  return (
    <div className="feature-stack account-page">
      <section className="panel account-overview" aria-label="Resumo da conta">
        <span className="account-profile-icon" aria-hidden="true">
          <UserRound size={28} />
        </span>
        <div className="account-identity">
          <h2>{profile.nome && !profile.nome.includes('@') ? profile.nome : 'Minha conta'}</h2>
          <p>
            {profile.papel === 'admin'
              ? 'Administrador'
              : profile.papel === 'estoquista'
                ? 'Responsável pelo estoque'
                : 'Profissional de saúde'}
          </p>
        </div>
        <span className={'tag ' + (profile.ativo ? 'normal' : 'indefinido')}>
          {profile.ativo ? 'Acesso ativo' : 'Acesso inativo'}
        </span>
      </section>
      <div className="account-grid">
        <section className="panel account-card" aria-labelledby="account-profile-title">
          <div className="account-card-heading">
            <UserRound size={20} aria-hidden="true" />
            <h2 id="account-profile-title">Dados da conta</h2>
          </div>
          <p className="muted">Escolha como seu nome aparece no sistema.</p>
          <form
            className="feature-form"
            onSubmit={async (event) => {
              event.preventDefault();
              const trimmedName = name.trim();
              if (savingName || trimmedName === profile.nome) return;
              if (trimmedName.length < 2 || trimmedName.includes('@')) {
                notify('Informe seu nome para exibir na barra lateral.');
                return;
              }
              setSavingName(true);
              try {
                const { data, error } = await supabase.rpc('alterar_meu_nome', {
                  p_nome: trimmedName,
                });
                if (error) throw error;
                onNameChange(data);
                setName(data);
                notify('Nome atualizado.', 'success');
              } catch {
                notify(
                  'Não foi possível salvar seu nome. Confira o preenchimento e a conexão e tente novamente.',
                );
              } finally {
                setSavingName(false);
              }
            }}
          >
            <label>
              Nome de exibição
              <input
                autoComplete="name"
                required
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={savingName}
              />
            </label>
            <button className="secondary" disabled={savingName || name.trim() === profile.nome}>
              {savingName ? 'Salvando…' : 'Salvar nome'}
            </button>
          </form>
        </section>
        <section className="panel account-card" aria-labelledby="account-security-title">
          <div className="account-card-heading">
            <ShieldCheck size={20} aria-hidden="true" />
            <h2 id="account-security-title">Segurança</h2>
          </div>
          <p className="muted">Atualize sua senha para manter o acesso protegido.</p>
          <AccountSecurity />
        </section>
      </div>
      {profile.papel === 'admin' && (
        <section className="panel account-activity">
          <div className="panel-title">
            <div>
              <h2 className="account-card-heading">
                <History size={20} aria-hidden="true" /> Atividades recentes
              </h2>
              <p className="muted">Últimos 50 registros de alterações no sistema.</p>
            </div>
          </div>
          {loading && <p role="status">Carregando atividades…</p>}
          {failed && <p role="status">As atividades estão indisponíveis no momento.</p>}
          {!loading && !failed && !audit.length && (
            <p className="empty-state">Nenhuma atividade registrada.</p>
          )}
          <ol className="audit-list">
            {activity.items.map((event) => {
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
          {activity.pagination.total > 1 && <Pagination {...activity.pagination} />}
        </section>
      )}
    </div>
  );
}
