import { usePagedList, usePageSize } from '../../lib/usePageSize';
import { Pagination } from '../../components/Pagination';
import { SearchableSelect } from '../../components/SearchableSelect';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Item, Lot } from '../../domain/types';
import { lotExpiring, lotExpiryLabel, lotStatus, todayInFortaleza } from '../../domain/dates';
import { supabase } from '../../lib/client';
import { useActionDialog } from '../../components/ActionDialogProvider';

export function OperationsPage({
  items,
  lots,
  canEdit,
  onChange,
  adjustmentItem,
  initialCount = false,
  expiryWindow = 30,
  lotSearch = '',
  onClearLotSearch,
  initialLotFilter = 'all',
  showInactive = false,
  onInspect,
}: {
  items: Item[];
  lots: Lot[];
  canEdit: boolean;
  onChange: () => Promise<void>;
  adjustmentItem?: Item;
  initialCount?: boolean;
  expiryWindow?: number;
  lotSearch?: string;
  onClearLotSearch?: () => void;
  initialLotFilter?: 'all' | 'expiring' | 'expired';
  showInactive?: boolean;
  onInspect?: (item: Item, lotId: string) => void;
}) {
  const { notify, confirmAction } = useActionDialog();
  const [type, setType] = useState(initialCount ? 'ajuste_positivo' : 'ajuste_negativo'),
    [qty, setQty] = useState(1),
    [sector, setSector] = useState(''),
    [reason, setReason] = useState(initialCount ? 'Contagem inicial' : ''),
    [note, setNote] = useState(''),
    [date, setDate] = useState(() => todayInFortaleza()),
    [number, setNumber] = useState(''),
    [expiry, setExpiry] = useState(''),
    [lotId, setLotId] = useState(''),
    [code, setCode] = useState(adjustmentItem?.codigo || ''),
    [control, setControl] = useState(Boolean(adjustmentItem?.controla_lote)),
    [busy, setBusy] = useState(false),
    [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [lotFilter, setLotFilter] = useState(initialLotFilter);
  const [lotPage, setLotPage] = useState(1);
  useEffect(() => setLotPage(1), [lotSearch]);
  const [reconcileRows, setReconcileRows] = useState(1);
  const today = todayInFortaleza();
  const expired = (lot: Lot) => Boolean(lot.validade && lot.validade < today);
  const normalize = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const filteredLots = lots
    .filter(
      (lot) =>
        normalize(
          `${items.find((i) => i.id === lot.insumo_id)?.nome || ''} ${lot.numero}`,
        ).includes(normalize(lotSearch.trim())) &&
        (lotFilter === 'all' ||
          (lotFilter === 'expired' ? expired(lot) : lotExpiring(lot, today, expiryWindow))),
    )
    .sort((a, b) => (a.validade || '9999').localeCompare(b.validade || '9999'));
  const hasTrackedMaterials = items.some((item) => item.ativo && item.controla_lote);
  const lotPageSize = usePageSize(2, 1);
  const lotPages = Math.max(1, Math.ceil(filteredLots.length / lotPageSize));
  const currentLotPage = Math.min(lotPage, lotPages);
  const operationName =
    type === 'ajuste_positivo' ? 'Aumento de saldo por ajuste' : 'Redução de saldo por ajuste';
  const formatDate = (value: string | null) =>
    value ? value.split('-').reverse().join('/') : 'Não informada';
  const item = adjustmentItem;
  const inactive = usePagedList(showInactive ? items.filter((item) => !item.ativo) : [], 5, 5);
  const positive = type === 'ajuste_positivo';
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      await onChange();
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!item) return;
    void run(async () => {
      if (
        !(await confirmAction({
          title: 'Confirmar operação de estoque?',
          description: `${operationName}: ${qty} ${item.unidade} de ${item.nome}. ${reason || 'Movimentação regular'}. O histórico não poderá ser apagado.`,
          confirmLabel: 'Registrar operação',
          variant: positive ? 'warning' : 'danger',
        }))
      )
        return;
      const r = await supabase.rpc('registrar_operacao', {
        p_request_id: requestId,
        p_insumo_id: item.id,
        p_tipo: type,
        p_quantidade: qty,
        p_setor: sector,
        p_documento: reason,
        p_observacao: note,
        p_data: date,
        p_lote_numero: item.controla_lote && positive ? number : null,
        p_validade: item.controla_lote && positive ? expiry : null,
        p_lote_id: !positive && lotId ? lotId : null,
      });
      if (r.error) throw r.error;
      setRequestId(crypto.randomUUID());
      setReason('');
      setNote('');
      notify('Movimentação registrada no histórico.', 'success');
    });
  };
  return (
    <div className="feature-stack lot-workspace">
      {showInactive && canEdit && (
        <section className="panel" aria-labelledby="inactive-materials-title">
          <h2 id="inactive-materials-title">Materiais desativados</h2>
          {inactive.items.length === 0 && (
            <p className="empty-state">Nenhum material desativado.</p>
          )}
          {inactive.items.map((i) => (
            <div className="recipient-row" key={i.id}>
              <span>{i.nome}</span>
              <button
                className="secondary"
                aria-label={`Reativar ${i.nome}`}
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    if (
                      !(await confirmAction({
                        title: 'Reativar material?',
                        description: `${i.nome} voltará ao cadastro ativo. Será necessário registrar uma nova conferência física do saldo.`,
                        confirmLabel: 'Reativar',
                      }))
                    )
                      return;
                    const r = await supabase.rpc('reativar_insumo', { p_id: i.id });
                    if (r.error) throw r.error;
                    notify(
                      'Material reativado. Confira o saldo antes do uso operacional.',
                      'success',
                    );
                  })
                }
              >
                Reativar
              </button>
            </div>
          ))}
          <Pagination {...inactive.pagination} />
        </section>
      )}

      {canEdit && item?.ativo && (
        <section className="panel lot-operation">
          <h2>Corrigir saldo</h2>
          <p className="muted">
            Corrija diferenças na contagem, perdas ou descarte. O motivo fica no histórico.
          </p>
          <form aria-busy={busy} className="feature-form lot-operation-form" onSubmit={submit}>
            <label>
              O que você deseja registrar?
              <SearchableSelect
                value={type}
                onChange={(e) => {
                  setType(e.target.value);
                  setLotId('');
                  setRequestId(crypto.randomUUID());
                }}
              >
                <option value="ajuste_negativo">Reduzir o saldo (perda ou descarte)</option>
                <option value="ajuste_positivo">Aumentar o saldo contado</option>
              </SearchableSelect>
            </label>
            <div className="form-grid">
              <label>
                Quantidade ({item?.unidade || 'unidade do item'})
                <input
                  type="number"
                  required
                  min={1}
                  step={1}
                  value={qty}
                  onChange={(e) => {
                    setQty(Number(e.target.value));
                    setRequestId(crypto.randomUUID());
                  }}
                />
              </label>
              <label>
                Data do movimento
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setRequestId(crypto.randomUUID());
                  }}
                />
              </label>
            </div>
            <label>
              Setor (opcional)
              <input
                list="catalog-setor"
                aria-describedby="operation-sector-help"
                maxLength={120}
                value={sector}
                onChange={(e) => {
                  setSector(e.target.value);
                  setRequestId(crypto.randomUUID());
                }}
              />
              <span id="operation-sector-help" className="help-text">
                Ex.: Sala de vacina.
              </span>
            </label>
            <label>
              Motivo do ajuste (obrigatório)
              <input
                required
                minLength={3}
                maxLength={1000}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setRequestId(crypto.randomUUID());
                }}
              />
            </label>
            <details className="operation-note">
              <summary>Adicionar observação (opcional)</summary>
              <label>
                Observação
                <textarea
                  maxLength={1000}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    setRequestId(crypto.randomUUID());
                  }}
                />
              </label>
            </details>
            {item?.controla_lote &&
              (positive ? (
                <div className="form-grid">
                  <label>
                    Número do lote
                    <input
                      required
                      maxLength={120}
                      value={number}
                      onChange={(e) => {
                        setNumber(e.target.value);
                        setRequestId(crypto.randomUUID());
                      }}
                    />
                  </label>
                  <label>
                    Validade
                    <input
                      required
                      type="date"
                      value={expiry}
                      onChange={(e) => {
                        setExpiry(e.target.value);
                        setRequestId(crypto.randomUUID());
                      }}
                    />
                  </label>
                </div>
              ) : (
                <label>
                  Lote
                  <SearchableSelect
                    value={lotId}
                    onChange={(e) => {
                      setLotId(e.target.value);
                      setRequestId(crypto.randomUUID());
                    }}
                  >
                    <option value="">Automático: lote disponível que vence primeiro</option>
                    {lots
                      .filter((l) => l.insumo_id === item.id && l.saldo > 0)
                      .map((l) => (
                        <option value={l.id} key={l.id}>
                          Lote {l.numero} — vence em {formatDate(l.validade)} — {l.saldo}{' '}
                          {item.unidade}
                          {l.bloqueado ? ' (bloqueado)' : expired(l) ? ' (vencido)' : ''}
                        </option>
                      ))}
                  </SearchableSelect>
                </label>
              ))}
            {item?.controla_lote && !positive && (
              <p className="help-text">
                Para dar baixa em um lote vencido ou bloqueado, escolha o lote e informe o motivo do
                descarte.
              </p>
            )}
            <button className="primary" disabled={busy || !item}>
              {busy ? 'Registrando…' : 'Revisar ajuste'}
            </button>
          </form>
        </section>
      )}
      {canEdit && item?.ativo && !item.controla_lote && item.saldo > 0 && (
        <details key={item.id} className="panel lot-admin">
          <summary>Vincular saldo existente aos lotes</summary>
          <p>
            Confira as embalagens. A soma dos lotes deve ser igual a {item.saldo} {item.unidade}, o
            saldo atual de {item.nome}.
          </p>
          <form
            aria-busy={busy}
            className="feature-form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const expiries = data.getAll('validade');
              const quantities = data.getAll('quantidade');
              const verifiedLots = data.getAll('numero').map((number, index) => ({
                numero: String(number).trim(),
                validade: String(expiries[index]),
                quantidade: Number(quantities[index]),
              }));
              if (
                verifiedLots.some((lot) => !lot.numero) ||
                verifiedLots.reduce((total, lot) => total + lot.quantidade, 0) !== item.saldo
              ) {
                notify(
                  'Preencha os números dos lotes e confira se a soma corresponde ao saldo atual.',
                );
                return;
              }
              void run(async () => {
                if (
                  !(await confirmAction({
                    title: 'Ativar o controle por lote?',
                    description: `O saldo de ${item.saldo} ${item.unidade} será distribuído pelos lotes conferidos.`,
                    confirmLabel: 'Vincular lotes',
                  }))
                )
                  return;
                const result = await supabase.rpc('conciliar_lotes', {
                  p_insumo_id: item.id,
                  p_lotes: verifiedLots,
                });
                if (result.error) throw new Error(result.error.message);
                setControl(true);
                setReconcileRows(1);
                notify('Lotes vinculados. O controle por lote está ativo.', 'success');
              });
            }}
          >
            {Array.from({ length: reconcileRows }, (_, index) => (
              <fieldset key={index} className="form-grid" disabled={busy}>
                <legend>Lote {index + 1}</legend>
                <label>
                  Número
                  <input name="numero" required maxLength={120} />
                </label>
                <label>
                  Validade
                  <input name="validade" required type="date" />
                </label>
                <label>
                  Quantidade
                  <input name="quantidade" required type="number" min={1} step={1} />
                </label>
              </fieldset>
            ))}
            <div className="feature-actions">
              <button
                type="button"
                className="secondary"
                disabled={busy || reconcileRows >= 200}
                onClick={() => setReconcileRows(reconcileRows + 1)}
              >
                Adicionar outro lote
              </button>
              {reconcileRows > 1 && (
                <button
                  type="button"
                  className="text-button"
                  disabled={busy}
                  onClick={() => setReconcileRows(reconcileRows - 1)}
                >
                  Remover último lote
                </button>
              )}
              <button className="primary" disabled={busy}>
                Conferir e vincular lotes
              </button>
            </div>
          </form>
        </details>
      )}
      {canEdit && item?.ativo && (
        <details className="panel lot-admin">
          <summary>Configurar código e controle por lote</summary>
          <p className="muted">
            Ativar controle por lote exige saldo conciliado. Não são gerados lotes ou saldos
            fictícios.
          </p>
          <form
            aria-busy={busy}
            className="feature-form"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                if (
                  !(await confirmAction({
                    title: 'Alterar controle do material?',
                    description:
                      'Confira o código e se este material exige lote e validade. A configuração será auditada.',
                    confirmLabel: 'Salvar identificação',
                  }))
                )
                  return;
                const r = await supabase.rpc('configurar_insumo', {
                  p_id: item.id,
                  p_codigo: code,
                  p_controla_lote: control,
                });
                if (r.error) throw r.error;
                notify('Configuração do material salva.', 'success');
              });
            }}
          >
            <label>
              Código da planilha
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Preencha o código validado pela UBS"
              />
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={control}
                disabled={!item.controla_lote && item.saldo > 0}
                onChange={(e) => setControl(e.target.checked)}
              />{' '}
              Exigir lote e validade nas entradas e rastrear as saídas
            </label>
            <button className="secondary" disabled={busy}>
              Salvar identificação
            </button>
          </form>
        </details>
      )}
      {canEdit && item?.ativo && (
        <details className="panel lot-admin">
          <summary>Confirmar contagem física do material</summary>
          <p>
            Saldo registrado: {item.saldo} {item.unidade}. Se houver divergência, registre primeiro
            um ajuste justificado.
          </p>
          <form
            aria-busy={busy}
            className="feature-actions"
            onSubmit={(e) => {
              e.preventDefault();
              const reason = String(new FormData(e.currentTarget).get('reason') || '');
              void run(async () => {
                if (
                  !(await confirmAction({
                    title: 'Registrar conferência física?',
                    description: `Você confirma que a contagem física de ${item.nome} corresponde a ${item.saldo} ${item.unidade}? ${reason}`,
                    confirmLabel: 'Confirmar contagem conferida',
                  }))
                )
                  return;
                const r = await supabase.rpc('validar_contagem', {
                  p_id: item.id,
                  p_motivo: reason,
                });
                if (r.error) throw r.error;
                notify('Conferência física registrada com autor e data.', 'success');
              });
            }}
          >
            <input
              name="reason"
              required
              minLength={3}
              placeholder="Como foi realizada a conferência"
              aria-label="Registro da conferência física"
            />
            <button className="secondary" disabled={busy}>
              Registrar conferência
            </button>
          </form>
        </details>
      )}
      {!item && !showInactive && (
        <section className="panel lot-consultation" aria-label="Lista de lotes">
          {lots.length > 0 && (
            <>
              <div className="lot-consultation-controls">
                <div
                  className="desk-filters filter-options lot-filters"
                  role="group"
                  aria-label="Filtrar lotes"
                >
                  {(
                    [
                      ['all', 'Todos'],
                      ['expiring', 'A vencer'],
                      ['expired', 'Vencidos'],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={lotFilter === value}
                      onClick={() => {
                        setLotFilter(value);
                        setLotPage(1);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="help-text" role="status">
                {filteredLots.length}{' '}
                {filteredLots.length === 1 ? 'lote encontrado' : 'lotes encontrados'}. Ordem: os que
                vencem primeiro.
              </p>
            </>
          )}
          {filteredLots.length > 0 && (
            <div className="table-wrap lot-consultation-table">
              <table role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    {['Material', 'Código', 'Lote', 'Validade', 'Saldo', 'Situação'].map(
                      (label) => (
                        <th key={label} scope="col">
                          {label}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {filteredLots
                    .slice((currentLotPage - 1) * lotPageSize, currentLotPage * lotPageSize)
                    .map((lot) => {
                      const material = items.find((item) => item.id === lot.insumo_id);
                      const status = lotStatus(lot, today);
                      const expiring = lotExpiring(lot, today, expiryWindow);
                      return (
                        <tr role="row" key={lot.id}>
                          <td role="cell" data-label="Material">
                            {material?.nome ?? 'Material indisponível'}
                          </td>
                          <td role="cell" data-label="Código">
                            {material?.codigo || '—'}
                          </td>
                          <td role="cell" data-label="Lote">
                            {material && onInspect ? (
                              <button
                                type="button"
                                className="material-name-link"
                                onClick={() => onInspect(material, lot.id)}
                                aria-label={'Ver lote ' + lot.numero + ' de ' + material.nome}
                              >
                                {lot.numero}
                              </button>
                            ) : (
                              lot.numero
                            )}
                          </td>
                          <td role="cell" data-label="Validade">
                            {formatDate(lot.validade)}
                            {lot.validade && (
                              <div className="help-text">{lotExpiryLabel(lot.validade, today)}</div>
                            )}
                          </td>
                          <td role="cell" data-label="Saldo">
                            {lot.saldo} {material?.unidade}
                          </td>
                          <td role="cell" data-label="Situação">
                            <span
                              className={
                                'tag ' +
                                (status === 'Vencido' || status === 'Bloqueado'
                                  ? 'zerado'
                                  : expiring
                                    ? 'critico'
                                    : status === 'Disponível'
                                      ? 'normal'
                                      : 'indefinido')
                              }
                            >
                              {expiring ? 'A vencer' : status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
          {!filteredLots.length && (
            <div className="lot-empty">
              <h3>
                {lots.length ? 'Nenhum lote corresponde ao filtro' : 'Nenhum lote cadastrado'}
              </h3>
              <p>
                {lots.length
                  ? 'Tente outro nome ou selecione Todos.'
                  : hasTrackedMaterials
                    ? 'Registre a entrada de um material com controle por lote para informar o número e a validade da embalagem.'
                    : 'Os materiais desta unidade ainda não usam controle por lote. Eles podem ter saldo registrado diretamente no estoque.'}
              </p>
              {lots.length ? (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    onClearLotSearch?.();
                    setLotFilter('all');
                    setLotPage(1);
                  }}
                >
                  Limpar filtros
                </button>
              ) : (
                <p>
                  {hasTrackedMaterials
                    ? 'Use Registrar movimentação na barra superior para receber um lote.'
                    : 'Para ativar o controle, abra o material em Materiais e escolha Corrigir saldo.'}
                </p>
              )}
            </div>
          )}
          {lotPages > 1 && (
            <Pagination current={currentLotPage} total={lotPages} onChange={setLotPage} />
          )}
        </section>
      )}
    </div>
  );
}
