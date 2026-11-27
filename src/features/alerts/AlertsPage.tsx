import { userMessage } from '../../lib/userMessage';
import { usePagedList } from '../../lib/usePageSize';
import { Pagination } from '../../components/Pagination';
import { MaterialIcon } from '../../components/MaterialIcon';
import { SearchableSelect } from '../../components/SearchableSelect';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Check, CircleHelp, FlaskConical, Mail, Plus } from 'lucide-react';
import { useActionDialog } from '../../components/ActionDialogProvider';
import { renderAlertEmail } from '../../../supabase/functions/_shared/email';
import { alertsService } from './service';
import { ExpiryTutorial } from './ExpiryTutorial';
import { supabase } from '../../lib/client';
import { withReadTimeout } from '../../lib/withReadTimeout';
import type { Alert, Mail as MailRecord, Recipient, Settings } from './service';
import type { Item, Lot } from '../../domain/types';
import { lotExpiryLabel, todayInFortaleza } from '../../domain/dates';

// Keep email controls available for a future release.
const EMAIL_UI_ENABLED = false;

const severityLabels = { info: 'Informativo', aviso: 'Atenção', critico: 'Crítico' };
const stateLabels = {
  aberto: 'Não lido',
  reconhecido: 'Lido',
  resolvido: 'Resolvido',
};

