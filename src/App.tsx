import { ActionsPage } from './features/actions/ActionsPage';
import type { ActionSeed } from './features/actions/ActionsPage';
import { InitialCountForm } from './features/operations/InitialCountForm';
import { movementsInPeriod } from './domain/monitoring';
import type { MonitoringPeriod } from './domain/monitoring';
import { userMessage } from './lib/userMessage';
import { withReadTimeout } from './lib/withReadTimeout';
import { lotExpiring, lotStatus, todayInFortaleza } from './domain/dates';
import { usePageSize } from './lib/usePageSize';
import { MaterialDetailsDialog } from './components/MaterialDetailsDialog';
import type { MaterialSection } from './components/MaterialDetailsDialog';
import { StockWorkspace } from './components/StockWorkspace';
import { UsageGuide } from './components/UsageGuide';
import { UsageTour } from './components/UsageTour';
import { movementLabels } from './domain/movementLabels';
import conectaSaudeLogo from './assets/logo.png';
import { SearchableSelect } from './components/SearchableSelect';
import type { CatalogOption } from './features/admin/CatalogSettings';
import { CatalogDatalists, CatalogSettings } from './features/admin/CatalogSettings';
import { AccountSecurity } from './features/admin/AccountSecurity';
import { OperationsPage } from './features/operations/OperationsPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { ReplenishmentsPage, UsersPage } from './features/admin/ManagementPages';
import { AlertsPage } from './features/alerts/AlertsPage';
import { alertsService } from './features/alerts/service';
import { useAlerts } from './features/alerts/useAlerts';
import { LoginScreen } from './components/LoginScreen';
import { useActionDialog } from './components/ActionDialogProvider';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Archive,
  Bell,
  BookOpen,
  ChartNoAxesColumn,
  Settings,
  ArrowDownLeft,
  History,
  MoreHorizontal,
  RefreshCw,
  RotateCcw,
  UserRound,
  ChevronRight,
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
import type { Item, ItemInput, Lot, Movement, Profile } from './domain/types';
import { inventory } from './lib/inventory';
import { isConfigured, supabase } from './lib/client';
import { ItemList } from './components/ItemList';
import { Pagination } from './components/Pagination';
import { getUsableStockStatus } from './domain/stock';

type Page =
  | 'Início'
  | 'Materiais'
  | 'Movimentações'
  | 'Relatórios'
  | 'Minha conta'
  | 'Notificações'
  | 'Demonstração de alertas'
  | 'Configurações'
  | 'Reposições'
  | 'Guia de uso'
  | 'Ações';
