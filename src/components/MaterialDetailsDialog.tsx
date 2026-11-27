import { userMessage } from '../lib/userMessage';
import { readPages } from '../lib/readPages';
import { Pagination } from './Pagination';
import { MIN_PAGE_SIZE } from '../lib/usePageSize';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowUpRight, ChevronRight, ClipboardCheck, Pencil, Plus, X } from 'lucide-react';
import type { Item, Lot, Movement } from '../domain/types';
import { getUsableStockStatus } from '../domain/stock';
import { lotExpiring, lotExpiryLabel, lotStatus, todayInFortaleza } from '../domain/dates';
import { useActionDialog } from './ActionDialogProvider';
import { supabase } from '../lib/client';
import { inventory } from '../lib/inventory';

export type MaterialSection = 'resumo' | 'lotes' | 'historico' | 'reposicao';
type Request = {
  id: string;
  quantidade: number;
  quantidade_recebida?: number;
  providencia: string;
  prazo: string;
  status: string;
  observacao: string | null;
};
const labels: Record<MaterialSection, string> = {
  resumo: 'Resumo',
  lotes: 'Lotes',
  historico: 'Movimentações',
  reposicao: 'Reposição',
};
const requestLabels: Record<string, string> = {
  aberta: 'A solicitar',
  em_andamento: 'Aguardando entrega',
  resolvida: 'Encerrada',
};
const movementLabels: Record<string, string> = {
  entrada: 'Recebimento',
  saida: 'Retirada',
  ajuste_positivo: 'Ajuste para aumentar saldo',
  ajuste_negativo: 'Ajuste para reduzir saldo',
};
const dateLabel = (date: string | null | undefined) =>
  date ? date.slice(0, 10).split('-').reverse().join('/') : 'Não informada';