type Props = {
  onDemoNavigation: () => void;
  lots: Lot[];
  alerts: Alert[];
  authorNames: Readonly<Record<string, string>>;
  items: Item[];
  admin: boolean;
  mode: 'central' | 'demo' | 'settings';
  settingsSection?: 'alerts' | 'consumption';
  onChange: () => Promise<void>;
  replenishmentVersion?: number;
  onInspect: (alert: Alert, action?: 'request' | 'material') => void;
  onAction?: (alert: Alert) => void;
};
export function AlertsPage({
  alerts,
  authorNames,
  items,
  lots,
  admin,
  mode,
  settingsSection = 'alerts',
  replenishmentVersion,
  onChange,
  onInspect,
  onAction,
  onDemoNavigation,
}: Props) {
  const { notify, confirmAction } = useActionDialog();
  const alertGuide = useRef<HTMLDialogElement>(null);
  const [events, setEvents] = useState<
    {
      id: number;
      notificacao_id: string;
      estado: string;
      severidade: string;
      descricao: string;
      criado_em: string;
    }[]
  >([]);
  const [busy, setBusy] = useState(false),
    [filter, setFilter] = useState('ativos'),
    [name, setName] = useState(''),
    [kind, setKind] = useState('baixo'),
    [preview, setPreview] = useState<string>(''),
    [recipient, setRecipient] = useState('');
  const [recipients, setRecipients] = useState<Recipient[]>([]),
    [mails, setMails] = useState<MailRecord[]>([]),
    [attempts, setAttempts] = useState<
      { id: number; fila_id: string; sucesso: boolean; detalhe: string; criado_em: string }[]
    >([]);
  const [config, setConfig] = useState<Settings | null>(null),
    [email, setEmail] = useState(''),
    [demoAllowed, setDemoAllowed] = useState(true),
    [operationalAllowed, setOperationalAllowed] = useState(false),
    [health, setHealth] = useState('Ainda não verificado.');
  const load = useCallback(async () => {
    const ev = await alertsService.events();
    if (ev.error) notify('Não foi possível carregar o histórico de alertas. Tente novamente.');
    else setEvents(ev.data || []);
    if (!admin) return;
    const [a, b, c, d] = await Promise.all([
      alertsService.recipients(),
      alertsService.mails(),
      alertsService.settings(),
      alertsService.attempts(),
    ]);
    if (a.error || b.error || c.error || d.error) {
      notify('Não foi possível carregar a configuração de alertas. Tente novamente mais tarde.');
      return;
    }
    setRecipients(a.data || []);
    setMails(b.data || []);
    setConfig(
      c.data && { ...c.data, validade_dias: [...c.data.validade_dias].sort((a, b) => b - a) },
    );
    setAttempts(d.data || []);
  }, [admin, notify]);
  useEffect(() => {
    void load();
  }, [load]);
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      await onChange();
      await load();
    } catch (e) {
      notify(userMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const check = (r: { error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
  };
  const simulate = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const result = await alertsService.demo(name, kind);
      check(result);
      setPreview(String(result.data));
      notify(
        'Alerta de demonstração criado. Ele já aparece no dashboard e na central. Nenhum saldo operacional foi alterado.',
        'success',
      );
    });
  };
  const selected = alerts.find((a) => a.id === preview);
  const mailPreview = selected
    ? renderAlertEmail({
        titulo: selected.titulo,
        descricao: selected.descricao,
        demonstracao: selected.demonstracao,
      })
    : null;
  const activeRecipients = recipients.filter((r) => r.ativo && r.demonstracao);
  const today = todayInFortaleza();
  const lotsById = new Map(lots.map((lot) => [lot.id, lot]));
  const [urgency, setUrgency] = useState('');
  const [subject, setSubject] = useState('');
  const activeLot = (alert: Alert) =>
    alert.lote_id && alert.estado !== 'resolvido' ? lotsById.get(alert.lote_id) : undefined;
  const isExpired = (lot: Lot | undefined) => Boolean(lot?.validade && lot.validade < today);
  const visible = usePagedList(
    alerts.filter(
      (a) =>
        !a.demonstracao &&
        (!urgency || urgency === (isExpired(activeLot(a)) ? 'critico' : a.severidade)) &&
        (a.estado === 'resolvido') === (filter === 'resolvidos') &&
        (!subject ||
          (subject === 'estoque' &&
            (a.tipo === 'baixo' || a.tipo === 'zerado' || a.tipo === 'configuracao_lotes')) ||
          (subject === 'validade' && (a.tipo === 'vencido' || a.tipo.startsWith('validade_'))) ||
          (subject === 'reposicao' && a.tipo === 'reposicao')),
    ),
  );
  const stockAlertMaterials = JSON.stringify(
    [
      ...new Set(
        visible.items.flatMap((alert) =>
          alert.insumo_id && (alert.tipo === 'baixo' || alert.tipo === 'zerado')
            ? [alert.insumo_id]
            : [],
        ),
      ),
    ].sort(),
  );
  const [replenishments, setReplenishments] = useState<{
    key: string;
    version?: number;
    materials: Set<string>;
  }>();
  useEffect(() => {
    const ids: string[] = JSON.parse(stockAlertMaterials);
    if (mode !== 'central' || !ids.length) return;
    let current = true;
    void (async () => {
      try {
        const result = await withReadTimeout(
          supabase
            .from('reposicoes')
            .select('insumo_id,status')
            .in('insumo_id', ids)
            .in('status', ['aberta', 'em_andamento']),
        );
        if (current && !result.error) {
          setReplenishments({
            key: stockAlertMaterials,
            version: replenishmentVersion,
            materials: new Set(
              result.data
                .filter(
                  (request) => request.status === 'aberta' || request.status === 'em_andamento',
                )
                .map((request) => request.insumo_id),
            ),
          });
        }
      } catch {
        // The neutral action still opens the material when requests are unavailable.
      }
    })();
    return () => {
      current = false;
    };
  }, [mode, stockAlertMaterials, replenishmentVersion]);
  return (
    <div className="feature-stack">
      {mode === 'central' && (
        <section className="alerts-inbox" aria-label="Lista de alertas">
          <div className="alerts-toolbar">
            <div className="alerts-toolbar-heading">
              <button
                type="button"
                className="text-button alerts-guide-toggle"
                aria-label="Como funcionam os alertas"
                aria-haspopup="dialog"
                aria-controls="alerts-guide"
                onClick={() => alertGuide.current?.showModal()}
              >
                <CircleHelp size={18} aria-hidden="true" />
                <span>Entenda os alertas</span>
              </button>
            </div>
            <div className="alerts-filter-controls">
              <label className="alerts-urgency-filter">
                Situação
                <SearchableSelect
                  aria-label="Filtrar alertas por situação"
                  value={filter}
                  onChange={(event) => {
                    setFilter(event.target.value);
                    visible.pagination.onChange(1);
                  }}
                >
                  <option value="ativos">Pendentes</option>
                  <option value="resolvidos">Resolvidos</option>
                </SearchableSelect>
              </label>
              <label className="alerts-urgency-filter">
                Assunto
                <SearchableSelect
                  aria-label="Filtrar alertas por assunto"
                  value={subject}
                  onChange={(event) => {
                    setSubject(event.target.value);
                    visible.pagination.onChange(1);
                  }}
                >
                  <option value="">Todos</option>
                  <option value="estoque">Estoque</option>
                  <option value="validade">Vencimentos</option>
                  <option value="reposicao">Reposição</option>
                </SearchableSelect>
              </label>
              <label className="alerts-urgency-filter">
                Urgência
                <SearchableSelect
                  aria-label="Filtrar alertas por urgência"
                  value={urgency}
                  onChange={(event) => {
                    setUrgency(event.target.value);
                    visible.pagination.onChange(1);
                  }}
                >
                  <option value="">Todas</option>
                  <option value="critico">Crítico</option>
                  <option value="aviso">Atenção</option>
                  <option value="info">Informativo</option>
                </SearchableSelect>
              </label>
            </div>
          </div>
          <dialog
            ref={alertGuide}
            id="alerts-guide"
            className="modal alerts-guide"
            aria-labelledby="alerts-guide-title"
          >
            <div className="modal-title">
              <h2 id="alerts-guide-title">Como funcionam os alertas</h2>
            </div>
            <p className="muted">
              Use esta lista para identificar o que precisa de atenção e abrir a ação
              correspondente.
            </p>
            <h3>1. Escolha o que deseja acompanhar</h3>
            <p>
              Pendentes mostra situações que ainda precisam ser resolvidas. Resolvidos reúne os
              alertas encerrados. Assunto filtra estoque, vencimentos ou reposições; Urgência filtra
              a prioridade.
            </p>
            <h3>2. Confira a prioridade</h3>
            <dl>
              <dt>Crítico</dt>
              <dd>
                Confira primeiro. Pode indicar falta de estoque ou um lote vencido ou prestes a
                vencer.
              </dd>
              <dt>Atenção</dt>
              <dd>Confira assim que puder. Pode indicar estoque baixo ou reposição pendente.</dd>
              <dt>Informativo</dt>
              <dd>Aviso para consulta.</dd>
            </dl>
            <h3>3. Abra o material, lote ou reposição</h3>
            <p>
              Use a ação da linha, como Ver validade do lote ou Acompanhar reposição, para consultar
              a situação e tomar a providência necessária.
            </p>
            <p className="notice">
              Marcar como lido registra quem viu o aviso. Ele continua em Pendentes até a situação
              ser resolvida.
            </p>
            <div className="form-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => alertGuide.current?.close()}
              >
                Fechar
              </button>
            </div>
          </dialog>
          {visible.items.length > 0 && (
            <div className="table-wrap alerts-table">
              <table role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col">Alerta</th>
                    <th scope="col">Urgência</th>
                    <th scope="col" className="alerts-actions-column">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {visible.items.map((a) => {
                    const lot = activeLot(a);
                    const listedLot = a.lote_id ? lotsById.get(a.lote_id) : undefined;
                    const expired = isExpired(lot);
                    const lotWasExpired = expired || a.tipo === 'vencido';
                    const severity = expired ? 'critico' : a.severidade;
                    const reader = a.reconhecido_por ? authorNames[a.reconhecido_por] : undefined;
                    const relatedMaterial = items.find((item) => item.id === a.insumo_id);
                    const material = expired ? relatedMaterial : undefined;
                    const stockAlert = a.tipo === 'baixo' || a.tipo === 'zerado';
                    const knownRequests =
                      stockAlert &&
                      replenishments?.key === stockAlertMaterials &&
                      replenishments?.version === replenishmentVersion;
                    const hasRequest =
                      knownRequests && replenishments.materials.has(a.insumo_id ?? '');
                    const requestAction =
                      knownRequests &&
                      !hasRequest &&
                      a.estado !== 'resolvido' &&
                      items.some((item) => item.id === a.insumo_id);
                    return (
                      <tr role="row" key={a.id}>
                        <td role="cell" data-label="Alerta">
                          <div className="table-identity">
                            <MaterialIcon name={relatedMaterial?.nome ?? a.titulo} />
                            <strong className="table-title">
                              {material ? `Lote vencido: ${material.nome}` : a.titulo}
                            </strong>
                          </div>
                          <div className="alerts-row-meta">
                            {listedLot?.validade && (
                              <span className="alerts-meta">
                                Lote {listedLot.numero} · validade{' '}
                                {listedLot.validade.split('-').reverse().join('/')}
                              </span>
                            )}
                            <span className="alerts-state" data-state={a.estado}>
                              {a.estado === 'reconhecido' && reader
                                ? 'Lido por ' + reader
                                : stateLabels[a.estado]}
                            </span>
                            <details className="alerts-history">
                              <summary aria-label={`Detalhes: ${a.titulo}`}>Detalhes</summary>
                              <div className="alerts-description">
                                {lot?.validade
                                  ? `Lote ${lot.numero} · ${lotExpiryLabel(lot.validade, today)}.${expired ? ' Não utilizar.' : ''}`
                                  : a.descricao}
                              </div>
                              <div className="alerts-meta">
                                <time dateTime={a.detectado_em}>
                                  {new Date(a.detectado_em).toLocaleDateString('pt-BR', {
                                    timeZone: 'America/Fortaleza',
                                  })}
                                </time>
                              </div>
                              {a.estado === 'reconhecido' && (
                                <p>A leitura foi registrada. O alerta segue pendente.</p>
                              )}
                              {events
                                .filter((e) => e.notificacao_id === a.id)
                                .map((e) => (
                                  <p key={e.id}>
                                    {new Date(e.criado_em).toLocaleString('pt-BR')} · {e.estado} ·{' '}
                                    {e.severidade}
                                    <br />
                                    {e.descricao}
                                  </p>
                                ))}
                            </details>
                          </div>
                        </td>
                        <td role="cell" data-label="Urgência">
                          <span
                            className={
                              'tag ' +
                              (severity === 'critico'
                                ? 'zerado'
                                : severity === 'aviso'
                                  ? 'critico'
                                  : 'entrada')
                            }
                            data-severity={severity}
                            data-state={a.estado}
                          >
                            {severityLabels[severity]}
                          </span>
                        </td>
                        <td role="cell" data-label="Ações" className="alerts-actions-column">
                          <div className="alerts-actions">
                            {a.insumo_id && (
                              <button
                                type="button"
                                className="text-button"
                                onClick={() =>
                                  onInspect(
                                    a,
                                    requestAction
                                      ? 'request'
                                      : a.lote_id || a.tipo === 'reposicao' || hasRequest
                                        ? undefined
                                        : 'material',
                                  )
                                }
                              >
                                {a.lote_id
                                  ? lotWasExpired
                                    ? 'Ver lote vencido'
                                    : 'Ver validade do lote'
                                  : a.tipo === 'reposicao' || hasRequest
                                    ? 'Acompanhar reposição'
                                    : requestAction
                                      ? 'Registrar pedido de reposição'
                                      : 'Ver material'}
                              </button>
                            )}
                            {onAction &&
                              a.insumo_id &&
                              !a.demonstracao &&
                              items.some((item) => item.id === a.insumo_id && item.ativo) && (
                                <button
                                  type="button"
                                  className="text-button"
                                  onClick={() => onAction(a)}
                                >
                                  Registrar ação
                                </button>
                              )}
                            {a.estado === 'aberto' && (
                              <button
                                type="button"
                                className="secondary icon-button alerts-read"
                                aria-label={`Marcar como lido: ${a.titulo}`}
                                title="Marcar como lido"
                                disabled={busy}
                                onClick={() =>
                                  void run(async () => check(await alertsService.acknowledge(a.id)))
                                }
                              >
                                <Check size={18} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {visible.items.length === 0 && (
            <p className="empty-state">
              {subject || urgency
                ? 'Nenhum alerta com esses filtros.'
                : filter === 'ativos'
                  ? 'Nenhum alerta pendente.'
                  : 'Nenhum alerta resolvido.'}
            </p>
          )}
          {visible.pagination.total > 1 && <Pagination {...visible.pagination} />}
        </section>
      )}
      {mode === 'demo' && (
        <>
          <button type="button" className="text-button" onClick={onDemoNavigation}>
            Voltar às notificações
          </button>
        </>
      )}
      {mode === 'demo' && admin && (
        <>
          <section className="panel">
            <h2>
              <FlaskConical size={21} /> Demonstração de alertas
            </h2>
            <div className="notice">
              Ambiente de simulação: registros separados do estoque operacional. Nenhum e-mail é
              enviado ao simular.
            </div>
            <form className="feature-form" onSubmit={simulate}>
              <label>
                Insumo de demonstração
                <input
                  required
                  minLength={2}
                  maxLength={180}
                  list="demo-items"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Escolha um nome ou digite um material de demonstração"
                />
                <datalist id="demo-items">
                  {items.map((i) => (
                    <option key={i.id} value={i.nome} />
                  ))}
                </datalist>
              </label>
              <label>
                Cenário
                <SearchableSelect value={kind} onChange={(e) => setKind(e.target.value)}>
                  <option value="baixo">Estoque baixo (2 de mínimo 5)</option>
                  <option value="zerado">Estoque zerado</option>
                  <option value="validade">Validade em 7 dias</option>
                  <option value="vencido">Lote vencido</option>
                </SearchableSelect>
              </label>
              <button className="primary" disabled={busy}>
                Simular alerta agora
              </button>
            </form>
          </section>
          {alerts.some((a) => a.demonstracao && a.estado !== 'resolvido') && (
            <section className="panel">
              <h2>Simulações ativas</h2>
              {alerts
                .filter((a) => a.demonstracao && a.estado !== 'resolvido')
                .map((a) => (
                  <div className="feature-actions" key={a.id}>
                    <span>{a.titulo.replace(/^\[DEMONSTRAÇÃO\] /, '')}</span>

                    <button
                      type="button"
                      className="text-button"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          if (
                            await confirmAction({
                              title: 'Encerrar demonstração?',
                              description:
                                'O alerta será resolvido e o histórico ficará disponível.',
                              confirmLabel: 'Encerrar demonstração',
                            })
                          )
                            check(await alertsService.resolveDemo(a.id));
                        })
                      }
                    >
                      Encerrar demonstração
                    </button>
                  </div>
                ))}
            </section>
          )}
          {EMAIL_UI_ENABLED && (
            <section className="panel">
              <h2>
                <Mail size={21} /> Prévia e envio autorizado
              </h2>
              <label>
                Alerta de demonstração
                <SearchableSelect value={preview} onChange={(e) => setPreview(e.target.value)}>
                  <option value="">Selecione uma simulação</option>
                  {alerts
                    .filter((a) => a.demonstracao)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.titulo} · {new Date(a.detectado_em).toLocaleTimeString('pt-BR')}
                      </option>
                    ))}
                </SearchableSelect>
              </label>
              {mailPreview && (
                <div className="mail-preview">
                  <strong>Assunto: {mailPreview.subject}</strong>
                  <pre>{mailPreview.text}</pre>
                </div>
              )}
              <label>
                Destinatário autorizado
                <SearchableSelect value={recipient} onChange={(e) => setRecipient(e.target.value)}>
                  <option value="">Selecione um destinatário</option>
                  {activeRecipients.map((r) => (
                    <option key={r.email}>{r.email}</option>
                  ))}
                </SearchableSelect>
              </label>
              {!activeRecipients.length && (
                <p className="help-text">
                  Nenhum destinatário autorizado. Cadastre um em Configurações antes de enviar.
                </p>
              )}
              <button
                className="primary"
                disabled={busy || !selected || selected.estado === 'resolvido' || !recipient}
                onClick={() =>
                  void run(async () => {
                    if (!selected) return;
                    if (
                      !(await confirmAction({
                        title: 'Enviar e-mail de demonstração?',
                        description: `Você autoriza o envio desta simulação para ${recipient}? O assunto terá identificação de DEMONSTRAÇÃO.`,
                        confirmLabel: 'Autorizar e enviar teste',
                      }))
                    )
                      return;
                    check(await alertsService.queueDemo(selected.id, recipient));
                    const sent = await alertsService.dispatch();
                    if (sent.error)
                      notify(
                        'O teste foi enfileirado, mas o envio não foi confirmado. Configure a Edge Function e consulte o histórico.',
                        'info',
                      );
                    else
                      notify(
                        'Processamento solicitado. Confira abaixo o resultado registrado pelo provedor.',
                        'info',
                      );
                  })
                }
              >
                Enviar e-mail de teste
              </button>
            </section>
          )}
        </>
      )}
      {mode === 'settings' && admin && (
        <>
          <section
            className="panel stock-settings-panel"
            aria-label={
              settingsSection === 'alerts' ? 'Configurações de alertas' : 'Configurações avançadas'
            }
          >
            {config && (
              <form
                className="feature-form stock-alert-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    if (
                      settingsSection === 'alerts' &&
                      !(await confirmAction({
                        title: 'Salvar configurações de alertas?',
                        description: config.email_ativo
                          ? 'O envio automático será habilitado apenas para destinatários operacionais autorizados. A Edge Function e o provedor precisam estar configurados.'
                          : 'O envio automático ficará desabilitado. A central visual continuará funcionando.',
                        confirmLabel: 'Salvar configurações',
                      }))
                    )
                      return;
                    const saved = await alertsService.settings();
                    check(saved);
                    if (!saved.data) throw new Error('Configuração indisponível.');
                    const settings =
                      settingsSection === 'consumption'
                        ? { ...saved.data, consumo_dias: config.consumo_dias }
                        : { ...config, consumo_dias: saved.data.consumo_dias };
                    check(await alertsService.saveSettings(settings));
                    notify('Configuração salva.', 'success');
                  });
                }}
              >
                {settingsSection === 'alerts' && (
                  <>
                    <fieldset className="expiry-settings" aria-describedby="validity-windows-help">
                      <legend>Aviso de vencimento</legend>
                      <span id="validity-windows-help" className="help-text">
                        Escolha quando o aviso aparece pela primeira vez e quando ele é atualizado.
                      </span>
                      <div className="expiry-settings-fields">
                        {config.validade_dias.map((days, index) => (
                          <div className="expiry-settings-field" key={index}>
                            <label>
                              <span className="expiry-settings-label">
                                {index ===
                                config.validade_dias.indexOf(Math.max(...config.validade_dias))
                                  ? 'Primeiro aviso'
                                  : 'Atualizar aviso'}
                              </span>
                              <span>Quando faltarem</span>
                              <input
                                type="number"
                                min={1}
                                max={365}
                                required
                                autoFocus={days === 0}
                                aria-label={`Antecedência do aviso ${index + 1} em dias`}
                                value={days || ''}
                                onChange={(event) => {
                                  const value = Number(event.target.value);
                                  setConfig({
                                    ...config,
                                    validade_dias: config.validade_dias.map((day, position) =>
                                      position === index ? value : day,
                                    ),
                                  });
                                }}
                              />
                              <span>dias</span>
                            </label>
                            {config.validade_dias.length > 1 && (
                              <button
                                type="button"
                                className="text-button expiry-settings-remove"
                                aria-label={`Remover prazo ${index + 1}`}
                                onClick={() =>
                                  setConfig({
                                    ...config,
                                    validade_dias: config.validade_dias.filter(
                                      (_, position) => position !== index,
                                    ),
                                  })
                                }
                              >
                                Remover
                              </button>
                            )}
                          </div>
                        ))}
                        {config.validade_dias.length < 10 && (
                          <button
                            type="button"
                            className="text-button"
                            disabled={config.validade_dias.some(
                              (days) => !Number.isInteger(days) || days < 1 || days > 365,
                            )}
                            onClick={() =>
                              setConfig({ ...config, validade_dias: [...config.validade_dias, 0] })
                            }
                          >
                            <Plus size={16} aria-hidden="true" /> Adicionar outro prazo
                          </button>
                        )}
                      </div>
                      <ExpiryTutorial />
                    </fieldset>
                    {EMAIL_UI_ENABLED && (
                      <label>
                        Intervalo mínimo de e-mail por alerta (minutos)
                        <input
                          type="number"
                          min={15}
                          max={10080}
                          required
                          value={config.intervalo_email_minutos}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              intervalo_email_minutos: Number(e.target.value),
                            })
                          }
                        />
                      </label>
                    )}
                    <label className="stock-setting-row">
                      <span>Aviso de reposição pendente</span>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={config.reposicao_dias}
                        aria-describedby="replenishment-window-help"
                        onChange={(e) =>
                          setConfig({ ...config, reposicao_dias: Number(e.target.value) })
                        }
                      />
                      <span id="replenishment-window-help" className="help-text">
                        Dias após o pedido ou na data prevista, se ela chegar antes.
                      </span>
                    </label>
                  </>
                )}
                {settingsSection === 'consumption' && (
                  <label className="stock-setting-row">
                    <span>Período usado na estimativa de consumo (dias)</span>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      required
                      value={config.consumo_dias}
                      aria-describedby="consumption-window-help"
                      onChange={(e) =>
                        setConfig({ ...config, consumo_dias: Number(e.target.value) })
                      }
                    />
                    <span id="consumption-window-help" className="help-text">
                      Padrão: 30 dias. Define quantos dias de retiradas entram no cálculo da média
                      diária e da estimativa de duração do estoque. Altere apenas se precisar
                      considerar um período diferente.
                    </span>
                  </label>
                )}
                {settingsSection === 'alerts' && EMAIL_UI_ENABLED && (
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={config.email_ativo}
                      onChange={(e) => setConfig({ ...config, email_ativo: e.target.checked })}
                    />{' '}
                    Habilitar e-mails operacionais automáticos
                  </label>
                )}
                <button className="primary" disabled={busy}>
                  Salvar
                </button>
              </form>
            )}
            {settingsSection === 'alerts' && EMAIL_UI_ENABLED && (
              <>
                {' '}
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const result = await alertsService.dispatch('health');
                      if (result.error) {
                        setHealth('Edge Function indisponível ou não implantada.');
                        return;
                      }
                      setHealth(
                        result.data?.configured
                          ? 'Segredos de envio definidos. Envie um teste autorizado para validar o provedor. ' +
                              (result.data?.scheduled_secret_configured
                                ? 'Segredo de agendamento definido.'
                                : 'Falta o segredo do agendamento.')
                          : 'Configuração externa pendente: ' +
                              (result.data?.missing || []).join(', '),
                      );
                    })
                  }
                >
                  Verificar configuração de e-mail
                </button>
                <p className="help-text">{health}</p>
              </>
            )}
          </section>
          {EMAIL_UI_ENABLED && (
            <section className="panel">
              <h2>Autorizar destinatário</h2>
              <form
                className="feature-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    if (
                      !(await confirmAction({
                        title: 'Autorizar este destinatário?',
                        description: `Confirme que ${email} pode receber ${demoAllowed ? 'testes de demonstração ' : ''}${operationalAllowed ? 'e alertas operacionais automáticos' : ''}. Nenhum envio de teste será feito agora.`,
                        confirmLabel: 'Confirmar autorização',
                      }))
                    )
                      return;
                    check(
                      await alertsService.authorize({
                        email,
                        demonstracao: demoAllowed,
                        operacional: operationalAllowed,
                        ativo: true,
                      }),
                    );
                    setEmail('');
                    notify('Destinatário autorizado.', 'success');
                  });
                }}
              >
                <label>
                  E-mail
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={demoAllowed}
                    onChange={(e) => setDemoAllowed(e.target.checked)}
                  />{' '}
                  Permitir demonstrações
                </label>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={operationalAllowed}
                    onChange={(e) => setOperationalAllowed(e.target.checked)}
                  />{' '}
                  Permitir alertas operacionais
                </label>
                <button
                  className="primary"
                  disabled={busy || (!demoAllowed && !operationalAllowed)}
                >
                  Autorizar destinatário
                </button>
              </form>
              {recipients.map((r) => (
                <div className="recipient-row" key={r.email}>
                  <span>
                    {r.email} · {r.ativo ? 'ativo' : 'inativo'}
                  </span>
                  <button
                    className="secondary"
                    disabled={busy || !r.ativo}
                    onClick={() =>
                      void run(async () => {
                        if (
                          await confirmAction({
                            title: 'Revogar autorização?',
                            description: `E-mails pendentes para ${r.email} serão cancelados.`,
                            confirmLabel: 'Revogar',
                            variant: 'danger',
                          })
                        )
                          check(await alertsService.authorize({ ...r, ativo: false }));
                      })
                    }
                  >
                    Revogar
                  </button>
                </div>
              ))}
            </section>
          )}
        </>
      )}
      {EMAIL_UI_ENABLED && admin && (
        <section className="panel">
          <div className="panel-title">
            <h2>Histórico de e-mails e tentativas (últimos 100)</h2>
            <button className="secondary" disabled={busy} onClick={() => void run(async () => {})}>
              Atualizar histórico
            </button>
          </div>
          <p className="muted">
            “Enviado” significa aceito pelo provedor. A entrega na caixa postal não é confirmada sem
            webhook.
          </p>
          {mails.map((m) => (
            <article className="mail-history" key={m.id}>
              <strong>{m.destinatario}</strong>
              <p>
                {m.demonstracao ? 'DEMONSTRAÇÃO' : 'Operacional'} · {m.estado} · {m.tentativas}{' '}
                tentativa(s)
              </p>
              {m.ultimo_erro && <p className="field-error">{m.ultimo_erro}</p>}
              {attempts
                .filter((a) => a.fila_id === m.id)
                .map((a) => (
                  <small key={a.id}>
                    {new Date(a.criado_em).toLocaleString('pt-BR')} ·{' '}
                    {a.sucesso ? 'aceito' : 'falha'} · {a.detalhe}
                    <br />
                  </small>
                ))}
            </article>
          ))}
          {!mails.length && <p>Nenhum e-mail enfileirado.</p>}
        </section>
      )}
    </div>
  );
}