const MENU: [Page, typeof LayoutDashboard][] = [
  ['Início', Home],
  ['Materiais', Package],
  ['Movimentações', ArrowDownLeft],
  ['Reposições', PackagePlus],
  ['Relatórios', ClipboardList],
  ['Configurações', Settings],
  ['Guia de uso', BookOpen],
];
function App() {
  // Acesso, navegação e dados carregados.
  const [session, setSession] = useState<boolean | null>(null);
  const [userId, setUserId] = useState('');
  const [loadedProfile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState('');
  const [sessionError, setSessionError] = useState(false);
  const [accessRetry, setAccessRetry] = useState(0);
  const refreshGeneration = useRef(0);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [page, setPage] = useState<Page>('Início');
  const [tourOpen, setTourOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [settingsSection, setSettingsSection] = useState<
    'catalog' | 'alerts' | 'consumption' | 'inactive'
  >('catalog');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('Todos');
  const [materialDetails, setMaterialDetails] = useState<{
    id: string;
    section: MaterialSection;
    lotId?: string;
    alertId?: string;
    initialCount?: boolean;
    openAdjustment?: boolean;
  } | null>(null);
  const inspectMaterial = (item: Item, section: MaterialSection = 'resumo') =>
    setMaterialDetails({ id: item.id, section });
  const [modal, setModal] = useState<'produto' | 'movimento' | null>(null);
  const [edit, setEdit] = useState<Item | null>(null);
  // Campos dos formulários de material e movimentação.
  const [nome, setNome] = useState('');
  const [newCode, setNewCode] = useState('');
  const [catalogOptions, setCatalogOptions] = useState<CatalogOption[]>([]);
  const [customCategory, setCustomCategory] = useState(false);
  const [customUnit, setCustomUnit] = useState(false);
  const [categoria, setCategoria] = useState('Proteção individual');
  const [unidade, setUnidade] = useState('caixas');
  const [minimo, setMinimo] = useState(5);
  const [minimumUnknown, setMinimumUnknown] = useState(false);
  const [itemId, setItemId] = useState('');
  const [receipt, setReceipt] = useState<{ id: string; itemId: string; remaining: number }>();
  const [tipo, setTipo] = useState<'entrada' | 'saida'>('saida');
  const [lotNumber, setLotNumber] = useState('');
  const [lotExpiry, setLotExpiry] = useState('');
  const [outgoingLot, setOutgoingLot] = useState('');
  const [quantidade, setQuantidade] = useState(1);
  const [setor, setSetor] = useState('');
  const [movementDate, setMovementDate] = useState('');
  const [movementDocument, setMovementDocument] = useState('');
  const [authorNames, setAuthorNames] = useState<Record<string, string>>({});
  const [expiryWindow, setExpiryWindow] = useState(30);
  const [observacao, setObservacao] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [listPage, setListPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyItemId, setHistoryItemId] = useState('');
  const [historyFilters, setHistoryFilters] = useState({
    start: '',
    end: '',
    type: '',
    sector: '',
  });
  const [actionSeed, setActionSeed] = useState<ActionSeed>();
  const [monitoringPeriod, setMonitoringPeriod] = useState<MonitoringPeriod>(() => {
    const today = todayInFortaleza();
    return { start: today.slice(0, 8) + '01', end: today };
  });
  const [replenishmentVersion, setReplenishmentVersion] = useState(0);
  const [replenishmentSeed, setReplenishmentSeed] = useState<
    { item: string; alert: string | null } | undefined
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
  const profile = loadedProfile?.id === userId ? loadedProfile : null;
  const { alerts, error: alertsError, reload: reloadAlerts } = useAlerts(Boolean(profile?.ativo));
  const [materialsWithReceipts, setMaterialsWithReceipts] = useState<ReadonlySet<string>>();
  const [lotQuery, setLotQuery] = useState('');
  const [materialsView, setMaterialsView] = useState<'catalog' | 'lots'>('catalog');
  const [initialLotFilter, setInitialLotFilter] = useState<'all' | 'expiring' | 'expired'>('all');
  const navigate = (next: Page, focusHeading = true) => {
    setMaterialsView('catalog');
    setHistoryItemId('');
    setHistoryPage(1);
    setPage(next);
    setMenu(false);
    requestAnimationFrame(() => {
      if (focusHeading) headingRef.current?.focus();
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  };
  const renderNavItem = (name: Page, Icon: typeof LayoutDashboard) => (
    <button
      key={name}
      type="button"
      onClick={() => navigate(name)}
      aria-current={page === name ? 'page' : undefined}
      className={'nav ' + (page === name ? 'selected' : '')}
      title={name}
    >
      <Icon size={22} aria-hidden="true" />
      <span className="nav-label">{name}</span>
    </button>
  );
  const closeModal = async () => {
    if (saving || actionLock.current) return;
    actionLock.current = true;
    try {
      const current = JSON.stringify(
        modal === 'produto'
          ? [nome, categoria, unidade, minimumUnknown ? null : minimo, newCode]
          : [
              itemId,
              tipo,
              quantidade,
              setor,
              observacao,
              lotNumber,
              lotExpiry,
              outgoingLot,
              movementDate,
              movementDocument,
            ],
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
      return true;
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
  const refresh = useCallback(async () => {
    const generation = ++refreshGeneration.current;
    setLoading(true);
    try {
      const [a, b, c, authors, settings, receipts] = await withReadTimeout(
        Promise.all([
          inventory.listItems(),
          inventory.listMovements(),
          inventory.listLots(),
          supabase.rpc('listar_responsaveis'),
          alertsService.settings(),
          supabase.rpc('materiais_com_entrada'),
        ]),
      );
      if (generation !== refreshGeneration.current) return;
      if (a.error) throw a.error;
      if (b.error) throw b.error;
      if (c.error) throw c.error;
      setItems(a.data || []);
      setMovements(b.data || []);
      setLots(c.data || []);
      setMaterialsWithReceipts(Array.isArray(receipts.data) ? new Set(receipts.data) : undefined);
      if (authors.data)
        setAuthorNames(
          Object.fromEntries(
            authors.data
              .filter(
                (author: { nome: string }) => author.nome.trim() && !author.nome.includes('@'),
              )
              .map((author: { id: string; nome: string }) => [author.id, author.nome]),
          ),
        );
      if (settings.data?.validade_dias?.length)
        setExpiryWindow(Math.max(...settings.data.validade_dias));
      void reloadAlerts();
      setLoadFailed(false);
    } catch (e) {
      if (generation !== refreshGeneration.current) return;
      setLoadFailed(true);
      notify('Falha ao carregar: ' + userMessage(e));
    } finally {
      if (generation === refreshGeneration.current) setLoading(false);
    }
  }, [notify, reloadAlerts]);
  useEffect(() => {
    let active = true;
    let authEventReceived = false;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      if (!active) return;
      authEventReceived = true;
      setSessionError(false);
      setSession(!!s);
      setUserId(s?.user.id || '');
    });
    void (async () => {
      try {
        const { data, error } = await withReadTimeout(supabase.auth.getSession());
        if (!active || authEventReceived) return;
        if (error) throw error;
        setSessionError(false);
        setSession(Boolean(data.session));
        setUserId(data.session?.user.id || '');
      } catch {
        if (active && !authEventReceived) setSessionError(true);
      }
    })();
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [accessRetry]);
  useEffect(() => {
    setProfileError('');
    if (!userId) {
      setProfile(null);
      setItems([]);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const { data, error } = await withReadTimeout(
          supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
        );
        if (!active) return;
        if (error) throw error;
        if (data) setProfile(data);
        else setProfileError('Seu acesso ainda não está disponível.');
      } catch {
        if (active) setProfileError('Não foi possível carregar os dados da sua conta.');
      }
    })();
    return () => {
      active = false;
    };
  }, [userId, accessRetry]);
  useEffect(() => {
    if (!profile?.ativo) return;
    void refresh();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      refreshGeneration.current++;
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [profile?.id, profile?.ativo, refresh]);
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
  const today = todayInFortaleza();
  const usableBalance = new Map<string, number>();
  for (const lot of lots) {
    if (lotStatus(lot, today) === 'Disponível') {
      usableBalance.set(lot.insumo_id, (usableBalance.get(lot.insumo_id) ?? 0) + lot.saldo);
    }
  }
  const periodMovements = movementsInPeriod(movements, monitoringPeriod);
  const searchingLots = page === 'Materiais' && materialsView === 'lots';
  const filtered = active.filter(
    (i) =>
      normalize(i.nome + ' ' + i.categoria).includes(normalize(search.trim())) &&
      (filter === 'Todos' ||
        (filter === 'Sem mínimo'
          ? i.estoque_minimo === null
          : filter === 'Indisponíveis'
            ? ['Zerado', 'Aguardando primeira entrada', 'Sem saldo para retirada'].includes(
                getUsableStockStatus(
                  i,
                  usableBalance.get(i.id) ?? 0,
                  materialsWithReceipts?.has(i.id),
                ),
              )
            : filter === 'Prioridades'
              ? [
                  'Crítico',
                  'Zerado',
                  'Aguardando primeira entrada',
                  'Sem saldo para retirada',
                ].includes(
                  getUsableStockStatus(
                    i,
                    usableBalance.get(i.id) ?? 0,
                    materialsWithReceipts?.has(i.id),
                  ),
                )
              : getUsableStockStatus(
                  i,
                  usableBalance.get(i.id) ?? 0,
                  materialsWithReceipts?.has(i.id),
                ) === filter)),
  );
  const tablePageSize = usePageSize();
  const totalPages = Math.max(1, Math.ceil(filtered.length / tablePageSize));
  const currentListPage = Math.min(listPage, totalPages);
  const historyItem = items.find((item) => item.id === historyItemId);
  const historySectors = [...new Set(movements.map(({ setor }) => setor).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, 'pt-BR'),
  );
  const historyRows = movements.filter((movement) => {
    const date = movement.data_movimento || todayInFortaleza(new Date(movement.criado_em));
    return (
      (!historyItemId || movement.insumo_id === historyItemId) &&
      (!historyFilters.start || date >= historyFilters.start) &&
      (!historyFilters.end || date <= historyFilters.end) &&
      (!historyFilters.type || movement.tipo === historyFilters.type) &&
      (!historyFilters.sector || movement.setor === historyFilters.sector)
    );
  });
  const updateHistoryFilter = (key: keyof typeof historyFilters, value: string) => {
    setHistoryFilters((current) => ({ ...current, [key]: value }));
    setHistoryPage(1);
  };
  const historyPages = Math.max(1, Math.ceil(historyRows.length / tablePageSize));
  const currentHistoryPage = Math.min(historyPage, historyPages);
  const selectedItem = active.find((i) => i.id === itemId);
  const withdrawalLots = selectedItem?.controla_lote
    ? lots
        .filter((lot) => lot.insumo_id === selectedItem.id)
        .sort((a, b) => (a.validade ?? '9999').localeCompare(b.validade ?? '9999'))
    : [];
  const eligibleLots = withdrawalLots.filter((lot) => lotStatus(lot, today) === 'Disponível');
  const preferredLot = eligibleLots.find((lot) => lot.id === outgoingLot) ?? eligibleLots[0];
  const totalAvailable = eligibleLots.reduce((total, lot) => total + lot.saldo, 0);
  const canUseMultipleLots =
    quantidade > (preferredLot?.saldo ?? 0) && quantidade <= totalAvailable;
  const usingMultipleLots = outgoingLot === 'auto' && canUseMultipleLots;
  const withdrawalLotId = usingMultipleLots ? '' : (preferredLot?.id ?? '');
  const available = selectedItem?.controla_lote
    ? usingMultipleLots
      ? totalAvailable
      : (preferredLot?.saldo ?? 0)
    : (selectedItem?.saldo ?? 0);
  const needsLot = Boolean(selectedItem?.controla_lote && tipo === 'entrada');
  const missingLot = needsLot && (!lotNumber.trim() || !lotExpiry);
  const needsLotSetup = Boolean(selectedItem && !selectedItem.controla_lote);
  const missingSector = tipo === 'saida' && !setor.trim();
  const insufficient = tipo === 'saida' && Boolean(selectedItem && quantidade > available);
  const withdrawalBalance = available - quantidade;
  const withdrawalBalanceLabel = withdrawalLotId
    ? 'Restará neste lote'
    : 'Restará disponível para retirada';
  // Abertura de formulários e operações iniciadas pelo usuário.
  const openItem = (i?: Item) => {
    setEdit(i || null);
    setCustomCategory(false);
    setCustomUnit(false);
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
      '',
    ]);
    setNewCode('');
    setModal('produto');
  };
  const openMovement = (type: 'entrada' | 'saida', materialId = '', request?: typeof receipt) => {
    setReceipt(request);
    setMaterialDetails(null);
    setItemId(materialId);
    setTipo(type);
    setQuantidade(request?.remaining ?? 1);
    setSetor('');
    const date = todayInFortaleza();
    setMovementDate(date);
    setMovementDocument('');
    setObservacao('');
    setPendingId(null);
    setLotNumber('');
    setLotExpiry('');
    setOutgoingLot('');
    formSnapshot.current = JSON.stringify([
      materialId,
      type,
      request?.remaining ?? 1,
      '',
      '',
      '',
      '',
      '',
      date,
      '',
    ]);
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
      const { data, error } = edit
        ? await inventory.editItem(edit.id, payload)
        : await inventory.createItem(payload, true, newCode);
      if (error) notify('Não foi possível salvar: ' + userMessage(error));
      else {
        setModal(null);
        notify(
          edit ? 'Alterações do material salvas com sucesso.' : 'Material cadastrado com sucesso.',
          'success',
        );
        await refresh();
        if (
          !edit &&
          data &&
          (await confirmAction({
            title: 'Registrar contagem inicial?',
            description:
              'Informe a quantidade que já existe na unidade. Você também pode fazer isso depois nos detalhes do insumo.',
            confirmLabel: 'Registrar contagem inicial',
          }))
        )
          setMaterialDetails({ id: data.id, section: 'resumo', initialCount: true });
      }
    } catch (e) {
      notify('Não foi possível salvar: ' + userMessage(e));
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
      if (error) notify('Não foi possível desativar: ' + userMessage(error));
      else {
        setMaterialDetails(null);
        notify(`O material “${item.nome}” foi desativado. O histórico foi preservado.`, 'success');
        void refresh();
      }
    } catch (e) {
      notify('Não foi possível desativar: ' + userMessage(e));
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
      needsLotSetup ||
      missingLot ||
      missingSector ||
      insufficient ||
      !Number.isInteger(quantidade) ||
      quantidade < 1 ||
      (receipt && quantidade > receipt.remaining)
    )
      return;
    actionLock.current = true;
    try {
      const outgoing = tipo === 'saida';
      const balance = outgoing ? withdrawalBalance : selectedItem.saldo + quantidade;
      const balanceLabel = outgoing ? withdrawalBalanceLabel : 'Saldo registrado após a entrada';
      const confirmed = await confirmAction({
        title: outgoing
          ? 'Tem certeza que deseja registrar esta saída?'
          : 'Confirmar recebimento de materiais?',
        description: `${outgoing ? 'Serão retiradas' : 'Serão adicionadas'} ${quantidade} ${selectedItem.unidade} de “${selectedItem.nome}”. Setor: ${setor.trim() || 'não informado'}. ${balanceLabel}: ${balance} ${selectedItem.unidade}.${needsLot ? ` Lote ${lotNumber.trim()}, validade ${lotExpiry.split('-').reverse().join('/')}.` : ''}`,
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
        date: movementDate,
        document: movementDocument.trim(),
        replenishmentId: receipt?.id,
        lot: selectedItem.controla_lote
          ? {
              number: needsLot ? lotNumber.trim() : null,
              expiry: needsLot ? lotExpiry : null,
              id: outgoing ? withdrawalLotId || null : null,
            }
          : undefined,
      });
      if (error) notify('Movimentação não concluída: ' + userMessage(error));
      else {
        setModal(null);
        setPendingId(null);
        if (receipt) setReplenishmentVersion((version) => version + 1);
        notify(
          tipo === 'entrada' ? 'Entrada registrada com sucesso.' : 'Saída registrada com sucesso.',
          'success',
        );
        void refresh();
      }
    } catch (e) {
      notify('Não foi possível registrar: ' + userMessage(e));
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
      if (error) notify('Não foi possível sair da conta: ' + userMessage(error));
      else notify('Você saiu da conta com segurança.', 'success');
    } catch (e) {
      notify('Não foi possível sair da conta: ' + userMessage(e));
    } finally {
      actionLock.current = false;
    }
  };
  const descriptions: Record<Page, string> = {
    Início: '',
    Materiais: 'Busque um material para consultar a quantidade e a situação do estoque.',
    Movimentações: 'Acompanhe o recebimento e a retirada dos materiais da unidade.',
    Relatórios: 'Consulte o resumo dos registros disponíveis no sistema.',
    'Minha conta': 'Sua conta, segurança e atividades recentes.',
    Notificações: '',
    'Demonstração de alertas': 'Simule alarmes sem modificar o estoque operacional.',
    Configurações: '',
    Reposições: '',
    'Guia de uso': 'Consulte as orientações de cada tarefa.',
    Ações: 'Acompanhe providências, responsáveis e prazos do estoque.',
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
  if (sessionError || (session && !profile && profileError))
    return (
      <div className="auth">
        <div className="auth-box">
          <h1>Não foi possível carregar seu acesso</h1>
          <p role="alert">
            {sessionError ? 'Verifique a conexão e tente novamente.' : profileError}
          </p>
          <button
            className="primary"
            onClick={() => {
              setSessionError(false);
              setProfileError('');
              setAccessRetry((retry) => retry + 1);
            }}
          >
            Tentar novamente
          </button>
          {session && (
            <button className="secondary" onClick={() => void signOut()}>
              Sair
            </button>
          )}
        </div>
      </div>
    );
  if (session === null || (session && !profile))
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
  const profileName = profile.nome.trim();
  const displayName = profileName && !profileName.includes('@') ? profileName : 'Minha conta';
  return (
    <div inert={tourOpen} className={'shell' + (page === 'Início' ? ' home-page' : '')}>
      <CatalogDatalists onLoad={setCatalogOptions} />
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
          <img className="stock-brand-icon" src={conectaSaudeLogo} alt="" width="48" height="48" />
          <div className="brand-description">
            <strong>Estoque</strong>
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

        <nav className="sidebar-navigation" aria-label="Navegação principal">
          {MENU.filter(([name]) => name !== 'Configurações' || canEdit).map(([name, Icon]) =>
            renderNavItem(name, Icon),
          )}
        </nav>
        <div className="sidebar-foot">
          <button
            type="button"
            className="sidebar-account"
            aria-current={page === 'Minha conta' ? 'page' : undefined}
            onClick={() => navigate('Minha conta')}
            aria-label={`Abrir minha conta: ${displayName}`}
            title="Minha conta"
          >
            <span className="user-avatar" aria-hidden="true">
              <UserRound size={20} />
            </span>
            <span className="user-details">
              <strong>{displayName}</strong>
              <small>
                {profile.papel === 'admin'
                  ? 'Administrador'
                  : profile.papel === 'estoquista'
                    ? 'Responsável pelo estoque'
                    : 'Profissional de saúde'}
              </small>
            </span>
            <ChevronRight className="account-chevron" size={17} aria-hidden="true" />
          </button>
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
            aria-label={searchingLots ? 'Buscar material ou lote' : 'Buscar materiais no estoque'}
            onSubmit={(e) => {
              e.preventDefault();
              if (searchingLots) return;
              setListPage(1);
              setMaterialsView('catalog');
              if (page !== 'Materiais') {
                setFilter('Todos');
                navigate('Materiais');
              }
            }}
          >
            <input
              type="search"
              aria-label={
                searchingLots
                  ? 'Nome do material ou número do lote'
                  : 'Nome ou categoria do material'
              }
              placeholder={
                searchingLots
                  ? 'Buscar por material ou nº do lote…'
                  : 'Buscar materiais no estoque…'
              }
              value={searchingLots ? lotQuery : search}
              onChange={(e) => {
                if (searchingLots) setLotQuery(e.target.value);
                else setSearch(e.target.value);
                setListPage(1);
              }}
            />
            <button
              type="submit"
              aria-label={
                searchingLots ? 'Buscar por material ou número do lote' : 'Buscar materiais'
              }
            >
              <Search size={22} aria-hidden="true" />
            </button>
          </form>
          <button
            type="button"
            className="notification-bell"
            aria-label={`Notificações: ${alerts.filter((a) => !a.demonstracao && a.estado !== 'resolvido').length} alertas pendentes`}
            onClick={() => navigate('Notificações')}
          >
            <Bell size={22} aria-hidden="true" />
            {alerts.some((a) => !a.demonstracao && a.estado !== 'resolvido') && (
              <span>
                {alerts.filter((a) => !a.demonstracao && a.estado !== 'resolvido').length}
              </span>
            )}
          </button>
          <details
            className="header-register movement-menu"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                event.currentTarget.open = false;
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || !event.currentTarget.open) return;
              event.currentTarget.querySelector('summary')?.focus();
              event.currentTarget.open = false;
            }}
          >
            <summary className="primary" aria-label="Registrar movimentação">
              <Plus size={19} aria-hidden="true" />
              <span className="movement-label-full">Registrar movimentação</span>
              <span className="movement-label-compact" aria-hidden="true">
                Movimentar
              </span>
            </summary>
            <div className="movement-menu-options">
              {(['entrada', 'saida'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  className="text-button"
                  disabled={loading || active.length === 0}
                  onClick={(event) => {
                    const menu = event.currentTarget.closest('details');
                    menu?.querySelector('summary')?.focus();
                    if (menu) menu.open = false;
                    openMovement(type);
                  }}
                >
                  {type === 'entrada' ? 'Receber material' : 'Retirar material'}
                </button>
              ))}
              {!loading && active.length === 0 && (
                <p className="help-text">Nenhum material cadastrado.</p>
              )}
            </div>
          </details>
        </header>
        <div className="content" aria-busy={loading}>
          <div
            className={
              page === 'Início'
                ? 'visually-hidden'
                : page === 'Reposições'
                  ? 'heading replenishments-heading'
                  : 'heading'
            }
          >
            <div>
              <h1 ref={headingRef} tabIndex={-1}>
                {page}
              </h1>
              {descriptions[page] && <p>{descriptions[page]}</p>}
            </div>
            {page === 'Guia de uso' && (
              <button
                type="button"
                className="secondary guide-tour-start"
                onClick={() => {
                  navigate('Início', false);
                  setTourOpen(true);
                }}
              >
                Iniciar tutorial interativo
              </button>
            )}
          </div>
          {loading && (
            <div className="notice" role="status">
              Carregando as informações do estoque. Aguarde um instante.
            </div>
          )}
          {loadFailed && !loading && (
            <div className="notice feature-actions" role="status">
              <span>Não foi possível atualizar as informações do estoque.</span>
              <button type="button" className="secondary" onClick={() => void refresh()}>
                Tentar novamente
              </button>
            </div>
          )}
          {page === 'Notificações' && alertsError && (
            <div className="notice feature-actions" role="status">
              <span>{alertsError}</span>
              <button type="button" className="secondary" onClick={() => void reloadAlerts()}>
                Tentar novamente
              </button>
            </div>
          )}
          {['Configurações', 'Notificações', 'Demonstração de alertas'].includes(page) && (
            <div
              className={
                page === 'Configurações' && profile.papel === 'admin'
                  ? 'settings-layout'
                  : undefined
              }
            >
              {page === 'Configurações' && profile.papel === 'admin' && (
                <>
                  <div
                    className="settings-navigation"
                    role="group"
                    aria-label="Seções de configurações"
                  >
                    <button
                      type="button"
                      aria-pressed={settingsSection === 'catalog'}
                      onClick={() => setSettingsSection('catalog')}
                    >
                      <ClipboardList size={18} aria-hidden="true" />
                      <span>Opções de cadastro</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={settingsSection === 'alerts'}
                      onClick={() => setSettingsSection('alerts')}
                    >
                      <Bell size={18} aria-hidden="true" />
                      <span>Alertas</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={settingsSection === 'consumption'}
                      onClick={() => setSettingsSection('consumption')}
                    >
                      <ChartNoAxesColumn size={18} aria-hidden="true" />
                      <span>Configurações avançadas</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={settingsSection === 'inactive'}
                      onClick={() => setSettingsSection('inactive')}
                    >
                      <Archive size={18} aria-hidden="true" />
                      <span>Materiais desativados</span>
                    </button>
                  </div>
                  <div className="settings-content" hidden={settingsSection !== 'catalog'}>
                    <CatalogSettings />
                  </div>
                </>
              )}
              {page === 'Configurações' &&
                canEdit &&
                (settingsSection === 'inactive' || profile.papel === 'estoquista') && (
                  <div className="settings-content">
                    <OperationsPage
                      items={items}
                      lots={[]}
                      canEdit
                      onChange={refresh}
                      showInactive
                    />
                  </div>
                )}
              {(page !== 'Configurações' || profile.papel === 'admin') && (
                <div
                  className={page === 'Configurações' ? 'settings-content' : undefined}
                  hidden={
                    page === 'Configurações' &&
                    (settingsSection === 'catalog' || settingsSection === 'inactive')
                  }
                >
                  <AlertsPage
                    settingsSection={settingsSection === 'consumption' ? 'consumption' : 'alerts'}
                    authorNames={authorNames}
                    onDemoNavigation={() =>
                      navigate(
                        page === 'Demonstração de alertas'
                          ? 'Notificações'
                          : 'Demonstração de alertas',
                      )
                    }
                    lots={lots}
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
                    onChange={page === 'Configurações' ? refresh : reloadAlerts}
                    replenishmentVersion={replenishmentVersion}
                    onInspect={(alert, action) => {
                      if (!items.some((item) => item.id === alert.insumo_id)) return;
                      if (action === 'request') {
                        setReplenishmentSeed({ item: alert.insumo_id!, alert: alert.id });
                        return;
                      }
                      setMaterialDetails({
                        id: alert.insumo_id!,
                        section: alert.lote_id
                          ? 'lotes'
                          : action === 'material'
                            ? 'resumo'
                            : 'reposicao',
                        lotId: alert.lote_id ?? undefined,
                        alertId: alert.estado !== 'resolvido' ? alert.id : undefined,
                      });
                    }}
                  />
                </div>
              )}
            </div>
          )}
          <div hidden={page !== 'Guia de uso'}>
            <UsageGuide
              canEdit={canEdit}
              admin={profile.papel === 'admin'}
              canMove={!loading && active.length > 0}
              onOpen={(destination) => {
                if (destination === 'entrada' || destination === 'saida') {
                  openMovement(destination);
                } else if (destination === 'Lotes') {
                  navigate('Materiais');
                  setLotQuery('');
                  setInitialLotFilter('all');
                  setMaterialsView('lots');
                } else {
                  navigate(destination);
                }
              }}
            />
          </div>
          {page === 'Início' && (
            <StockWorkspace
              quickActions={
                <div className="home-stock-actions" aria-labelledby="home-stock-actions-title">
                  <div className="home-stock-actions-copy">
                    <h2 id="home-stock-actions-title">Visão geral do estoque</h2>
                    <p className="help-text">
                      Consulte as pendências e registre entradas e retiradas.
                    </p>
                  </div>
                  <div className="home-stock-actions-buttons">
                    <button
                      type="button"
                      className="primary"
                      disabled={loading || active.length === 0}
                      onClick={() => openMovement('entrada')}
                    >
                      Receber material
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={loading || active.length === 0}
                      onClick={() => openMovement('saida')}
                    >
                      Retirar material
                    </button>
                  </div>
                  {!loading && active.length === 0 && (
                    <p className="help-text">
                      Peça ao responsável pelo estoque para cadastrar o material antes de registrar
                      uma entrega.
                    </p>
                  )}
                </div>
              }
              items={active}
              movements={movements}
              usableBalance={usableBalance}
              materialsWithReceipts={materialsWithReceipts}
              loading={loading}
              expiryWindow={expiryWindow}
              period={monitoringPeriod}
              onPeriodChange={setMonitoringPeriod}
              expiring={
                lots.filter(
                  (lot) =>
                    active.some((item) => item.id === lot.insumo_id) &&
                    lotExpiring(lot, today, expiryWindow),
                ).length
              }
              expired={
                lots.filter(
                  (l) =>
                    l.saldo > 0 &&
                    active.some((item) => item.id === l.insumo_id) &&
                    l.validade &&
                    l.validade < today,
                ).length
              }
              onFilter={(next) => {
                setSearch('');
                setFilter(next);
                setListPage(1);
                navigate('Materiais');
              }}
              onLots={(filter) => {
                navigate('Materiais');
                setLotQuery('');
                setInitialLotFilter(filter);
                setMaterialsView('lots');
              }}
            >
              <section className="panel workspace-history" aria-labelledby="recent-movements-title">
                <div className="panel-title">
                  <h2 id="recent-movements-title">Últimas movimentações</h2>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => navigate('Movimentações')}
                  >
                    Ver histórico
                  </button>
                </div>
                {periodMovements.length ? (
                  <ol className="recent-movements">
                    {periodMovements.slice(0, 5).map((movement) => {
                      const material = items.find((item) => item.id === movement.insumo_id);
                      return (
                        <li key={movement.id}>
                          <div>
                            <span>{material?.nome ?? 'Material'}</span>
                            <small>
                              <span className="recent-movement-kind" data-kind={movement.tipo}>
                                {movementLabels[movement.tipo]}
                              </span>
                              {' · '}
                              {new Date(
                                `${movement.data_movimento || todayInFortaleza(new Date(movement.criado_em))}T12:00:00Z`,
                              ).toLocaleDateString('pt-BR', {
                                day: '2-digit',
                                month: '2-digit',
                                timeZone: 'America/Fortaleza',
                              })}
                            </small>
                          </div>
                          <span className="recent-movement-quantity">
                            {movement.quantidade.toLocaleString('pt-BR')} {material?.unidade}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="muted">
                    {loading ? 'Carregando…' : 'Nenhuma movimentação registrada.'}
                  </p>
                )}
              </section>
            </StockWorkspace>
          )}
          {page === 'Materiais' && (
            <div className="material-view-toolbar">
              <div
                className="desk-filters material-view-tabs"
                role="group"
                aria-label="Consultas de materiais"
              >
                <button
                  type="button"
                  aria-pressed={materialsView === 'catalog'}
                  onClick={() => setMaterialsView('catalog')}
                >
                  Lista de materiais
                </button>
                <button
                  type="button"
                  aria-pressed={materialsView === 'lots'}
                  onClick={() => {
                    if (materialsView === 'lots') return;
                    setLotQuery('');
                    setInitialLotFilter('all');
                    setMaterialsView('lots');
                  }}
                >
                  Lotes e validades
                </button>
              </div>
              {materialsView === 'catalog' && canEdit && (
                <button type="button" className="secondary" onClick={() => openItem()}>
                  <Plus size={18} aria-hidden="true" /> Cadastrar novo material
                </button>
              )}
            </div>
          )}
          {page === 'Materiais' && materialsView === 'lots' && (
            <OperationsPage
              expiryWindow={expiryWindow}
              initialLotFilter={initialLotFilter}
              lotSearch={lotQuery}
              onClearLotSearch={() => setLotQuery('')}
              items={items}
              lots={lots}
              canEdit={canEdit}
              onChange={refresh}
              onInspect={(item, lotId) =>
                setMaterialDetails({ id: item.id, section: 'lotes', lotId })
              }
            />
          )}
          {page === 'Materiais' && materialsView === 'catalog' && (
            <section className="panel material-page">
              <div className="material-filter-bar">
                <label className="material-status-filter">
                  Situação do estoque
                  <SearchableSelect
                    aria-label="Filtrar materiais por situação do estoque"
                    value={filter}
                    onChange={(event) => {
                      setFilter(event.target.value);
                      setListPage(1);
                    }}
                  >
                    <option value="Todos">Todos</option>
                    <option value="Zerado">Sem estoque</option>
                    <option value="Crítico">Estoque baixo</option>
                    <option value="Sem mínimo">Mínimo não definido</option>
                    <option value="Indisponíveis">Sem estoque disponível</option>
                    {filter === 'Prioridades' && (
                      <option value="Prioridades">Estoque baixo ou sem estoque</option>
                    )}
                  </SearchableSelect>
                </label>
                {(search || filter !== 'Todos') && (
                  <button
                    type="button"
                    className="secondary material-clear"
                    aria-label="Limpar busca e filtros"
                    title="Limpar busca e filtros"
                    onClick={() => {
                      setSearch('');
                      setFilter('Todos');
                      setListPage(1);
                    }}
                  >
                    <RotateCcw size={18} aria-hidden="true" />
                    <span>Limpar filtros</span>
                  </button>
                )}
              </div>
              <ItemList
                usableBalance={usableBalance}
                materialsWithReceipts={materialsWithReceipts}
                rows={filtered.slice(
                  (currentListPage - 1) * tablePageSize,
                  currentListPage * tablePageSize,
                )}
                onInspect={inspectMaterial}
                emptyText={
                  active.length
                    ? 'Nenhum material encontrado. Tente outro nome ou limpe os filtros.'
                    : canEdit
                      ? 'Nenhum material cadastrado. Use “Cadastrar novo material” para começar.'
                      : 'Nenhum material cadastrado. Peça ao responsável para cadastrar os materiais.'
                }
              />
              <div className="material-results-footer">
                <span className="help-text" role="status">
                  {filtered.length} {filtered.length === 1 ? 'material' : 'materiais'}
                </span>
                {totalPages > 1 && (
                  <Pagination current={currentListPage} total={totalPages} onChange={setListPage} />
                )}
              </div>
            </section>
          )}
          {page === 'Movimentações' && (
            <section className="panel">
              <div className="history-filters" role="group" aria-label="Filtrar movimentações">
                <label>
                  Data inicial
                  <input
                    type="date"
                    value={historyFilters.start}
                    max={historyFilters.end || undefined}
                    onChange={(event) => updateHistoryFilter('start', event.target.value)}
                  />
                </label>
                <label>
                  Data final
                  <input
                    type="date"
                    value={historyFilters.end}
                    min={historyFilters.start || undefined}
                    onChange={(event) => updateHistoryFilter('end', event.target.value)}
                  />
                </label>
                <label>
                  Tipo
                  <SearchableSelect
                    value={historyFilters.type}
                    onChange={(event) => updateHistoryFilter('type', event.target.value)}
                  >
                    <option value="">Todos os tipos</option>
                    {Object.entries(movementLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </SearchableSelect>
                </label>
                <label>
                  Setor
                  <SearchableSelect
                    value={historyFilters.sector}
                    onChange={(event) => updateHistoryFilter('sector', event.target.value)}
                  >
                    <option value="">Todos os setores</option>
                    {historySectors.map((sector) => (
                      <option key={sector}>{sector}</option>
                    ))}
                  </SearchableSelect>
                </label>
                {Object.values(historyFilters).some(Boolean) && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      setHistoryFilters({ start: '', end: '', type: '', sector: '' });
                      setHistoryPage(1);
                    }}
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
              {historyItem && (
                <div className="feature-actions">
                  <span>Material: {historyItem.nome}</span>
                  <button className="text-button" onClick={() => navigate('Movimentações')}>
                    Mostrar todos os materiais
                  </button>
                </div>
              )}
              <div className="table-wrap">
                <table role="table">
                  <thead role="rowgroup">
                    <tr role="row">
                      <th scope="col">Data</th>
                      <th scope="col">Material</th>
                      <th scope="col">Tipo</th>
                      <th scope="col">Quantidade</th>
                      <th scope="col">Setor</th>
                      <th scope="col">Lote</th>
                      <th scope="col">Registrado por</th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {historyRows
                      .slice(
                        (currentHistoryPage - 1) * tablePageSize,
                        currentHistoryPage * tablePageSize,
                      )
                      .map((m) => (
                        <tr role="row" key={m.id}>
                          <td role="cell" data-label="Data">
                            {(m.data_movimento || todayInFortaleza(new Date(m.criado_em)))
                              .split('-')
                              .reverse()
                              .join('/')}
                            {m.documento && <div className="help-text">{m.documento}</div>}
                          </td>
                          <td role="cell" data-label="Material">
                            {items.find((i) => i.id === m.insumo_id) ? (
                              <button
                                type="button"
                                className="material-name-link"
                                onClick={() =>
                                  inspectMaterial(
                                    items.find((i) => i.id === m.insumo_id)!,
                                    'historico',
                                  )
                                }
                              >
                                {items.find((i) => i.id === m.insumo_id)?.nome}
                              </button>
                            ) : (
                              'Material'
                            )}
                          </td>
                          <td role="cell" data-label="Tipo">
                            <span className={'tag ' + m.tipo}>{movementLabels[m.tipo]}</span>
                          </td>
                          <td role="cell" data-label="Quantidade">
                            {m.quantidade} {items.find((i) => i.id === m.insumo_id)?.unidade}
                          </td>
                          <td role="cell" data-label="Setor">
                            {m.setor || 'Não informado'}
                          </td>
                          <td role="cell" data-label="Lote">
                            {m.movimentacao_lotes?.length
                              ? m.movimentacao_lotes.map(({ lote_id, quantidade }) => (
                                  <div key={lote_id}>
                                    {lots.find((lot) => lot.id === lote_id)?.numero ??
                                      'Lote indisponível'}
                                    {m.movimentacao_lotes!.length > 1 && ` (${quantidade})`}
                                  </div>
                                ))
                              : '—'}
                          </td>
                          <td role="cell" data-label="Registrado por">
                            {(m.usuario_id && authorNames[m.usuario_id]) || 'Nome indisponível'}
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
              {historyRows.length === 0 && (
                <div className="empty">
                  <Package size={30} aria-hidden="true" />
                  <h3>Nenhuma movimentação registrada</h3>
                  <p>
                    {historyItem
                      ? 'Nenhum registro para este material nos filtros selecionados.'
                      : 'Registre uma entrada ou saída para acompanhar o histórico aqui.'}
                  </p>
                </div>
              )}
            </section>
          )}
          {page === 'Ações' && (
            <ActionsPage
              items={items}
              profile={profile}
              seed={actionSeed}
              onSeedConsumed={() => setActionSeed(undefined)}
            />
          )}
          {page === 'Relatórios' && (
            <ReportsPage
              initialPeriod={monitoringPeriod}
              onPeriodApplied={setMonitoringPeriod}
              authorNames={authorNames}
              items={items}
              onInspect={(item) => inspectMaterial(item, 'historico')}
            />
          )}
          {(page === 'Reposições' || materialDetails || replenishmentSeed) && (
            <ReplenishmentsPage
              items={items}
              showList={page === 'Reposições'}
              canManage={canEdit}
              receiptVersion={replenishmentVersion}
              onReceive={(request) => openMovement('entrada', request.itemId, request)}
              onChange={async () => {
                setReplenishmentVersion((version) => version + 1);
                await refresh();
              }}
              onInspect={(item) => inspectMaterial(item, 'reposicao')}
              seed={replenishmentSeed}
              onSeedConsumed={() => setReplenishmentSeed(undefined)}
            />
          )}
          {page === 'Minha conta' && (
            <UsersPage
              key={profile.id}
              profile={profile}
              onNameChange={(nome) =>
                setProfile((current) =>
                  current?.id === profile.id ? { ...current, nome } : current,
                )
              }
            />
          )}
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
          aria-current={page === 'Materiais' ? 'page' : undefined}
          className={page === 'Materiais' ? 'active' : ''}
          onClick={() => navigate('Materiais')}
        >
          <Package size={22} aria-hidden="true" />
          <span>Materiais</span>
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
              'Relatórios',
              'Reposições',
              'Ações',
              'Configurações',
              'Guia de uso',
              'Minha conta',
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

      {materialDetails && items.find((item) => item.id === materialDetails.id) && (
        <MaterialDetailsDialog
          hasReceipt={materialsWithReceipts?.has(materialDetails.id)}
          expiryWindow={expiryWindow}
          key={`${materialDetails.id}-${materialDetails.section}`}
          item={items.find((item) => item.id === materialDetails.id)!}
          lots={lots}
          movements={movements}
          canEdit={canEdit}
          initialSection={materialDetails.section}
          initialLotId={materialDetails.lotId}
          initialAdjustment={materialDetails.initialCount || materialDetails.openAdjustment}
          replenishmentVersion={replenishmentVersion}
          onInitialCount={() =>
            setMaterialDetails((current) =>
              current ? { ...current, initialCount: true } : current,
            )
          }
          onRequest={(item) =>
            setReplenishmentSeed({ item: item.id, alert: materialDetails.alertId ?? null })
          }
          onMovement={(type) => openMovement(type, materialDetails.id)}
          onHistory={(item) => {
            setMaterialDetails(null);
            navigate('Movimentações');
            setHistoryItemId(item.id);
          }}
          onChange={refresh}
          adjustment={
            materialDetails.initialCount ? (
              <InitialCountForm
                item={items.find((item) => item.id === materialDetails.id)!}
                onChange={refresh}
              />
            ) : (
              <OperationsPage
                items={items}
                lots={lots}
                canEdit={canEdit}
                onChange={refresh}
                adjustmentItem={items.find((item) => item.id === materialDetails.id)!}
              />
            )
          }
          onClose={() => setMaterialDetails(null)}
          onRemove={remove}
          onEdit={(item) => {
            setMaterialDetails(null);
            openItem(item);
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
                  : 'Cadastrar novo material'
                : tipo === 'entrada'
                  ? 'Receber materiais'
                  : 'Retirar materiais'}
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
              ? edit
                ? 'Atualize os dados de cadastro do material.'
                : 'Use este cadastro para um material novo. Para uma entrega de material já cadastrado, escolha Receber material.'
              : tipo === 'entrada'
                ? 'Informe os dados da entrega.'
                : 'Informe o material, a quantidade e o setor de destino.'}
          </p>
          {modal === 'produto' ? (
            <form onSubmit={saveItem}>
              <fieldset disabled={saving}>
                {!edit && (
                  <label>
                    Código do material (opcional)
                    <input
                      maxLength={120}
                      value={newCode}
                      onChange={(event) => setNewCode(event.target.value)}
                      placeholder="Ex.: INS-001"
                    />
                  </label>
                )}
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
                  <SearchableSelect
                    aria-label="Categoria"
                    value={customCategory ? '__custom__' : categoria}
                    onChange={(event) => {
                      const value = event.target.value;
                      setCustomCategory(value === '__custom__');
                      setCategoria(value === '__custom__' ? '' : value);
                    }}
                  >
                    {Array.from(
                      new Set([
                        ...catalogOptions
                          .filter((option) => option.tipo === 'categoria')
                          .map((option) => option.valor),
                        ...items.map((item) => item.categoria),
                        ...(categoria && !customCategory ? [categoria] : []),
                      ]),
                    )
                      .filter(Boolean)
                      .sort((a, b) => a.localeCompare(b, 'pt-BR'))
                      .map((value) => (
                        <option key={value} value={value}>
                          {value}
                        </option>
                      ))}
                    <option value="__custom__">Digitar outra opção</option>
                  </SearchableSelect>
                  {customCategory && (
                    <input
                      required
                      aria-label="Categoria: nova opção"
                      placeholder="Digite a nova opção"
                      value={categoria}
                      onChange={(event) => setCategoria(event.target.value)}
                    />
                  )}
                </label>
                <div className="form-grid">
                  <label>
                    Unidade de medida
                    <SearchableSelect
                      aria-label="Unidade de medida"
                      value={customUnit ? '__custom__' : unidade}
                      onChange={(event) => {
                        const value = event.target.value;
                        setCustomUnit(value === '__custom__');
                        setUnidade(value === '__custom__' ? '' : value);
                      }}
                    >
                      {Array.from(
                        new Set([
                          ...catalogOptions
                            .filter((option) => option.tipo === 'unidade')
                            .map((option) => option.valor),
                          ...items.map((item) => item.unidade),
                          ...(unidade && !customUnit ? [unidade] : []),
                        ]),
                      )
                        .filter(Boolean)
                        .sort((a, b) => a.localeCompare(b, 'pt-BR'))
                        .map((value) => (
                          <option key={value} value={value}>
                            {value}
                          </option>
                        ))}
                      <option value="__custom__">Digitar outra opção</option>
                    </SearchableSelect>
                    {customUnit && (
                      <input
                        required
                        aria-label="Unidade de medida: nova opção"
                        placeholder="Digite a nova opção"
                        value={unidade}
                        onChange={(event) => setUnidade(event.target.value)}
                      />
                    )}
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
                <label>
                  {receipt ? 'Material da reposição' : 'Material'}
                  <SearchableSelect
                    required
                    value={itemId}
                    disabled={Boolean(receipt)}
                    onChange={(e) => {
                      setItemId(e.target.value);
                      setLotNumber('');
                      setLotExpiry('');
                      setOutgoingLot('');
                      setPendingId(null);
                    }}
                  >
                    <option value="" disabled>
                      Selecione o material
                    </option>
                    {active.map((i) => (
                      <option value={i.id} key={i.id}>
                        {i.nome} — {i.unidade}
                      </option>
                    ))}
                  </SearchableSelect>
                </label>
                {selectedItem && needsLotSetup && (
                  <div className="help-text">
                    <p>
                      {canEdit
                        ? 'Antes de receber ou retirar, cadastre os lotes. Confira o número, a validade e a quantidade nas embalagens do material que já está no estoque.'
                        : 'Peça ao responsável pelo estoque para conferir e cadastrar os lotes deste material. Depois disso, você poderá registrar a movimentação.'}
                    </p>
                    {canEdit && (
                      <button
                        type="button"
                        className="text-button"
                        disabled={saving}
                        onClick={async () => {
                          if (await closeModal()) {
                            setMaterialDetails({
                              id: selectedItem.id,
                              section: 'resumo',
                              openAdjustment: true,
                            });
                          }
                        }}
                      >
                        {selectedItem.saldo > 0
                          ? 'Cadastrar lotes do estoque existente'
                          : 'Configurar lote'}
                      </button>
                    )}
                  </div>
                )}
                {needsLot && (
                  <fieldset className="form-grid">
                    <legend>Lote e validade</legend>
                    <p className="help-text">
                      Copie os dados da embalagem. Se a entrega tiver mais de um lote, registre uma
                      entrada para cada um.
                    </p>
                    <label>
                      Número do lote
                      <input
                        required
                        maxLength={120}
                        value={lotNumber}
                        onChange={(event) => {
                          setLotNumber(event.target.value);
                          setPendingId(null);
                        }}
                      />
                    </label>
                    <label>
                      Validade
                      <input
                        required
                        type="date"
                        value={lotExpiry}
                        onChange={(event) => {
                          setLotExpiry(event.target.value);
                          setPendingId(null);
                        }}
                      />
                    </label>
                  </fieldset>
                )}
                {selectedItem?.controla_lote && tipo === 'saida' && (
                  <label>
                    Lote para retirada
                    <SearchableSelect
                      value={usingMultipleLots ? 'auto' : withdrawalLotId}
                      onChange={(event) => {
                        setOutgoingLot(event.target.value);
                        setPendingId(null);
                      }}
                    >
                      {!eligibleLots.length && (
                        <option value="" disabled>
                          Nenhum lote disponível
                        </option>
                      )}
                      {usingMultipleLots && (
                        <option value="auto">Vários lotes por ordem de validade</option>
                      )}
                      {withdrawalLots.map((lot) => {
                        const status = lotStatus(lot, today);
                        return (
                          <option key={lot.id} value={lot.id} disabled={status !== 'Disponível'}>
                            {lot.numero} |{' '}
                            {lot.validade?.split('-').reverse().join('/') ?? 'Sem validade'} |{' '}
                            {lot.saldo} {selectedItem.unidade}
                            {status !== 'Disponível' ? ' | ' + status : ''}
                          </option>
                        );
                      })}
                    </SearchableSelect>
                    <span className="help-text">
                      {eligibleLots.length
                        ? 'Sugerimos o lote válido que vence primeiro. A lista indica por que os outros lotes podem estar indisponíveis.'
                        : 'Nenhum lote disponível para retirada.'}
                    </span>
                  </label>
                )}
                {selectedItem && (
                  <div className="stock-preview">
                    <Package size={21} aria-hidden="true" />
                    <span>
                      {tipo === 'saida' ? 'Disponível para retirada:' : 'Saldo registrado:'}{' '}
                      <strong>
                        {tipo === 'saida' ? available : selectedItem.saldo} {selectedItem.unidade}
                      </strong>
                    </span>
                  </div>
                )}
                <label>
                  {receipt ? 'Quantidade recebida' : 'Quantidade'}
                  {selectedItem && (
                    <span className="help-text">Informe em {selectedItem.unidade}.</span>
                  )}
                  <input
                    type="number"
                    inputMode="numeric"
                    required
                    min="1"
                    step="1"
                    max={receipt?.remaining}
                    aria-invalid={insufficient || undefined}
                    aria-describedby={insufficient ? 'quantity-error' : undefined}
                    value={quantidade}
                    onChange={(e) => {
                      setQuantidade(Number(e.target.value));
                      setPendingId(null);
                    }}
                  />
                </label>
                {insufficient && canUseMultipleLots && selectedItem?.controla_lote ? (
                  <div id="quantity-error" className="movement-lot-option">
                    <p>
                      O lote escolhido tem {available} {selectedItem.unidade}. Há saldo em outros
                      lotes.
                    </p>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => {
                        setOutgoingLot('auto');
                        setPendingId(null);
                      }}
                    >
                      Usar outros lotes
                    </button>
                  </div>
                ) : (
                  insufficient && (
                    <p id="quantity-error" className="field-error" role="alert">
                      <TriangleAlert size={20} aria-hidden="true" />{' '}
                      {available === 0
                        ? 'Este material não tem lote disponível para retirada.'
                        : `Quantidade maior que o estoque disponível. Informe até ${totalAvailable} ${selectedItem?.unidade}.`}
                    </p>
                  )
                )}
                <label>
                  {tipo === 'saida' ? 'Setor de destino' : 'Setor (opcional)'}
                  <input
                    required={tipo === 'saida'}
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
                    {tipo === 'saida'
                      ? 'Selecione ou informe onde o material será usado.'
                      : 'Informe se a entrega foi destinada a um setor.'}
                  </span>
                </label>
                <label>
                  {tipo === 'entrada' ? 'Data do recebimento' : 'Data da retirada'}
                  <input
                    type="date"
                    required
                    max={today}
                    value={movementDate}
                    onChange={(e) => {
                      setMovementDate(e.target.value);
                      setPendingId(null);
                    }}
                  />
                </label>
                <details className="movement-optional">
                  <summary>Documento e observação (opcionais)</summary>
                  <label>
                    Documento (opcional)
                    <input
                      maxLength={1000}
                      placeholder="Ex.: Nota de remessa 123"
                      value={movementDocument}
                      onChange={(e) => {
                        setMovementDocument(e.target.value);
                        setPendingId(null);
                      }}
                    />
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
                </details>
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
                      {tipo === 'entrada'
                        ? 'Saldo registrado após a entrada'
                        : withdrawalBalanceLabel}
                      :{' '}
                      <b>
                        {tipo === 'entrada' ? selectedItem.saldo + quantidade : withdrawalBalance}{' '}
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
                    needsLotSetup ||
                    missingLot ||
                    missingSector ||
                    insufficient ||
                    !Number.isInteger(quantidade) ||
                    quantidade < 1
                  }
                >
                  {saving
                    ? 'Registrando…'
                    : tipo === 'entrada'
                      ? 'Confirmar recebimento'
                      : 'Confirmar saída'}
                </button>
              </div>
            </form>
          )}
        </dialog>
      )}
      {tourOpen && (
        <UsageTour
          canEdit={canEdit}
          onVisit={(next) => navigate(next, false)}
          onClose={() => {
            setTourOpen(false);
            navigate('Guia de uso');
          }}
        />
      )}
    </div>
  );
}

export default App;
