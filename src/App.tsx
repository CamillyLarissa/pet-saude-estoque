import conectaSaudeLogo from './assets/logo.png';
import { SearchableSelect } from './components/SearchableSelect';
import { CatalogDatalists, CatalogSettings } from './features/admin/CatalogSettings';
import { AccountSecurity } from './features/admin/AccountSecurity';
import { OperationsPage } from './features/operations/OperationsPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { ReplenishmentsPage, UsersPage } from './features/admin/ManagementPages';
import { AlertsPage } from './features/alerts/AlertsPage';
import { useAlerts } from './features/alerts/useAlerts';
import { LoginScreen } from './components/LoginScreen';
import { useActionDialog } from './components/ActionDialogProvider';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Bell,
  Settings,
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  ChevronRight,
  HelpCircle,
  History,
  MoreHorizontal,
  RefreshCw,
  UserRound,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PackagePlus,
  Plus,
  Search,
  ShieldCheck,
  TriangleAlert,
  X,
  Home,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Item, ItemInput, Lot, Movement, Profile } from './domain/types';
import { inventory } from './lib/inventory';
import { isConfigured, supabase } from './lib/client';
import { Metric } from './components/Metric';
import { ItemList } from './components/ItemList';
import { Pagination } from './components/Pagination';
import { getStockStatus } from './domain/stock';

type Page =
  | 'Início'
  | 'Insumos'
  | 'Movimentações'
  | 'Lotes e validades'
  | 'Relatórios'
  | 'Usuários'
  | 'Notificações'
  | 'Demonstração de alertas'
  | 'Configurações'
  | 'Reposições';
