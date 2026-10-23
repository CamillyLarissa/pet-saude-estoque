import { AccountSecurity } from './AccountSecurity';
import { useCallback, useEffect, useState } from 'react';
import type { Item, Profile } from '../../domain/types';
import { supabase } from '../../lib/client';
import { useActionDialog } from '../../components/ActionDialogProvider';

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
}: {
  items: Item[];
  canEdit: boolean;
  onChange: () => Promise<void>;
  seed?:{item:string;alert:string};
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
  useEffect(()=>{if(seed)setItem(seed.item)},[seed]);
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
        <h2>Materiais que precisam de reposição</h2>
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
              <button className="secondary" onClick={() => setItem(i.id)}>
                Solicitar reposição
              </button>
            </div>
          ))}
        <form
          className="feature-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const r = await supabase.rpc('criar_reposicao', {
                p_insumo: item,
                p_quantidade: qty,
                p_providencia: action,
                p_prazo: deadline,
                p_responsavel: responsible || null,
                p_alerta: seed?.item===item?seed.alert:null,
              });
              if (r.error) throw r.error;
              setAction('');
              notify('Solicitação de reposição registrada.', 'success');
            });
          }}
        >
          <label>
            Material
            <select value={item} required onChange={(e) => setItem(e.target.value)}>
              <option value="">Selecione</option>
              {items
                .filter((i) => i.ativo)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nome}
                  </option>
                ))}
            </select>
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
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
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
            <select value={responsible} onChange={(e) => setResponsible(e.target.value)}>
              <option value="">Não atribuído</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
          <button className="primary" disabled={busy}>
            Registrar solicitação
          </button>
        </form>
      </section>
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
                  <select name="state" defaultValue={r.status}>
                    <option value="aberta">Aberta</option>
                    <option value="em_andamento">Em andamento</option>
                    <option value="resolvida">Resolvida</option>

                  </select>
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
// Keep invitations hidden until email delivery is enabled.
const USER_INVITES_ENABLED = false;

export function UsersPage({ profile }: { profile: Profile }) {
  const { notify, confirmAction } = useActionDialog();
  const [users, setUsers] = useState<Profile[]>([]),
    [busy, setBusy] = useState(false),
    [email, setEmail] = useState(''),
    [audit, setAudit] = useState<
      { id: number; entidade: string; acao: string; criado_em: string; usuario_id: string }[]
    >([]);
  const load = useCallback(async () => {
    const r = await supabase.from('profiles').select('*').order('nome');
    if (r.error) notify(r.error.message);
    else setUsers(r.data || []);
    if (profile.papel === 'admin') {
      const a = await supabase
        .from('auditoria')
        .select('id,entidade,acao,criado_em,usuario_id')
        .order('id', { ascending: false })
        .limit(50);
      setAudit(a.data || []);
    }
  }, [profile.papel, notify]);
  useEffect(() => {
    void load();
  }, [load]);
  if (profile.papel !== 'admin')
    return (
      <section className="panel">
        <h2>Seu acesso</h2>
        <AccountSecurity />
        <p>
          {profile.nome} · {profile.papel}
        </p>
        <p>Solicite mudanças de acesso ao administrador.</p>
      </section>
    );
  return (
    <div className="feature-stack">
      <section className="panel">
        <AccountSecurity />
        {USER_INVITES_ENABLED && (<>
        <h2>Convidar profissional</h2>
        <p className="muted">
          O convite usa Supabase Auth. O perfil inicia inativo. O envio depende de SMTP e URL de
          retorno configurados.
        </p>
        <form
          className="feature-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            if (
              !(await confirmAction({
                title: 'Autorizar convite de acesso?',
                description: `Um convite será enviado para ${email}. Confirme que a pessoa foi autorizada a integrar a equipe.`,
                confirmLabel: 'Enviar convite',
              }))
            )
              return;
            setBusy(true);
            try {
              const r = await supabase.functions.invoke('admin-users', { body: { email } });
              if (r.error) throw r.error;
              notify(
                'Convite solicitado ao Supabase Auth. Confira o envio no provedor.',
                'success',
              );
              setEmail('');
              await load();
            } catch (e) {
              notify(e instanceof Error ? e.message : 'Não foi possível enviar.');
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            E-mail autorizado
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="primary" disabled={busy}>
            Convidar profissional
          </button>
        </form>
        </>)}
      </section>
      <section className="panel">
        <h2>Perfis e permissões</h2>
        {users.map((u) => (
          <form
            key={u.id}
            className="profile-row"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const form = new FormData(e.currentTarget);
              const role = String(form.get('role'));
              const active = form.get('active') === 'on';
              if (
                !(await confirmAction({
                  title: 'Alterar permissões de acesso?',
                  description: `${u.nome}: perfil ${role}, ${active ? 'ativo' : 'inativo'}. Alterações serão auditadas.`,
                  confirmLabel: 'Salvar permissões',
                  variant: 'danger',
                }))
              )
                return;
              setBusy(true);
              try {
                const r = await supabase.rpc('administrar_perfil', {
                  p_id: u.id,
                  p_nome: String(form.get('name')),
                  p_papel: role,
                  p_ativo: active,
                });
                if (r.error) throw r.error;
                notify('Perfil atualizado.', 'success');
                await load();
              } catch (e) {
                notify(e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Nome
              <input name="name" required defaultValue={u.nome} />
            </label>
            <label>
              Perfil
              <select name="role" defaultValue={u.papel}>
                <option value="profissional">Profissional</option>
                <option value="estoquista">Responsável pelo estoque</option>
                <option value="admin">Administrador</option>
              </select>
            </label>
            <label className="check-label">
              <input name="active" type="checkbox" defaultChecked={u.ativo} /> Ativo
            </label>
            <small>ID: {u.id}</small>
            <button className="secondary" disabled={busy}>
              Salvar permissões
            </button>
          </form>
        ))}
      </section>
      <section className="panel">
        <h2>Últimos 50 eventos de auditoria</h2>
        {audit.map((a) => (
          <p key={a.id}>
            {new Date(a.criado_em).toLocaleString('pt-BR')} · {a.entidade} · {a.acao} ·{' '}
            {a.usuario_id || 'sistema'}
          </p>
        ))}
      </section>
    </div>
  );
}