export function MaterialDetailsDialog({
  item,
  lots,
  movements,
  canEdit,
  initialSection = 'resumo',
  initialLotId,
  hasReceipt,
  expiryWindow = 30,
  initialAdjustment = false,
  adjustment,
  onChange,
  onClose,
  onEdit,
  onRemove,
  onRequest,
  onMovement,
  onHistory,
  onInitialCount,
  replenishmentVersion,
}: {
  item: Item;
  lots: Lot[];
  movements: Movement[];
  canEdit: boolean;
  initialSection?: MaterialSection;
  initialLotId?: string;
  hasReceipt?: boolean;
  expiryWindow?: number;
  initialAdjustment?: boolean;
  adjustment?: ReactNode;
  onChange?: () => Promise<void>;
  onClose: () => void;
  onEdit: (item: Item) => void;
  onRemove?: (item: Item) => void;
  onRequest?: (item: Item) => void;
  onMovement?: (type: 'entrada' | 'saida') => void;
  onHistory?: (item: Item) => void;
  onInitialCount?: () => void;
  replenishmentVersion?: number;
}) {
  const { confirmAction, notify } = useActionDialog();
  const [busy, setBusy] = useState(false);
  const [editingCode, setEditingCode] = useState(false);
  const [codeDraft, setCodeDraft] = useState('');
  const [originalCode, setOriginalCode] = useState<string | null>(null);
  const codeButton = useRef<HTMLButtonElement>(null);
  const codeChanged = editingCode && (codeDraft.trim() || null) !== originalCode;
  const stopCodeEditing = async (restoreFocus = true) => {
    if (busy) return false;
    if (
      codeChanged &&
      !(await confirmAction({
        title: 'Descartar a alteração do código?',
        description: 'O novo código não será salvo.',
        confirmLabel: 'Descartar',
        variant: 'danger',
      }))
    )
      return false;
    setEditingCode(false);
    if (restoreFocus) requestAnimationFrame(() => codeButton.current?.focus());
    return true;
  };
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      notify(userMessage(error));
    } finally {
      setBusy(false);
    }
  };
  const dialog = useRef<HTMLDialogElement>(null);
  const [lotPage, setLotPage] = useState<number>();
  const selectedLot = useRef<HTMLLIElement>(null);
  const adjustmentRegion = useRef<HTMLDivElement>(null);
  const adjustmentSnapshot = useRef('');
  const readAdjustment = () =>
    JSON.stringify(
      Array.from(
        adjustmentRegion.current?.querySelectorAll<
          HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >('input, select, textarea') ?? [],
      ).map((field) => [field.name, field.value, 'checked' in field ? field.checked : null]),
    );
  const closeLock = useRef(false);
  const [showAdjustment, setShowAdjustment] = useState(initialAdjustment);
  useEffect(() => {
    if (showAdjustment) {
      adjustmentSnapshot.current = readAdjustment();
      adjustmentRegion.current?.focus();
    }
  }, [showAdjustment]);
  const leaveAdjustment = async (close: boolean) => {
    if (closeLock.current) return;
    if (busy || adjustmentRegion.current?.querySelector('[aria-busy="true"]')) {
      notify('Aguarde a conclusão da operação antes de sair.');
      return;
    }
    closeLock.current = true;
    try {
      if (
        (codeChanged ||
          (showAdjustment &&
            !adjustmentRegion.current?.querySelector('[data-initial-count-complete]') &&
            readAdjustment() !== adjustmentSnapshot.current)) &&
        !(await confirmAction({
          title: codeChanged
            ? 'Descartar a alteração do código?'
            : 'Descartar o preenchimento do ajuste?',
          description: codeChanged
            ? 'O novo código não será salvo.'
            : 'Os campos preenchidos serão descartados. Operações já confirmadas permanecem no histórico.',
          confirmLabel: 'Descartar preenchimento',
          variant: 'danger',
        }))
      )
        return;
      if (close) onClose();
      else setShowAdjustment(false);
    } finally {
      closeLock.current = false;
    }
  };
  const [section, setSection] = useState<MaterialSection>(initialSection);
  const [requests, setRequests] = useState<Request[]>([]);
  const [requestPage, setRequestPage] = useState(1);
  const requestPages = Math.max(1, Math.ceil(requests.length / 5));
  const currentRequestPage = Math.min(requestPage, requestPages);
  const [usage, setUsage] = useState<{
    days: number;
    daily: number;
    coverage: number | null;
  } | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    element?.showModal();
    selectedLot.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      element?.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (section !== 'reposicao') return;
    let active = true;
    setLoading(true);
    setRequestPage(1);
    setFailed(false);
    void (async () => {
      try {
        const result = await readPages<Request>((from, to) =>
          supabase
            .from('reposicoes')
            .select('*')
            .eq('insumo_id', item.id)
            .order('criado_em', { ascending: false })
            .order('id', { ascending: false })
            .range(from, to),
        );
        if (active) {
          setFailed(Boolean(result.error));
          setRequests(result.error ? [] : result.data || []);
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [item.id, section, replenishmentVersion]);
  useEffect(() => {
    if (section !== 'reposicao' || !item.ativo) return;
    let active = true;
    setUsage(null);
    setUsageLoading(true);
    void (async () => {
      try {
        const { data, error } = await inventory.summary();
        if (!active || error) return;
        const entry = data?.consumo?.find((row: { id: string }) => row.id === item.id);
        if (entry) {
          setUsage({
            days: data.janela_dias,
            daily: entry.media_diaria,
            coverage: entry.cobertura_dias,
          });
        }
      } catch {
        // The existing request history remains available if the summary fails.
      } finally {
        if (active) setUsageLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [item.id, item.ativo, item.saldo, section]);
  const itemLots = lots
    .filter((lot) => lot.insumo_id === item.id)
    .sort((a, b) => (a.validade || '9999').localeCompare(b.validade || '9999'));
  const lotPages = Math.max(1, Math.ceil(itemLots.length / MIN_PAGE_SIZE));
  const initialLotIndex = itemLots.findIndex((lot) => lot.id === initialLotId);
  const currentLotPage = Math.min(
    lotPages,
    lotPage ?? Math.max(1, Math.floor(initialLotIndex / MIN_PAGE_SIZE) + 1),
  );
  const visibleLots = itemLots.slice(
    (currentLotPage - 1) * MIN_PAGE_SIZE,
    currentLotPage * MIN_PAGE_SIZE,
  );
  const recent = movements.filter((movement) => movement.insumo_id === item.id).slice(0, 6);
  const today = todayInFortaleza();
  const availableLotBalance = itemLots.reduce(
    (total, lot) => total + (lotStatus(lot, today) === 'Disponível' ? lot.saldo : 0),
    0,
  );
  const unavailableLots = itemLots.filter(
    (lot) => lot.saldo > 0 && lotStatus(lot, today) !== 'Disponível',
  );
  const unavailableQuantity = Math.max(0, item.saldo - availableLotBalance);
  const hasUnavailable = item.controla_lote && unavailableQuantity > 0;
  const deficit =
    item.estoque_minimo === null ? null : Math.max(0, item.estoque_minimo - availableLotBalance);
  const canInitialize = Boolean(
    onInitialCount &&
    item.saldo === 0 &&
    !item.validado_em &&
    !movements.some((movement) => movement.insumo_id === item.id),
  );
  const status = getUsableStockStatus(item, availableLotBalance, hasReceipt);
  const statusLabel =
    status === 'Zerado'
      ? 'Sem estoque'
      : status === 'Crítico'
        ? 'Estoque baixo'
        : status === 'Normal'
          ? 'Estoque adequado'
          : status === 'Sem mínimo'
            ? 'Mínimo não definido'
            : status === 'Sem saldo para retirada'
              ? 'Retirada indisponível'
              : status;
  const statusTone =
    status === 'Normal'
      ? 'normal'
      : status === 'Crítico'
        ? 'critico'
        : status === 'Zerado' || status === 'Sem saldo para retirada'
          ? 'zerado'
          : 'indefinido';
  return (
    <dialog
      ref={dialog}
      className="modal material-details"
      aria-labelledby="material-details-title"
      onCancel={(event) => {
        event.preventDefault();
        void leaveAdjustment(true);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
          )
            void leaveAdjustment(true);
        }
      }}
    >
      <div className="modal-title">
        <div>
          <h2 id="material-details-title">{item.nome}</h2>
          <div className="material-detail-meta">
            <span>{item.categoria}</span>
            <span className="material-detail-code">
              Código: <span>{item.codigo || 'Não informado'}</span>
              {canEdit && onChange && !showAdjustment && !editingCode && (
                <button
                  ref={codeButton}
                  type="button"
                  className="text-button material-code-edit"
                  aria-label="Editar código do material"
                  disabled={busy}
                  onClick={() => {
                    setCodeDraft(item.codigo ?? '');
                    setOriginalCode(item.codigo ?? null);
                    setEditingCode(true);
                  }}
                >
                  <Pencil size={14} aria-hidden="true" /> Editar
                </button>
              )}
            </span>
          </div>
          {editingCode && !showAdjustment && (
            <form
              className="material-code-editor"
              aria-busy={busy}
              onSubmit={(event) => {
                event.preventDefault();
                if (!codeChanged) return;
                void run(async () => {
                  if (
                    !(await confirmAction({
                      title: 'Salvar o código do material?',
                      description: codeDraft.trim()
                        ? `O código será ${codeDraft.trim()}.`
                        : 'O material ficará com o código não informado.',
                      confirmLabel: 'Salvar código',
                    }))
                  )
                    return;
                  const result = await supabase.rpc('atualizar_codigo_insumo', {
                    p_id: item.id,
                    p_codigo: codeDraft.trim(),
                    p_anterior: originalCode,
                  });
                  if (result.error) throw result.error;
                  setEditingCode(false);
                  await onChange?.();
                  notify('Código do material atualizado.', 'success');
                  requestAnimationFrame(() => codeButton.current?.focus());
                });
              }}
            >
              <label>
                Código do material
                <input
                  autoFocus
                  maxLength={120}
                  value={codeDraft}
                  disabled={busy}
                  onChange={(event) => setCodeDraft(event.target.value)}
                  placeholder="Ex.: INS-001"
                />
              </label>
              <button className="secondary" disabled={busy || !codeChanged}>
                {busy ? 'Salvando…' : 'Salvar código'}
              </button>
              <button
                type="button"
                className="text-button"
                disabled={busy}
                onClick={() => void stopCodeEditing()}
              >
                Cancelar
              </button>
            </form>
          )}
        </div>
        <button
          type="button"
          className="ghost icon-button"
          aria-label="Fechar detalhes do material"
          onClick={() => void leaveAdjustment(true)}
        >
          <X size={22} />
        </button>
      </div>
      {!showAdjustment && (
        <>
          <div
            className="desk-filters material-detail-tabs"
            role="group"
            aria-label="Informações do material"
          >
            {Object.entries(labels).map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={section === key}
                onClick={() => setSection(key as MaterialSection)}
              >
                {key === 'lotes' ? `${label} (${itemLots.length})` : label}
              </button>
            ))}
          </div>
          {section === 'resumo' && (
            <section aria-label="Resumo do material">
              <dl className="material-detail-facts material-detail-summary-facts">
                <div className="material-detail-available">
                  <dt>Disponível para retirada</dt>
                  <dd>
                    <span className="material-detail-value">
                      {item.controla_lote
                        ? availableLotBalance.toLocaleString('pt-BR') + ' ' + item.unidade
                        : item.saldo === 0
                          ? '0 ' + item.unidade
                          : '—'}
                    </span>
                    <span className={'tag ' + statusTone}>{statusLabel}</span>
                  </dd>
                </div>
                <div>
                  <dt>Total registrado</dt>
                  <dd>
                    {item.saldo.toLocaleString('pt-BR')} {item.unidade}
                  </dd>
                </div>
                <div>
                  <dt>Estoque mínimo</dt>
                  <dd>
                    {item.estoque_minimo === null
                      ? 'Não definido'
                      : `${item.estoque_minimo} ${item.unidade}`}
                  </dd>
                </div>
              </dl>
              {!hasUnavailable && (
                <p className="material-detail-note">
                  <span>
                    {!item.controla_lote
                      ? canEdit
                        ? 'Antes de receber ou retirar, cadastre os lotes das embalagens. Use Cadastrar lotes do estoque existente abaixo. Se não há estoque, configure o controle por lote para receber a primeira entrega.'
                        : 'Peça ao responsável pelo estoque para conferir e cadastrar os lotes deste material.'
                      : deficit === null
                        ? 'Defina o estoque mínimo para acompanhar a necessidade de reposição.'
                        : deficit > 0
                          ? `Faltam ${deficit} ${item.unidade} para atingir o estoque mínimo.`
                          : availableLotBalance === item.estoque_minimo
                            ? 'O saldo chegou ao mínimo definido. Avalie a necessidade de reposição.'
                            : 'O saldo está acima do mínimo definido.'}
                  </span>
                </p>
              )}
              {hasUnavailable && (
                <section className="material-unavailable" aria-labelledby="unavailable-lots-title">
                  <div className="material-unavailable-heading">
                    <h3 id="unavailable-lots-title">Lotes indisponíveis</h3>
                    <span>
                      {unavailableQuantity.toLocaleString('pt-BR')} {item.unidade}
                    </span>
                  </div>
                  {unavailableLots.length ? (
                    <ul className="material-unavailable-list">
                      {unavailableLots.slice(0, 3).map((lot) => (
                        <li key={lot.id}>
                          <span>
                            Lote <strong>{lot.numero}</strong>
                          </span>
                          <span>
                            {lot.saldo.toLocaleString('pt-BR')} {item.unidade}
                          </span>
                          <span className="material-unavailable-reason">
                            {lotStatus(lot, today)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="help-text">
                      Confira a quantidade registrada e os lotes cadastrados antes de retirar.
                    </p>
                  )}
                  <button
                    type="button"
                    className="text-button material-unavailable-link"
                    onClick={() => setSection('lotes')}
                  >
                    {unavailableLots.length > 3
                      ? `Ver todos os ${unavailableLots.length} lotes indisponíveis`
                      : 'Ver lotes e validades'}
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </section>
              )}
              {item.validado_em && (
                <p className="help-text">Contagem conferida em {dateLabel(item.validado_em)}.</p>
              )}
            </section>
          )}
          {section === 'lotes' && (
            <section aria-label="Lotes do material">
              {item.controla_lote && (
                <p className="help-text material-lot-availability">
                  Disponível para retirada:{' '}
                  <strong>
                    {availableLotBalance.toLocaleString('pt-BR')} {item.unidade}
                  </strong>
                </p>
              )}
              {itemLots.length ? (
                <>
                  <ul className="material-detail-list material-lot-list">
                    {visibleLots.map((lot) => (
                      <li
                        key={lot.id}
                        ref={lot.id === initialLotId ? selectedLot : undefined}
                        tabIndex={lot.id === initialLotId ? -1 : undefined}
                        aria-current={lot.id === initialLotId ? 'true' : undefined}
                      >
                        <div className="material-lot-heading">
                          <strong>Lote {lot.numero}</strong>
                          {lot.id === initialLotId && (
                            <span className="help-text">Selecionado</span>
                          )}
                        </div>
                        <dl className="material-lot-facts">
                          <div>
                            <dt>Validade</dt>
                            <dd>
                              {dateLabel(lot.validade)}
                              {lot.validade && (
                                <div className="help-text">
                                  {lotExpiryLabel(lot.validade, today)}
                                </div>
                              )}
                            </dd>
                          </div>
                          <div>
                            <dt>Quantidade</dt>
                            <dd>
                              {lot.saldo} {item.unidade}
                            </dd>
                          </div>
                          <div>
                            <dt>Situação</dt>
                            <dd>
                              <span
                                className={
                                  'tag ' +
                                  (lotExpiring(lot, today, expiryWindow)
                                    ? 'critico'
                                    : ['Vencido', 'Bloqueado'].includes(lotStatus(lot, today))
                                      ? 'zerado'
                                      : lotStatus(lot, today) === 'Disponível'
                                        ? 'normal'
                                        : 'indefinido')
                                }
                              >
                                {lotExpiring(lot, today, expiryWindow)
                                  ? 'A vencer'
                                  : lotStatus(lot, today)}
                              </span>
                            </dd>
                          </div>
                        </dl>
                        {canEdit && onChange && (
                          <details className="lot-block-action">
                            <summary>
                              {lot.bloqueado ? 'Desbloquear este lote' : 'Bloquear este lote'}
                            </summary>
                            <form
                              className="feature-actions"
                              onSubmit={(e) => {
                                e.preventDefault();
                                const form = e.currentTarget;
                                const value = String(new FormData(form).get('reason') || '');
                                void run(async () => {
                                  if (
                                    !(await confirmAction({
                                      title: lot.bloqueado ? 'Desbloquear lote?' : 'Bloquear lote?',
                                      description: `Lote ${lot.numero}: ${value}. O bloqueio impede saídas para consumo.`,
                                      confirmLabel: 'Confirmar',
                                      variant: 'danger',
                                    }))
                                  )
                                    return;
                                  const r = await supabase.rpc('bloquear_lote', {
                                    p_id: lot.id,
                                    p_bloqueado: !lot.bloqueado,
                                    p_motivo: value,
                                  });
                                  if (r.error) throw r.error;
                                  await onChange?.();
                                  notify('Situação do lote atualizada.', 'success');
                                });
                              }}
                            >
                              <input
                                name="reason"
                                aria-label={'Motivo para alterar lote ' + lot.numero}
                                placeholder="Motivo da alteração"
                                required
                                minLength={3}
                              />
                              <button className="secondary" disabled={busy}>
                                {lot.bloqueado ? 'Desbloquear' : 'Bloquear'}
                              </button>
                            </form>
                          </details>
                        )}
                      </li>
                    ))}
                  </ul>
                  <Pagination current={currentLotPage} total={lotPages} onChange={setLotPage} />
                </>
              ) : (
                <p className="material-detail-empty">
                  {item.controla_lote
                    ? 'Nenhum lote registrado para este material.'
                    : 'Este material não utiliza controle por lote.'}
                </p>
              )}
            </section>
          )}
          {section === 'historico' && (
            <section aria-label="Movimentações do material">
              <p className="help-text">
                Últimas movimentações deste material no histórico carregado.
              </p>
              {recent.length ? (
                <ul className="material-detail-list">
                  {recent.map((movement) => (
                    <li key={movement.id}>
                      <div className="material-detail-row">
                        <strong>{movementLabels[movement.tipo]}</strong>
                        <span>{dateLabel(movement.data_movimento || movement.criado_em)}</span>
                      </div>
                      <p>
                        {movement.quantidade} {item.unidade} —{' '}
                        {movement.setor || 'Setor não informado'}
                      </p>
                      {movement.documento && <p className="help-text">{movement.documento}</p>}
                      {movement.observacao && <p className="help-text">{movement.observacao}</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="material-detail-empty">
                  Nenhuma movimentação deste material no histórico carregado.
                </p>
              )}
              {onHistory && (
                <button type="button" className="text-button" onClick={() => onHistory(item)}>
                  Ver histórico do material
                </button>
              )}
            </section>
          )}
          {section === 'reposicao' && (
            <section aria-label="Reposições do material">
              <dl className="material-detail-facts">
                <div>
                  <dt>Total registrado</dt>
                  <dd>
                    {item.saldo} {item.unidade}
                  </dd>
                </div>
                <div>
                  <dt>Mínimo</dt>
                  <dd>
                    {item.estoque_minimo === null
                      ? 'Não definido'
                      : `${item.estoque_minimo} ${item.unidade}`}
                  </dd>
                </div>
              </dl>
              {item.ativo &&
                (usage ? (
                  <p className="help-text">
                    {usage.coverage === null
                      ? `Sem saídas nos últimos ${usage.days} dias.`
                      : `Média em ${usage.days} dias: ${usage.daily.toLocaleString('pt-BR')} ${item.unidade}/dia. Estoque estimado para mais ${usage.coverage.toLocaleString('pt-BR')} dias.`}
                  </p>
                ) : (
                  <p className="help-text" role="status">
                    {usageLoading
                      ? 'Consultando consumo…'
                      : 'Consumo e estimativa de duração do estoque indisponíveis.'}
                  </p>
                ))}
              <h3>Histórico de solicitações</h3>
              {loading ? (
                <p role="status">Consultando solicitações…</p>
              ) : failed ? (
                <p role="status">
                  Não foi possível carregar as solicitações. Feche e abra esta aba para tentar
                  novamente.
                </p>
              ) : requests.length ? (
                <ul className="material-detail-list">
                  {requests
                    .slice((currentRequestPage - 1) * 5, currentRequestPage * 5)
                    .map((request) => (
                      <li key={request.id}>
                        <div className="material-detail-row">
                          <strong>
                            {request.quantidade} {item.unidade}
                          </strong>
                          <span>
                            {request.quantidade_recebida === request.quantidade
                              ? 'Recebido'
                              : requestLabels[request.status] || request.status}
                          </span>
                        </div>
                        {Boolean(request.quantidade_recebida) && (
                          <p className="help-text">
                            {request.quantidade_recebida} de {request.quantidade} recebidos
                          </p>
                        )}
                        <p>{request.providencia}</p>
                        <p className="help-text">Prazo: {dateLabel(request.prazo)}</p>
                        {request.observacao && <p className="help-text">{request.observacao}</p>}
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="material-detail-empty">Nenhuma solicitação registrada.</p>
              )}
              {requestPages > 1 && (
                <Pagination
                  current={currentRequestPage}
                  total={requestPages}
                  onChange={setRequestPage}
                />
              )}
            </section>
          )}
        </>
      )}
      {showAdjustment && canEdit && item.ativo && (
        <div ref={adjustmentRegion} tabIndex={-1} role="region" aria-label="Ajuste e conferência">
          {adjustment}
        </div>
      )}
      {(showAdjustment ||
        (section === 'resumo' && (canEdit || (item.ativo && onMovement))) ||
        (section === 'reposicao' && onRequest && item.ativo)) && (
        <fieldset
          className="material-detail-actions"
          disabled={editingCode || busy}
          aria-label="Ações do material"
        >
          <div className="material-detail-stock-actions" role="group" aria-label="Ações de estoque">
            {!showAdjustment && section === 'resumo' && item.ativo && onMovement && (
              <>
                <button type="button" className="primary" onClick={() => onMovement('entrada')}>
                  <Plus size={18} aria-hidden="true" />
                  Receber material
                </button>
                <button type="button" className="secondary" onClick={() => onMovement('saida')}>
                  <ArrowUpRight size={18} aria-hidden="true" />
                  Retirar material
                </button>
              </>
            )}
            {(showAdjustment || section === 'resumo') && canEdit && item.ativo && adjustment && (
              <button
                type="button"
                className="text-button material-detail-correct"
                onClick={async () => {
                  if (!showAdjustment && editingCode && !(await stopCodeEditing(false))) return;
                  if (showAdjustment) void leaveAdjustment(false);
                  else {
                    if (canInitialize) onInitialCount?.();
                    setShowAdjustment(true);
                  }
                }}
              >
                <ClipboardCheck size={18} aria-hidden="true" />
                {showAdjustment
                  ? 'Voltar aos detalhes'
                  : canInitialize
                    ? 'Registrar contagem inicial'
                    : !item.controla_lote && item.saldo > 0
                      ? 'Cadastrar lotes do estoque existente'
                      : 'Corrigir saldo'}
              </button>
            )}
          </div>
          <div
            className="material-detail-admin-actions"
            role="group"
            aria-label="Ações de cadastro"
          >
            {!showAdjustment && section === 'resumo' && canEdit && (
              <button type="button" className="text-button" onClick={() => onEdit(item)}>
                <Pencil size={17} aria-hidden="true" /> Editar cadastro
              </button>
            )}
            {!showAdjustment && section === 'resumo' && canEdit && item.ativo && onRemove && (
              <button
                type="button"
                className="text-button material-detail-deactivate"
                onClick={() => onRemove(item)}
              >
                Desativar material
              </button>
            )}
          </div>
          {!showAdjustment && section === 'reposicao' && onRequest && item.ativo && (
            <button type="button" className="secondary" onClick={() => onRequest(item)}>
              <Plus size={17} aria-hidden="true" /> Registrar pedido de reposição
            </button>
          )}
        </fieldset>
      )}
    </dialog>
  );
}