const MENU: [Page, typeof LayoutDashboard][] = [
  ['Início', Home],
  ['Insumos', Package],
  ['Movimentações', ArrowDownLeft],
  ['Lotes e validades', Archive],
  ['Relatórios', ClipboardList],
  ['Reposições', PackagePlus],
  ['Configurações', Settings],
];
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));
function App() {
  // Acesso, navegação e dados carregados.
  const [session, setSession] = useState<boolean | null>(null);
  const [userId, setUserId] = useState('');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [page, setPage] = useState<Page>('Início');
  const [menu, setMenu] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<{
    series: { mes: string; entradas: number; saidas: number }[];
    consumo: {
      id: string;
      nome: string;
      unidade: string;
      media_diaria: number;
      cobertura_dias: number | null;
    }[];
    janela_dias: number;
  } | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('Todos');
  const [modal, setModal] = useState<'produto' | 'movimento' | null>(null);
  const [edit, setEdit] = useState<Item | null>(null);
  // Campos dos formulários de material e movimentação.
  const [nome, setNome] = useState('');
  const [categoria, setCategoria] = useState('Proteção individual');
  const [unidade, setUnidade] = useState('caixas');
  const [minimo, setMinimo] = useState(5);
  const [minimumUnknown, setMinimumUnknown] = useState(false);
  const [itemId, setItemId] = useState('');
  const [tipo, setTipo] = useState<'entrada' | 'saida'>('saida');
  const [quantidade, setQuantidade] = useState(1);
  const [setor, setSetor] = useState('Sala de curativo');
  const [observacao, setObservacao] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [listPage, setListPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [replenishmentSeed, setReplenishmentSeed] = useState<
    { item: string; alert: string } | undefined
  >();
  // Referências para navegação por teclado e restauração de foco.
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const { notify, confirmAction } = useActionDialog();
  const formSnapshot = useRef('');
  const actionLock = useRef(false);
  const { alerts, reload: reloadAlerts } = useAlerts(Boolean(profile?.ativo));
  const navigate = (next: Page) => {
    setPage(next);
    setMenu(false);
    requestAnimationFrame(() => {
      headingRef.current?.focus();
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  };
  const closeModal = async () => {
    if (saving || actionLock.current) return;
    actionLock.current = true;
    try {
      const current = JSON.stringify(
        modal === 'produto'
          ? [nome, categoria, unidade, minimumUnknown ? null : minimo]
          : [itemId, tipo, quantidade, setor, observacao],
      );
      if (current !== formSnapshot.current) {
        const confirmed = await confirmAction({
          title: 'Tem certeza que deseja descartar?',
          description:
            'As informações preenchidas neste formulário não serão salvas. Você pode cancelar para continuar editando.',
          confirmLabel: 'Sim, descartar alterações',
          variant: 'danger',
        });
        if (!confirmed) return;
      }
      setModal(null);
    } finally {
      actionLock.current = false;
    }
  };
  // Comportamento do menu e dos diálogos.
  useEffect(() => {
    const viewport = window.matchMedia('(min-width: 761px)');
    const closeMenu = () => {
      if (viewport.matches) setMenu(false);
    };
    viewport.addEventListener('change', closeMenu);
    return () => viewport.removeEventListener('change', closeMenu);
  }, []);
  useEffect(() => {
    if (!modal || !session || !profile?.ativo) return;
    const dialog = dialogRef.current;
    if (!dialog?.isConnected) return;
    previousFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      previousFocus.current?.focus();
    };
  }, [modal, session, profile?.ativo]);
  useEffect(() => {
    if (!menu || !session || !profile?.ativo) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const sidebar = sidebarRef.current;
    sidebar?.querySelector<HTMLButtonElement>('button')?.focus();
    const handle = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(false);
        menuButtonRef.current?.focus();
      }
      if (e.key === 'Tab' && sidebar) {
        const buttons = Array.from(sidebar.querySelectorAll<HTMLButtonElement>('button'));
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', handle);
    return () => {
      document.removeEventListener('keydown', handle);
      document.body.style.overflow = overflow;
    };
  }, [menu, session, profile?.ativo]);
  // Carregamento da sessão, do perfil e das informações de estoque.
  const refresh = useCallback(
    async (showSuccess = false) => {
      setLoading(true);
      try {
        const [a, b, c, d] = await Promise.all([
          inventory.listItems(),
          inventory.listMovements(),
          inventory.listLots(),
          inventory.summary(),
        ]);
        if (a.error) throw a.error;
        if (b.error) throw b.error;
        if (c.error) throw c.error;
        setSummary(d.error ? null : d.data);
        setItems(a.data || []);
        setMovements(b.data || []);
        setLots(c.data || []);
        await reloadAlerts();
        if (showSuccess) notify('As informações do estoque foram atualizadas.', 'success');
      } catch (e) {
        notify('Falha ao carregar: ' + errorMessage(e));
      } finally {
        setLoading(false);
      }
    },
    [notify, reloadAlerts],
  );
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(!!data.session);
      setUserId(data.session?.user.id || '');
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(!!s);
      setUserId(s?.user.id || '');
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setItems([]);
      return;
    }
    supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single()
      .then(({ data, error }) => {
        if (error) notify('Seu perfil ainda não está disponível.');
        setProfile(data ?? null);
      });
  }, [userId, notify]);
  useEffect(() => {
    if (profile?.ativo) void refresh();
  }, [profile?.ativo, refresh]);
  // Filtros, paginação e indicadores derivados dos dados.
  const canEdit = Boolean(
    profile?.ativo && (profile.papel === 'admin' || profile.papel === 'estoquista'),
  );
  const active = useMemo(() => items.filter((i) => i.ativo), [items]);
  const normalize = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const filtered = active.filter(
    (i) =>
      normalize(i.nome + ' ' + i.categoria).includes(normalize(search.trim())) &&
      (filter === 'Todos' || getStockStatus(i) === filter),
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / 10));
  const currentListPage = Math.min(listPage, totalPages);
  const historyPages = Math.max(1, Math.ceil(movements.length / 10));
  const currentHistoryPage = Math.min(historyPage, historyPages);
  const selectedItem = active.find((i) => i.id === itemId);
  const insufficient = tipo === 'saida' && Boolean(selectedItem && quantidade > selectedItem.saldo);
  const critical = active.filter((i) => getStockStatus(i) === 'Crítico').length;
  const empty = active.filter((i) => getStockStatus(i) === 'Zerado').length;
  const normal = active.filter((i) => getStockStatus(i) === 'Normal').length;
  const monthData = summary
    ? summary.series.map((m) => ({
        name: new Date(m.mes + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'short' }),
        entradas: m.entradas,
        saidas: m.saidas,
      }))
    : Array.from({ length: 6 }, (_, index) => {
        const d = new Date();
        d.setDate(1);
        d.setMonth(d.getMonth() - 5 + index);
        const records = movements.filter((m) => {
          const date = new Date(m.criado_em);
          return date.getFullYear() === d.getFullYear() && date.getMonth() === d.getMonth();
        });
        return {
          name: d.toLocaleDateString('pt-BR', { month: 'short' }),
          entradas: records.filter((m) => m.tipo === 'entrada').length,
          saidas: records.filter((m) => m.tipo === 'saida').length,
        };
      });
  // Abertura de formulários e operações iniciadas pelo usuário.
  const openItem = (i?: Item) => {
    setEdit(i || null);
    setNome(i?.nome || '');
    setCategoria(i?.categoria || 'Proteção individual');
    setUnidade(i?.unidade || 'caixas');
    setMinimo(i?.estoque_minimo ?? 5);
    setMinimumUnknown(Boolean(i && i.estoque_minimo === null));
    formSnapshot.current = JSON.stringify([
      i?.nome || '',
      i?.categoria || 'Proteção individual',
      i?.unidade || 'caixas',
      i ? i.estoque_minimo : 5,
    ]);
    setModal('produto');
  };
  const openMovement = (type: 'entrada' | 'saida' = 'saida') => {
    setItemId(active[0]?.id || '');
    setTipo(type);
    setQuantidade(1);
    setSetor('Sala de curativo');
    setObservacao('');
    setPendingId(null);
    formSnapshot.current = JSON.stringify([active[0]?.id || '', type, 1, 'Sala de curativo', '']);
    if (active[0]?.controla_lote) {
      navigate('Lotes e validades');
      return;
    }
    setModal('movimento');
  };
  const login = async (e: FormEvent) => {
    e.preventDefault();
    if (authBusy) return;
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error)
        notify(
          'Não foi possível entrar. Confira seu e-mail e sua senha. Se precisar, peça ajuda ao administrador.',
        );
    } catch {
      notify('Não foi possível conectar. Confira sua internet e tente novamente.');
    } finally {
      setAuthBusy(false);
    }
  };
  const saveItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || actionLock.current || nome.trim().length < 2 || !categoria.trim()) return;
    actionLock.current = true;
    try {
      if (
        edit &&
        !(await confirmAction({
          title: 'Tem certeza que deseja salvar as alterações?',
          description: `O cadastro de “${edit.nome}” será atualizado para “${nome.trim()}”, na categoria ${categoria.trim()}, com estoque mínimo ${minimumUnknown ? 'não definido' : `de ${minimo} ${unidade}`}. O saldo atual não será alterado.`,
          confirmLabel: 'Sim, salvar alterações',
        }))
      )
        return;
      setSaving(true);
      const payload: ItemInput = {
        nome: nome.trim(),
        categoria: categoria.trim(),
        unidade: unidade.trim(),
        estoque_minimo: minimumUnknown ? null : minimo,
      };
      const { error } = edit
        ? await inventory.editItem(edit.id, payload)
        : await inventory.createItem(payload);
      if (error) notify('Não foi possível salvar: ' + error.message);
      else {
        setModal(null);
        notify(
          edit
            ? 'Alterações do material salvas com sucesso.'
            : 'Material cadastrado com sucesso. Registre uma entrada para abastecer o estoque.',
          'success',
        );
        void refresh();
      }
    } catch (e) {
      notify('Não foi possível salvar: ' + errorMessage(e));
    } finally {
      setSaving(false);
      actionLock.current = false;
    }
  };
  const remove = async (item: Item) => {
    if (!canEdit || actionLock.current) return;
    actionLock.current = true;
    try {
      const confirmed = await confirmAction({
        title: 'Tem certeza que deseja desativar?',
        description: `O material “${item.nome}” será retirado da lista de insumos ativos e não poderá receber novas movimentações. Saldo atual: ${item.saldo} ${item.unidade}. O histórico será preservado.`,
        confirmLabel: 'Sim, desativar material',
        variant: 'danger',
      });
      if (!confirmed) return;
      setSaving(true);
      const { error } = await inventory.deactivate(item.id);
      if (error) notify('Não foi possível desativar: ' + error.message);
      else {
        notify(`O material “${item.nome}” foi desativado. O histórico foi preservado.`, 'success');
        void refresh();
      }
    } catch (e) {
      notify('Não foi possível desativar: ' + errorMessage(e));
    } finally {
      setSaving(false);
      actionLock.current = false;
    }
  };
  const register = async (e: FormEvent) => {
    e.preventDefault();
    if (
      actionLock.current ||
      !selectedItem ||
      insufficient ||
      !Number.isInteger(quantidade) ||
      quantidade < 1
    )
      return;
    actionLock.current = true;
    try {
      if (selectedItem.controla_lote) {
        setModal(null);
        navigate('Lotes e validades');
        notify('Use o formulário de operações por lote para este material.', 'info');
        return;
      }
      const outgoing = tipo === 'saida';
      const balance = outgoing ? selectedItem.saldo - quantidade : selectedItem.saldo + quantidade;
      const confirmed = await confirmAction({
        title: outgoing
          ? 'Tem certeza que deseja registrar esta saída?'
          : 'Confirmar recebimento de materiais?',
        description: `${outgoing ? 'Serão retiradas' : 'Serão adicionadas'} ${quantidade} ${selectedItem.unidade} de “${selectedItem.nome}”. Setor: ${setor.trim() || 'não informado'}. O saldo passará de ${selectedItem.saldo} para ${balance} ${selectedItem.unidade}. Esta movimentação ficará registrada no histórico.`,
        confirmLabel: outgoing ? 'Sim, registrar saída' : 'Sim, registrar entrada',
        variant: outgoing && balance === 0 ? 'danger' : 'warning',
      });
      if (!confirmed) return;
      setSaving(true);
      const id = pendingId || crypto.randomUUID();
      setPendingId(id);
      const { error } = await inventory.register({
        id,
        itemId,
        type: tipo,
        qty: quantidade,
        sector: setor,
        note: observacao,
      });
      if (error) notify('Movimentação não concluída: ' + error.message);
      else {
        setModal(null);
        setPendingId(null);
        notify(
          tipo === 'entrada' ? 'Entrada registrada com sucesso.' : 'Saída registrada com sucesso.',
          'success',
        );
        void refresh();
      }
    } catch (e) {
      notify('Não foi possível registrar: ' + errorMessage(e));
    } finally {
      setSaving(false);
      actionLock.current = false;
    }
  };
  const signOut = async () => {
    if (actionLock.current) return;
    actionLock.current = true;
    setMenu(false);
    try {
      if (
        !(await confirmAction({
          title: 'Tem certeza que deseja sair?',
          description:
            'Sua sessão será encerrada. Para acessar o estoque novamente, você precisará informar seu e-mail e senha.',
          confirmLabel: 'Sim, sair da conta',
        }))
      )
        return;
      const { error } = await supabase.auth.signOut();
      if (error) notify('Não foi possível sair da conta: ' + error.message);
      else notify('Você saiu da conta com segurança.', 'success');
    } catch (e) {
      notify('Não foi possível sair da conta: ' + errorMessage(e));
    } finally {
      actionLock.current = false;
    }
  };
  const descriptions: Record<Page, string> = {
    Início: 'Confira os materiais disponíveis e o que precisa de reposição.',
    Insumos: 'Busque um material para consultar a quantidade e a situação do estoque.',
    Movimentações: 'Acompanhe o recebimento e a retirada dos materiais da unidade.',
    'Lotes e validades': 'Confira a validade na embalagem antes de utilizar os materiais.',
    Relatórios: 'Consulte o resumo dos registros disponíveis no sistema.',
    Usuários: 'Sua conta, segurança e atividades recentes.',
    Notificações: 'Alertas, providências e histórico de resolução.',
    'Demonstração de alertas': 'Simule alarmes sem modificar o estoque operacional.',
    Configurações: 'Organize as listas da UBS e defina quando os alarmes devem aparecer.',
    Reposições: 'Acompanhe materiais para reposição e as providências da equipe.',
  };
  // Estados de configuração e acesso anteriores à interface principal.
  if (!isConfigured)
    return (
      <div className="auth">
        <div className="auth-box">
          <img src={import.meta.env.BASE_URL + 'pet-logo.png'} alt="PET-Saúde Digital" />
          <h1>Sistema ainda não configurado</h1>
          <p>Peça ao responsável pelo sistema para concluir a configuração do acesso.</p>
          <details>
            <summary>Informações para o responsável</summary>
            <p>Defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no ambiente de build.</p>
          </details>
        </div>
      </div>
    );
  if (session === null)
    return (
      <div className="center" role="status">
        <RefreshCw className="spin" aria-hidden="true" />
        <p>Carregando seu acesso. Aguarde um instante.</p>
      </div>
    );
  if (!session) {
    return (
      <LoginScreen
        email={email}
        password={password}
        busy={authBusy}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onSubmit={login}
      />
    );
  }
  if (!profile?.ativo)
    return (
      <div className="auth">
        <div className="auth-box">
          <ShieldCheck size={40} />
          <h2>Acesso aguardando aprovação</h2>
          <p>
            Sua conta foi autenticada, mas ainda não está habilitada para consultar o estoque.
            Solicite autorização ao administrador.
          </p>
          <AccountSecurity />
          <button className="primary" onClick={() => void signOut()}>
            Sair
          </button>
        </div>
      </div>
    );
  return (
    <div className="shell">
      <CatalogDatalists />
      <a className="skip-link" href="#main-content">
        Ir para o conteúdo
      </a>
      <aside
        id="main-menu"
        ref={sidebarRef}
        aria-label="Menu principal"
        {...(menu ? { role: 'dialog', 'aria-modal': true as const } : {})}
        className={'sidebar ' + (menu ? 'open' : '')}
      >
        <div className="brand">
          <img
            className="stock-brand-icon"
            src={conectaSaudeLogo}
            alt="Conecta Saúde"
            width="48"
            height="48"
          />
          <div className="brand-description">
            <strong>Conecta Saúde</strong>
            <span>Estoque da unidade</span>
          </div>
        </div>
        <button
          type="button"
          className="menu-close"
          aria-label="Fechar menu"
          title="Fechar menu"
          onClick={() => {
            setMenu(false);
            menuButtonRef.current?.focus();
          }}
        >
          <X size={24} aria-hidden="true" />
        </button>
        <p className="workspace-nav-title">Área de trabalho</p>
        {MENU.filter(
          ([name]) =>
            profile.papel === 'admin' ||
            !['Demonstração de alertas', 'Configurações'].includes(name),
        ).map(([name, Icon]) => (
          <button
            key={name}
            onClick={() => navigate(name)}
            aria-current={page === name ? 'page' : undefined}
            className={'nav ' + (page === name ? 'selected' : '')}
            title={name}
            aria-label={name}
          >
            <Icon size={22} aria-hidden="true" />
            <span className="nav-label">{name}</span>
          </button>
        ))}
        <div className="sidebar-foot">
          <p>
            Precisa de acesso ou ajuda?
            <br />
            Fale com o responsável da unidade.
          </p>
          <button
            type="button"
            className="sidebar-signout"
            title="Sair da conta"
            aria-label="Sair da conta"
            onClick={() => void signOut()}
          >
            <LogOut size={20} aria-hidden="true" />
            <span className="nav-label">Sair da conta</span>
          </button>
        </div>
      </aside>
      <main id="main-content" tabIndex={-1} inert={menu || undefined}>
        <header className="header">
          <button
            ref={menuButtonRef}
            className="menu-toggle"
            aria-label="Abrir menu principal"
            aria-expanded={menu}
            aria-controls="main-menu"
            onClick={(event) => {
              menuButtonRef.current = event.currentTarget;
              setMenu(!menu);
            }}
          >
            <Menu />
            <span>Menu</span>
          </button>
          <form
            className="header-search"
            role="search"
            aria-label="Buscar materiais no estoque"
            onSubmit={(e) => {
              e.preventDefault();
              setFilter('Todos');
              setListPage(1);
              navigate('Insumos');
            }}
          >
            <input
              type="search"
              aria-label="Nome ou categoria do material"
              placeholder="Buscar materiais no estoque…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setFilter('Todos');
                setListPage(1);
              }}
            />
            <button type="submit" aria-label="Buscar materiais" title="Buscar materiais">
              <Search size={22} aria-hidden="true" />
            </button>
          </form>
          <button
            type="button"
            className="header-refresh icon-button"
            disabled={loading}
            onClick={() => void refresh(true)}
            aria-label={loading ? 'Atualizando dados' : 'Atualizar dados'}
            title="Atualizar dados"
          >
            <RefreshCw size={20} className={loading ? 'spin' : ''} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="notification-bell"
            aria-label={`Notificações: ${alerts.filter((a) => a.estado !== 'resolvido').length} alertas ativos`}
            onClick={() => navigate('Notificações')}
          >
            <Bell size={22} aria-hidden="true" />
            {alerts.some((a) => a.estado !== 'resolvido') && (
              <span>{alerts.filter((a) => a.estado !== 'resolvido').length}</span>
            )}
          </button>
          <button
            type="button"
            className="header-user"
            onClick={() => navigate('Usuários')}
            aria-label={'Usuário conectado: ' + (profile.nome || 'Usuário')}
            title="Minha conta"
          >
            <span className="user-avatar" aria-hidden="true">
              <UserRound size={20} />
            </span>
            <span className="user-details">
              <strong>{profile.nome || 'Usuário'}</strong>
              <small>
                {profile.papel === 'admin'
                  ? 'Administrador'
                  : profile.papel === 'estoquista'
                    ? 'Responsável pelo estoque'
                    : 'Profissional de saúde'}
              </small>
            </span>
          </button>
        </header>
        <div className="content" aria-busy={loading}>
          <div className="heading">
            <div>
              <h1 ref={headingRef} tabIndex={-1}>
                {page === 'Início'
                  ? 'Estoque da unidade'
                  : page === 'Insumos'
                    ? 'Materiais e insumos'
                    : page}
              </h1>
              <p>{descriptions[page]}</p>
            </div>
            <div className="heading-actions">
              {page !== 'Usuários' && page !== 'Início' && (
                <button
                  className="primary"
                  disabled={loading || active.length === 0}
                  onClick={() => openMovement()}
                >
                  <Plus size={19} aria-hidden="true" /> Registrar movimentação
                </button>
              )}
            </div>
          </div>
          {loading && (
            <div className="notice" role="status">
              Carregando as informações do estoque. Aguarde um instante.
            </div>
          )}
          {page === 'Configurações' && profile.papel === 'admin' && <CatalogSettings />}
          {['Notificações', 'Demonstração de alertas', 'Configurações'].includes(page) && (
            <AlertsPage
              alerts={alerts}
              items={active}
              admin={profile.papel === 'admin'}
              mode={
                page === 'Demonstração de alertas'
                  ? 'demo'
                  : page === 'Configurações'
                    ? 'settings'
                    : 'central'
              }
              onChange={reloadAlerts}
              onRequest={(item, alert) => {
                setReplenishmentSeed({ item, alert });
                navigate('Reposições');
              }}
            />
          )}
          {page === 'Início' && (
            <>
              <div className="workspace-dashboard">
                <section className="quick-actions" aria-labelledby="quick-title">
                  <h2 id="quick-title">Movimentar materiais</h2>
                  <p className="muted">Registre o que chegou ou o que foi utilizado.</p>
                  <div className="quick-action-buttons">
                    <button
                      className="action-button"
                      disabled={loading || active.length === 0}
                      onClick={() => openMovement('entrada')}
                    >
                      <span className="action-icon entry">
                        <ArrowDownLeft aria-hidden="true" />
                      </span>
                      <span>
                        <strong>Receber materiais</strong>
                        <small>Recebi materiais</small>
                      </span>
                      <ChevronRight size={20} aria-hidden="true" />
                    </button>
                    <button
                      className="action-button"
                      disabled={loading || active.length === 0}
                      onClick={() => openMovement('saida')}
                    >
                      <span className="action-icon exit">
                        <ArrowUpRight aria-hidden="true" />
                      </span>
                      <span>
                        <strong>Retirar materiais</strong>
                        <small>Retirei materiais</small>
                      </span>
                      <ChevronRight size={20} aria-hidden="true" />
                    </button>
                    <button className="action-button" onClick={() => navigate('Insumos')}>
                      <span className="action-icon">
                        <Search aria-hidden="true" />
                      </span>
                      <span>
                        <strong>Consultar material</strong>
                        <small>Buscar no estoque</small>
                      </span>
                      <ChevronRight size={20} aria-hidden="true" />
                    </button>
                  </div>
                  {!loading && active.length === 0 && (
                    <p className="help-text">
                      Antes de registrar uma movimentação,{' '}
                      {canEdit ? (
                        <button className="inline-link" onClick={() => openItem()}>
                          cadastre o primeiro material
                        </button>
                      ) : (
                        'peça ao responsável que cadastre um material'
                      )}
                      .
                    </p>
                  )}
                </section>
                <section className="stats" aria-label="Resumo do estoque">
                  <Metric
                    loading={loading}
                    icon={<Boxes />}
                    title="Total de materiais"
                    value={active.length}
                    note="Itens ativos"
                  />
                  <Metric
                    loading={loading}
                    icon={<CheckCircle2 />}
                    title="Estoque normal"
                    value={normal}
                    note="Acima do mínimo"
                    tone="green"
                  />
                  <Metric
                    loading={loading}
                    icon={<TriangleAlert />}
                    title="Estoque baixo"
                    value={critical}
                    note="Abaixo do mínimo"
                    tone="orange"
                  />
                  <Metric
                    loading={loading}
                    icon={<Package />}
                    title="Sem estoque"
                    value={empty}
                    note="Saldo zerado"
                    tone="red"
                  />
                </section>
                <section className="panel workspace-priorities">
                  <div className="panel-title">
                    <div>
                      <h2>Materiais para reposição</h2>
                      <p className="muted">Priorize a reposição e mantenha o cuidado em dia.</p>
                    </div>
                    <button className="text-button" onClick={() => navigate('Insumos')}>
                      Ver materiais <ArrowUpRight size={16} />
                    </button>
                  </div>
                  <ItemList
                    rows={active
                      .filter((i) => ['Zerado', 'Crítico'].includes(getStockStatus(i)))
                      .slice(0, 6)}
                    onEdit={openItem}
                    onRemove={remove}
                    canEdit={Boolean(canEdit)}
                  />
                </section>
                <section className="columns workspace-insights">
                  <details className="panel workspace-history">
                    <summary>
                      Histórico de entradas e saídas <span>Últimos 6 meses</span>
                    </summary>
                    <div className="panel-title">
                      <h2>Entradas e saídas por mês</h2>
                      <span className="chart-period">Últimos 6 meses</span>
                    </div>
                    <div className="chart-legend">
                      <span>Entradas</span>
                      <span>Saídas</span>
                    </div>
                    <p className="help-text">
                      {summary
                        ? 'Número de movimentações no banco, sem o limite do histórico recente.'
                        : 'Histórico recente: até 300 registros.'}
                    </p>
                    {movements.length === 0 ? (
                      <div className="empty">
                        <Package size={30} aria-hidden="true" />
                        <h3>Ainda não há movimentações</h3>
                        <p>As entradas e saídas registradas aparecerão neste gráfico.</p>
                      </div>
                    ) : (
                      <div
                        className="chart"
                        role="img"
                        aria-label={monthData
                          .map((m) => `${m.name}: ${m.entradas} entradas e ${m.saidas} saídas`)
                          .join('; ')}
                      >
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={monthData} barGap={5}>
                            <CartesianGrid vertical={false} stroke="#E2E8F0" />
                            <XAxis
                              dataKey="name"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: '#64748B', fontSize: 14 }}
                            />
                            <YAxis
                              allowDecimals={false}
                              axisLine={false}
                              tickLine={false}
                              width={28}
                              tick={{ fill: '#64748B', fontSize: 14 }}
                            />
                            <Tooltip cursor={{ fill: '#EFF6FF' }} />
                            <Bar
                              name="Entradas"
                              dataKey="entradas"
                              fill="#1565C0"
                              radius={[6, 6, 0, 0]}
                              maxBarSize={24}
                            />
                            <Bar
                              name="Saídas"
                              dataKey="saidas"
                              fill="#009E87"
                              radius={[6, 6, 0, 0]}
                              maxBarSize={24}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </details>
                  <div className="panel alerts-summary-panel">
                    <div className="panel-title">
                      <div>
                        <h2>Alertas de estoque</h2>
                        <p className="muted">Prioridades de atenção e validades</p>
                      </div>
                    </div>
                    <div className="alerts-list">
                      <button
                        className="alert-line danger"
                        onClick={() => {
                          setSearch('');
                          setFilter('Zerado');
                          setListPage(1);
                          navigate('Insumos');
                        }}
                      >
                        <Package size={20} aria-hidden="true" />
                        <div className="alert-line-body">
                          <div className="alert-line-heading">
                            <b>{empty} sem estoque</b>
                            <span className="alert-badge danger">Ação imediata</span>
                          </div>
                          <span className="alert-line-desc">
                            Ver materiais zerados para solicitar reposição
                          </span>
                        </div>
                        <span className="alert-line-arrow" aria-hidden="true">
                          →
                        </span>
                      </button>
                      <button
                        className="alert-line warning"
                        onClick={() => {
                          setSearch('');
                          setFilter('Crítico');
                          setListPage(1);
                          navigate('Insumos');
                        }}
                      >
                        <TriangleAlert size={20} aria-hidden="true" />
                        <div className="alert-line-body">
                          <div className="alert-line-heading">
                            <b>{critical} com estoque baixo</b>
                            <span className="alert-badge warning">Atenção</span>
                          </div>
                          <span className="alert-line-desc">
                            Consultar quantidades abaixo do estoque mínimo
                          </span>
                        </div>
                        <span className="alert-line-arrow" aria-hidden="true">
                          →
                        </span>
                      </button>
                      <button
                        className="alert-line expiry"
                        onClick={() => navigate('Lotes e validades')}
                      >
                        <Archive size={20} aria-hidden="true" />
                        <div className="alert-line-body">
                          <div className="alert-line-heading">
                            <b>
                              {
                                lots.filter(
                                  (l) =>
                                    l.validade &&
                                    l.validade < new Date().toLocaleDateString('sv-SE') &&
                                    l.saldo > 0,
                                ).length
                              }{' '}
                              lotes vencidos
                            </b>
                            <span className="alert-badge expiry">Validade</span>
                          </div>
                          <span className="alert-line-desc">
                            Conferir validades. Não utilizar itens vencidos.
                          </span>
                        </div>
                        <span className="alert-line-arrow" aria-hidden="true">
                          →
                        </span>
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            </>
          )}
          {page === 'Insumos' && (
            <section className="panel">
              <div className="panel-title">
                <div>
                  <h2>Lista de materiais</h2>
                  <p className="muted">O estoque mínimo indica quando é necessário repor.</p>
                </div>
                {canEdit && (
                  <button className="primary" onClick={() => openItem()}>
                    <Plus size={20} aria-hidden="true" /> Cadastrar material
                  </button>
                )}
              </div>
              <div className="toolbar">
                <label className="filter-label">
                  Situação do estoque
                  <SearchableSelect
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      setListPage(1);
                    }}
                  >
                    <option value="Todos">Todas as situações</option>
                    <option value="Normal">Estoque normal</option>
                    <option value="Crítico">Estoque baixo</option>
                    <option value="Zerado">Sem estoque</option>
                    <option value="Sem mínimo">Mínimo não definido</option>
                  </SearchableSelect>
                </label>
              </div>
              <div className="list-summary" role="status">
                <span>
                  {filtered.length}{' '}
                  {filtered.length === 1 ? 'material encontrado' : 'materiais encontrados'}
                </span>
                {(search || filter !== 'Todos') && (
                  <button
                    className="text-button"
                    onClick={() => {
                      setSearch('');
                      setFilter('Todos');
                      setListPage(1);
                    }}
                  >
                    <X size={18} /> Limpar busca e filtro
                  </button>
                )}
              </div>
              <ItemList
                rows={filtered.slice((currentListPage - 1) * 10, currentListPage * 10)}
                onEdit={openItem}
                onRemove={remove}
                canEdit={canEdit}
                emptyText={
                  active.length
                    ? 'Nenhum material encontrado. Tente outro nome ou limpe os filtros.'
                    : canEdit
                      ? 'Nenhum material cadastrado. Use “Cadastrar material” para começar.'
                      : 'Nenhum material cadastrado. Peça ao responsável para cadastrar os materiais.'
                }
              />
              {totalPages > 1 && (
                <Pagination current={currentListPage} total={totalPages} onChange={setListPage} />
              )}
            </section>
          )}
          {page === 'Movimentações' && (
            <section className="panel">
              <h2>Histórico de movimentações</h2>
              <p className="muted">
                Registros mais recentes primeiro · Até 300 registros disponíveis
              </p>
              <div className="table-wrap">
                <table role="table">
                  <thead role="rowgroup">
                    <tr role="row">
                      <th scope="col">Data</th>
                      <th scope="col">Material</th>
                      <th scope="col">Tipo</th>
                      <th scope="col">Quantidade</th>
                      <th scope="col">Setor</th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {movements
                      .slice((currentHistoryPage - 1) * 10, currentHistoryPage * 10)
                      .map((m) => (
                        <tr role="row" key={m.id}>
                          <td role="cell" data-label="Data">
                            {new Date(m.criado_em).toLocaleString('pt-BR')}
                          </td>
                          <td role="cell" data-label="Material">
                            {items.find((i) => i.id === m.insumo_id)?.nome || 'Insumo'}
                          </td>
                          <td role="cell" data-label="Tipo">
                            <span className={'tag ' + m.tipo}>
                              {m.tipo === 'entrada' ? 'Entrada' : 'Saída'}
                            </span>
                          </td>
                          <td role="cell" data-label="Quantidade">
                            {m.quantidade} {items.find((i) => i.id === m.insumo_id)?.unidade}
                          </td>
                          <td role="cell" data-label="Setor">
                            {m.setor || 'Não informado'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              {historyPages > 1 && (
                <Pagination
                  current={currentHistoryPage}
                  total={historyPages}
                  onChange={setHistoryPage}
                />
              )}{' '}
              {movements.length === 0 && (
                <div className="empty">
                  <Package size={30} aria-hidden="true" />
                  <h3>Nenhuma movimentação registrada</h3>
                  <p>Registre uma entrada ou saída para acompanhar o histórico aqui.</p>
                </div>
              )}
            </section>
          )}
          {page === 'Lotes e validades' && (
            <OperationsPage
              items={items}
              lots={lots}
              canEdit={canEdit}
              onChange={refresh}
              initialType={tipo}
            />
          )}
          {page === 'Relatórios' && <ReportsPage items={items} />}
          {page === 'Reposições' && (
            <ReplenishmentsPage
              items={items}
              canEdit={canEdit}
              onChange={refresh}
              seed={replenishmentSeed}
              onSeedConsumed={() => setReplenishmentSeed(undefined)}
            />
          )}
          {page === 'Usuários' && <UsersPage profile={profile} />}
        </div>
        <footer className="content-footer">
          <div className="footer-brand">
            <div className="footer-logo-lockup" role="img" aria-label="PET-Saúde Digital">
              <img src={import.meta.env.BASE_URL + 'pet-logo.png'} alt="" />
            </div>
            <span>Universidade Federal do Piauí</span>
          </div>
        </footer>
      </main>
      {/* Navegação inferior móvel fixa (4 itens) */}
      <nav className="bottom-nav" aria-label="Navegação móvel" inert={menu || undefined}>
        <button
          type="button"
          aria-current={page === 'Início' ? 'page' : undefined}
          className={page === 'Início' ? 'active' : ''}
          onClick={() => navigate('Início')}
        >
          <Home size={22} aria-hidden="true" />
          <span>Início</span>
        </button>
        <button
          type="button"
          aria-current={page === 'Insumos' ? 'page' : undefined}
          className={page === 'Insumos' ? 'active' : ''}
          onClick={() => navigate('Insumos')}
        >
          <Package size={22} aria-hidden="true" />
          <span>Insumos</span>
        </button>
        <button
          type="button"
          aria-current={page === 'Movimentações' ? 'page' : undefined}
          className={page === 'Movimentações' ? 'active' : ''}
          onClick={() => navigate('Movimentações')}
        >
          <History size={22} aria-hidden="true" />
          <span>Histórico</span>
        </button>
        <button
          type="button"
          className={
            menu ||
            [
              'Lotes e validades',
              'Relatórios',
              'Reposições',
              'Configurações',
              'Usuários',
              'Notificações',
              'Demonstração de alertas',
            ].includes(page)
              ? 'active'
              : ''
          }
          aria-expanded={menu}
          aria-controls="main-menu"
          onClick={(event) => {
            menuButtonRef.current = event.currentTarget;
            setMenu(!menu);
          }}
        >
          <MoreHorizontal size={22} aria-hidden="true" />
          <span>Mais</span>
        </button>
      </nav>

      {menu && (
        <button
          type="button"
          className="overlay"
          tabIndex={-1}
          aria-label="Fechar menu"
          onClick={() => {
            setMenu(false);
            menuButtonRef.current?.focus();
          }}
        />
      )}

      {modal && (
        <dialog
          ref={dialogRef}
          className="modal"
          aria-labelledby="modal-title"
          aria-describedby="modal-description"
          onCancel={(e) => {
            e.preventDefault();
            closeModal();
          }}
        >
          <div className="modal-title">
            <h2 id="modal-title">
              {modal === 'produto'
                ? edit
                  ? 'Editar material'
                  : 'Cadastrar material'
                : 'Registrar movimentação'}
            </h2>
            <button
              aria-label="Fechar formulário"
              className="ghost icon-button"
              disabled={saving}
              onClick={closeModal}
            >
              <X size={24} />
            </button>
          </div>
          <p className="muted" id="modal-description">
            {modal === 'produto'
              ? 'Informe os dados do material. Todos os campos são obrigatórios.'
              : 'Escolha o tipo de movimentação e confira os dados antes de confirmar.'}
          </p>
          {modal === 'produto' ? (
            <form onSubmit={saveItem}>
              <fieldset disabled={saving}>
                <label>
                  Nome do material
                  <input
                    autoFocus
                    required
                    minLength={2}
                    maxLength={180}
                    placeholder="Ex.: Luvas de procedimento"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                  />
                </label>
                <label>
                  Categoria
                  <input
                    required
                    placeholder="Ex.: Proteção individual"
                    list="catalog-categoria"
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value)}
                  />
                </label>
                <div className="form-grid">
                  <label>
                    Unidade de medida
                    <input
                      required
                      list="catalog-unidade"
                      value={unidade}
                      onChange={(e) => setUnidade(e.target.value)}
                    />
                  </label>
                  <label>
                    Quantidade mínima
                    <input
                      type="number"
                      inputMode="numeric"
                      required={!minimumUnknown}
                      disabled={minimumUnknown}
                      min="0"
                      step="1"
                      aria-describedby="minimum-help"
                      value={minimo}
                      onChange={(e) => setMinimo(Number(e.target.value))}
                    />
                  </label>
                </div>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={minimumUnknown}
                    onChange={(e) => setMinimumUnknown(e.target.checked)}
                  />{' '}
                  Estoque mínimo ainda não definido
                </label>
                <p className="help-text" id="minimum-help">
                  O sistema avisa quando a quantidade disponível chega ao mínimo ou fica abaixo
                  dele.
                </p>
                {!edit && (
                  <div className="help-note">
                    <HelpCircle size={22} aria-hidden="true" />
                    <p>
                      O material começa sem estoque. Depois de cadastrar, registre uma entrada para
                      informar a quantidade recebida.
                    </p>
                  </div>
                )}
              </fieldset>
              <div className="form-actions">
                <button type="button" className="secondary" disabled={saving} onClick={closeModal}>
                  Cancelar
                </button>
                <button
                  className="primary"
                  disabled={saving || nome.trim().length < 2 || !categoria.trim()}
                >
                  {saving ? 'Salvando…' : 'Salvar material'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={register}>
              <fieldset disabled={saving}>
                <fieldset className="movement-types">
                  <legend>1. O que aconteceu?</legend>
                  <label className={tipo === 'entrada' ? 'chosen' : ''}>
                    <input
                      autoFocus={tipo === 'entrada'}
                      type="radio"
                      name="movement-type"
                      value="entrada"
                      checked={tipo === 'entrada'}
                      onChange={() => {
                        setTipo('entrada');
                        setPendingId(null);
                      }}
                    />
                    <span>
                      <strong>
                        <ArrowDownLeft size={20} aria-hidden="true" /> Entrada
                      </strong>
                      <small>Recebi materiais</small>
                    </span>
                  </label>
                  <label className={tipo === 'saida' ? 'chosen' : ''}>
                    <input
                      autoFocus={tipo === 'saida'}
                      type="radio"
                      name="movement-type"
                      value="saida"
                      checked={tipo === 'saida'}
                      onChange={() => {
                        setTipo('saida');
                        setPendingId(null);
                      }}
                    />
                    <span>
                      <strong>
                        <ArrowUpRight size={20} aria-hidden="true" /> Saída
                      </strong>
                      <small>Retirei materiais</small>
                    </span>
                  </label>
                </fieldset>
                <label>
                  2. Qual material?
                  <SearchableSelect
                    required
                    value={itemId}
                    onChange={(e) => {
                      setItemId(e.target.value);
                      setPendingId(null);
                    }}
                  >
                    {active.length === 0 && <option value="">Nenhum material cadastrado</option>}
                    {active.map((i) => (
                      <option value={i.id} key={i.id}>
                        {i.nome} — {i.unidade}
                      </option>
                    ))}
                  </SearchableSelect>
                </label>
                {selectedItem && (
                  <div className="stock-preview">
                    <Package size={21} aria-hidden="true" />
                    <span>
                      Disponível agora:{' '}
                      <strong>
                        {selectedItem.saldo} {selectedItem.unidade}
                      </strong>
                    </span>
                  </div>
                )}
                <label>
                  3. Qual a quantidade?
                  {selectedItem && (
                    <span className="help-text">Informe em {selectedItem.unidade}.</span>
                  )}
                  <input
                    type="number"
                    inputMode="numeric"
                    required
                    min="1"
                    step="1"
                    max={tipo === 'saida' ? selectedItem?.saldo : undefined}
                    aria-invalid={insufficient || undefined}
                    aria-describedby={insufficient ? 'quantity-error' : undefined}
                    value={quantidade}
                    onChange={(e) => {
                      setQuantidade(Number(e.target.value));
                      setPendingId(null);
                    }}
                  />
                </label>
                {insufficient && (
                  <p id="quantity-error" className="field-error" role="alert">
                    <TriangleAlert size={20} aria-hidden="true" />{' '}
                    {selectedItem?.saldo === 0
                      ? 'Este material está sem estoque. Registre uma entrada antes de retirar.'
                      : `Quantidade maior que o estoque disponível. Informe até ${selectedItem?.saldo} ${selectedItem?.unidade}.`}
                  </p>
                )}
                <label>
                  Setor
                  <input
                    maxLength={120}
                    list="catalog-setor"
                    aria-describedby="movement-sector-help"
                    value={setor}
                    onChange={(e) => {
                      setSetor(e.target.value);
                      setPendingId(null);
                    }}
                  />
                  <span id="movement-sector-help" className="help-text">
                    Local da UBS que recebe ou utiliza o material, como Sala de curativo. Nas
                    saídas, identifica o destino do material e permite acompanhar o consumo por
                    setor.
                  </span>
                </label>
                <label>
                  Observação (opcional)
                  <textarea
                    placeholder="Se necessário, acrescente uma informação sobre esta movimentação."
                    maxLength={1000}
                    rows={3}
                    value={observacao}
                    onChange={(e) => {
                      setObservacao(e.target.value);
                      setPendingId(null);
                    }}
                  />
                </label>
                {selectedItem && !insufficient && (
                  <div className="movement-summary" role="status">
                    <strong>Confira antes de confirmar</strong>
                    <p>
                      {tipo === 'entrada' ? 'Entrada' : 'Saída'} de{' '}
                      <b>
                        {quantidade} {selectedItem.unidade}
                      </b>{' '}
                      de <b>{selectedItem.nome}</b>.
                    </p>
                    <p>
                      Estoque após o registro:{' '}
                      <b>
                        {tipo === 'entrada'
                          ? selectedItem.saldo + quantidade
                          : selectedItem.saldo - quantidade}{' '}
                        {selectedItem.unidade}
                      </b>
                      .
                    </p>
                  </div>
                )}
                {!active.length && (
                  <p className="field-error">
                    Cadastre um material antes de registrar uma movimentação.
                  </p>
                )}
              </fieldset>
              <div className="form-actions">
                <button type="button" className="secondary" disabled={saving} onClick={closeModal}>
                  Cancelar
                </button>
                <button
                  className="primary"
                  disabled={
                    saving ||
                    !itemId ||
                    insufficient ||
                    !Number.isInteger(quantidade) ||
                    quantidade < 1
                  }
                >
                  {saving
                    ? 'Registrando…'
                    : tipo === 'entrada'
                      ? 'Confirmar entrada'
                      : 'Confirmar saída'}
                </button>
              </div>
            </form>
          )}
        </dialog>
      )}
    </div>
  );
}

export default App;
