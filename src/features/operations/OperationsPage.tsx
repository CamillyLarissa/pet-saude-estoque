import { SearchableSelect } from '../../components/SearchableSelect';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Item, Lot } from '../../domain/types';
import { supabase } from '../../lib/client';
import { useActionDialog } from '../../components/ActionDialogProvider';
export function OperationsPage({
  items,
  lots,
  canEdit,
  onChange,
  initialType = 'entrada',
}: {
  items: Item[];
  lots: Lot[];
  canEdit: boolean;
  onChange: () => Promise<void>;
  initialType?: 'entrada' | 'saida';
}) {
  const { notify, confirmAction } = useActionDialog();
  const [itemId, setItemId] = useState(''),
    [type, setType] = useState<string>(initialType),
    [qty, setQty] = useState(1),
    [sector, setSector] = useState(''),
    [reason, setReason] = useState(''),
    [note, setNote] = useState(''),
    [date, setDate] = useState(new Date().toLocaleDateString('sv-SE')),
    [number, setNumber] = useState(''),
    [expiry, setExpiry] = useState(''),
    [lotId, setLotId] = useState(''),
    [code, setCode] = useState(''),
    [control, setControl] = useState(false),
    [busy, setBusy] = useState(false),
    [requestId, setRequestId] = useState(() => crypto.randomUUID());
  useEffect(() => {
    setType(initialType);
    setRequestId(crypto.randomUUID());
  }, [initialType]);
  const item = items.find((i) => i.id === itemId);
  const positive = type === 'entrada' || type === 'ajuste_positivo';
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
          description: `${type}: ${qty} ${item.unidade} de ${item.nome}. ${reason || 'Movimentação regular'}. O histórico não poderá ser apagado.`,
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
      notify('Operação registrada de forma transacional.', 'success');
    });
  };
  return (
    <div className="feature-stack">
      {canEdit && items.some((i) => !i.ativo) && (
        <section className="panel">
          <h2>Materiais desativados</h2>
          {items
            .filter((i) => !i.ativo)
            .map((i) => (
              <div className="recipient-row" key={i.id}>
                <span>{i.nome}</span>
                <button
                  className="secondary"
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
                  Reativar material
                </button>
              </div>
            ))}
        </section>
      )}

      <section className="panel">
        <h2>Operações e ajustes por lote</h2>
        <p className="muted">
          Saídas usam primeiro o lote válido com menor validade (FEFO). Lotes vencidos ou bloqueados
          só podem ter baixa por ajuste justificado. Quantidades são sempre positivas.
        </p>
        <form className="feature-form" onSubmit={submit}>
          <label>
            Material
            <SearchableSelect
              required
              value={itemId}
              onChange={(e) => {
                setItemId(e.target.value);
                const i = items.find((i) => i.id === e.target.value);
                setCode(i?.codigo || '');
                setControl(Boolean(i?.controla_lote));
                setLotId('');
                setRequestId(crypto.randomUUID());
              }}
            >
              <option value="">Selecione</option>
              {items
                .filter((i) => i.ativo)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.codigo ? i.codigo + ' · ' : ''}
                    {i.nome} — saldo {i.saldo} {i.unidade}
                  </option>
                ))}
            </SearchableSelect>
          </label>
          <label>
            Operação
            <SearchableSelect
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setRequestId(crypto.randomUUID());
              }}
            >
              <option value="entrada">Entrada</option>
              <option value="saida">Saída</option>
              {canEdit && (
                <>
                  <option value="ajuste_positivo">Ajuste positivo</option>
                  <option value="ajuste_negativo">Ajuste negativo</option>
                </>
              )}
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
            Setor {type === 'saida' ? '(obrigatório)' : ''}
            <input
              list="catalog-setor"
              aria-describedby="operation-sector-help"
              required={type === 'saida'}
              maxLength={120}
              value={sector}
              onChange={(e) => {
                setSector(e.target.value);
                setRequestId(crypto.randomUUID());
              }}
            />
            <span id="operation-sector-help" className="help-text">
              Informe o local da UBS que recebe ou utiliza o material, como Sala de vacina. Nas
              saídas, o setor é obrigatório para identificar o destino e acompanhar o consumo.
            </span>
          </label>
          <label>
            Documento / motivo {type.startsWith('ajuste') ? '(obrigatório)' : ''}
            <input
              required={type.startsWith('ajuste')}
              minLength={type.startsWith('ajuste') ? 3 : undefined}
              maxLength={1000}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setRequestId(crypto.randomUUID());
              }}
            />
          </label>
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
                  <option value="">Seleção automática FEFO</option>
                  {lots
                    .filter((l) => l.insumo_id === item.id && l.saldo > 0)
                    .map((l) => (
                      <option value={l.id} key={l.id}>
                        {l.numero} · {l.validade} · saldo {l.saldo}
                        {l.bloqueado ? ' · bloqueado' : ''}
                      </option>
                    ))}
                </SearchableSelect>
              </label>
            ))}
          <button className="primary" disabled={busy || !item}>
            Revisar e registrar
          </button>
        </form>
      </section>
      {canEdit && item && (
        <section className="panel">
          <h2>Identificação e controle do material</h2>
          <p className="muted">
            Ativar controle por lote exige saldo conciliado. Não são gerados lotes ou saldos
            fictícios.
          </p>
          <form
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
                onChange={(e) => setControl(e.target.checked)}
              />{' '}
              Exigir lote e validade nas entradas e rastrear as saídas
            </label>
            <button className="secondary" disabled={busy}>
              Salvar identificação
            </button>
          </form>
        </section>
      )}
      {canEdit && item && (
        <section className="panel">
          <h2>Conferência física do saldo</h2>
          <p>
            Saldo registrado: {item.saldo} {item.unidade}. Se houver divergência, registre primeiro
            um ajuste justificado.
          </p>
          <form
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
        </section>
      )}
      <section className="panel">
        <h2>Lotes e validades</h2>
        <div className="notification-list">
          {lots.map((l) => (
            <article className="notification-card" key={l.id}>
              <strong>
                {items.find((i) => i.id === l.insumo_id)?.nome} · Lote {l.numero}
              </strong>
              <p>
                Validade: {l.validade || 'não informada'} · Saldo: {l.saldo} ·{' '}
                {l.bloqueado ? 'Bloqueado' : 'Não bloqueado'}
              </p>
              {canEdit && (
                <form
                  className="feature-actions"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const value = String(new FormData(form).get('reason') || '');
                    void run(async () => {
                      if (
                        !(await confirmAction({
                          title: l.bloqueado ? 'Desbloquear lote?' : 'Bloquear lote?',
                          description: `Lote ${l.numero}: ${value}. O bloqueio impede saídas para consumo.`,
                          confirmLabel: 'Confirmar',
                          variant: 'danger',
                        }))
                      )
                        return;
                      const r = await supabase.rpc('bloquear_lote', {
                        p_id: l.id,
                        p_bloqueado: !l.bloqueado,
                        p_motivo: value,
                      });
                      if (r.error) throw r.error;
                      notify('Situação do lote atualizada.', 'success');
                    });
                  }}
                >
                  <input
                    name="reason"
                    aria-label={'Motivo para alterar lote ' + l.numero}
                    placeholder="Motivo da alteração"
                    required
                    minLength={3}
                  />
                  <button className="secondary" disabled={busy}>
                    {l.bloqueado ? 'Desbloquear' : 'Bloquear'}
                  </button>
                </form>
              )}
            </article>
          ))}
        </div>
        {!lots.length && (
          <p>
            Nenhum lote registrado. Habilite o controle em um material conciliado e registre uma
            entrada.
          </p>
        )}
      </section>
    </div>
  );
}
