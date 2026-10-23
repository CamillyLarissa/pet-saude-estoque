import { SearchableSelect } from '../../components/SearchableSelect';
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Bell, FlaskConical, Mail, RefreshCw } from 'lucide-react';
import { useActionDialog } from '../../components/ActionDialogProvider';
import { renderAlertEmail } from '../../../supabase/functions/_shared/email';
import { alertsService } from './service';
import type { Alert, Mail as MailRecord, Recipient, Settings } from './service';
import type { Item } from '../../domain/types';

// Keep email controls available for a future release.
const EMAIL_UI_ENABLED = false;

type Props = {
  alerts: Alert[];
  items: Item[];
  admin: boolean;
  mode: 'central' | 'demo' | 'settings';
  onChange: () => Promise<void>;
  onRequest: (item: string, alert: string) => void;
};
export function AlertsPage({ alerts, items, admin, mode, onChange, onRequest }: Props) {
  const { notify, confirmAction } = useActionDialog();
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
    setEvents(ev.data || []);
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
    setConfig(c.data);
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
      notify(e instanceof Error ? e.message : String(e));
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
  return (
    <div className="feature-stack">
      {mode === 'central' && (
        <section className="panel">
          <div className="panel-title">
            <div>
              <h2>
                <Bell size={21} /> Central de notificações
              </h2>
              <p className="muted">
                Reconhecer registra a leitura. Alertas operacionais são resolvidos automaticamente
                quando a causa deixa de existir.
              </p>
            </div>
            <button
              className="secondary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  check(await alertsService.evaluate());
                })
              }
            >
              <RefreshCw size={18} /> Verificar agora
            </button>
          </div>
          <label className="filter-label">
            Exibir
            <SearchableSelect value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="ativos">Ativos</option>
              <option value="todos">Histórico recente (até 200)</option>
              <option value="demo">Demonstrações</option>
            </SearchableSelect>
          </label>
          <div className="notification-list">
            {alerts
              .filter(
                (a) =>
                  filter === 'todos' ||
                  (filter === 'demo' && a.demonstracao) ||
                  (filter === 'ativos' && a.estado !== 'resolvido'),
              )
              .map((a) => (
                <article key={a.id} className={'notification-card ' + a.severidade}>
                  <div className="panel-title">
                    <h3>{a.titulo}</h3>
                    <span className="tag neutral">
                      {a.severidade} · {a.estado}
                    </span>
                  </div>
                  <p>{a.descricao}</p>
                  <small>
                    {new Date(a.detectado_em).toLocaleString('pt-BR')}
                    {a.demonstracao ? ' · DEMONSTRAÇÃO ISOLADA' : ''}
                  </small>
                  <details>
                    <summary>Histórico do alerta</summary>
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
                  <div className="feature-actions">
                    {!a.demonstracao && a.insumo_id && a.estado !== 'resolvido' && (
                      <button className="secondary" onClick={() => onRequest(a.insumo_id!, a.id)}>
                        Registrar providência
                      </button>
                    )}
                    {a.estado === 'aberto' && (
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => check(await alertsService.acknowledge(a.id)))
                        }
                      >
                        Reconhecer
                      </button>
                    )}
                    {a.demonstracao && admin && a.estado !== 'resolvido' && (
                      <button
                        className="secondary"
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
                    )}
                  </div>
                </article>
              ))}
          </div>
          {!alerts.length && (
            <p className="empty">
              Nenhum alerta registrado. Use “Verificar agora” para avaliar o estoque.
            </p>
          )}
        </section>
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
          <section className="panel">
            <h2>Configuração dos alarmes</h2>
            <p className="muted">
              Defina quando o sistema deve avisar sobre vencimentos e reposições. Os avisos aparecem
              no sino de notificações da topbar; o envio por e-mail continua desabilitado.
            </p>
            {config && (
              <form
                className="feature-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    if (
                      !(await confirmAction({
                        title: 'Salvar configurações de alertas?',
                        description: config.email_ativo
                          ? 'O envio automático será habilitado apenas para destinatários operacionais autorizados. A Edge Function e o provedor precisam estar configurados.'
                          : 'O envio automático ficará desabilitado. A central visual continuará funcionando.',
                        confirmLabel: 'Salvar configurações',
                      }))
                    )
                      return;
                    check(await alertsService.saveSettings(config));
                    notify('Configuração salva.', 'success');
                  });
                }}
              >
                <label>
                  Janelas de validade (dias, separadas por vírgula)
                  <input
                    required
                    aria-describedby="validity-windows-help"
                    defaultValue={config.validade_dias.join(',')}
                    onChange={(e) =>
                      setConfig({ ...config, validade_dias: e.target.value.split(',').map(Number) })
                    }
                  />
                  <span id="validity-windows-help" className="help-text">
                    Antecedência para avisar sobre lotes com saldo. Exemplo: 30,15,7 cria faixas de
                    até 30, 15 e 7 dias antes do vencimento. O aviso muda conforme a data se
                    aproxima; lotes vencidos recebem um alerta crítico.
                  </span>
                </label>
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
                        setConfig({ ...config, intervalo_email_minutos: Number(e.target.value) })
                      }
                    />
                  </label>
                )}
                <label>
                  Pendência de reposição após (dias)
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
                    Tempo, contado desde a criação, para sinalizar uma solicitação ainda aberta ou
                    em andamento. Exemplo: 7 gera um aviso após 7 dias. Se o prazo informado na
                    solicitação chegar antes, o aviso aparece nesse prazo.
                  </span>
                </label>
                <label>
                  Janela do consumo médio (dias)
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={config.consumo_dias}
                    aria-describedby="consumption-window-help"
                    onChange={(e) => setConfig({ ...config, consumo_dias: Number(e.target.value) })}
                  />
                  <span id="consumption-window-help" className="help-text">
                    Período usado para calcular o consumo médio diário a partir das saídas. Exemplo:
                    30 considera os últimos 30 dias e divide a quantidade consumida por 30, ajudando
                    a estimar por quantos dias o saldo pode durar.
                  </span>
                </label>
                {EMAIL_UI_ENABLED && (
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
                  Salvar parâmetros
                </button>
                <p className="help-text">
                  Estoque baixo e estoque zerado usam o estoque mínimo definido em cada material.
                  Salvar estes parâmetros atualiza os alarmes, sem alterar os saldos.
                </p>
              </form>
            )}
            {EMAIL_UI_ENABLED && (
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
