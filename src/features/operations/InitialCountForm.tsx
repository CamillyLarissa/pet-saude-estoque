import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { Item } from '../../domain/types';
import { useActionDialog } from '../../components/ActionDialogProvider';
import { supabase } from '../../lib/client';
import { userMessage } from '../../lib/userMessage';
export function InitialCountForm({
  item,
  onChange,
}: {
  item: Item;
  onChange: () => Promise<void>;
}) {
  const { notify, confirmAction } = useActionDialog();
  const [quantity, setQuantity] = useState(''),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [completed, setCompleted] = useState(false);
  const [request, setRequest] = useState(() => crypto.randomUUID());
  const [lots, setLots] = useState([{ numero: '', validade: '', quantidade: '' }]);
  const amount = Number(quantity);
  const total = lots.reduce((sum, lot) => sum + (Number(lot.quantidade) || 0), 0);
  const changed = () => setRequest(crypto.randomUUID());
  if (completed)
    return (
      <section className="panel" data-initial-count-complete>
        <h2>Contagem inicial registrada</h2>
        <p role="status">
          A quantidade conferida foi registrada no histórico. Para diferenças futuras, utilize
          Corrigir saldo.
        </p>
      </section>
    );
  return (
    <section className="panel">
      <h2>Registrar contagem inicial</h2>
      <p>
        Conte o material que já existe na unidade. Esta é a quantidade total encontrada, e não uma
        nova entrega. A contagem só pode ser registrada uma vez, antes das movimentações.
      </p>
      <form
        className="feature-form"
        aria-busy={busy}
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || !Number.isInteger(amount) || amount < 0 || quantity === '') return;
          if (
            !(await confirmAction({
              title: 'Confirmar a contagem inicial?',
              description: `Serão registrados ${amount} ${item.unidade} de ${item.nome}. Esta quantidade ficará no histórico como contagem física, não como recebimento.`,
              confirmLabel: 'Registrar contagem inicial',
            }))
          )
            return;
          setBusy(true);
          try {
            const result = await supabase.rpc('registrar_contagem_inicial', {
              p_insumo: item.id,
              p_request: request,
              p_quantidade: amount,
              p_lotes:
                item.controla_lote && amount > 0
                  ? lots.map((lot) => ({ ...lot, quantidade: Number(lot.quantidade) }))
                  : [],
              p_motivo: reason,
            });
            if (result.error) throw result.error;
            setCompleted(true);
            notify('Contagem inicial registrada com autor, data e lotes conferidos.', 'success');
            await onChange();
          } catch (error) {
            notify(userMessage(error));
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <label>
            Quantidade total contada ({item.unidade})
            <input
              autoFocus
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              required
              value={quantity}
              onChange={(event) => {
                setQuantity(event.target.value);
                changed();
              }}
            />
            <span className="help-text">
              Use zero se não houver material. Informe embalagens inteiras na unidade cadastrada.
            </span>
          </label>
          {item.controla_lote && amount > 0 && (
            <>
              <p className="help-text">
                Confira cada embalagem e distribua o total entre os lotes. Lotes vencidos permanecem
                registrados, mas ficam indisponíveis para retirada.
              </p>
              {lots.map((lot, index) => (
                <fieldset className="form-grid" key={index}>
                  <legend>Lote {index + 1}</legend>
                  <label>
                    Número do lote
                    <input
                      required
                      maxLength={120}
                      value={lot.numero}
                      onChange={(event) => {
                        setLots((rows) =>
                          rows.map((value, i) =>
                            i === index ? { ...value, numero: event.target.value } : value,
                          ),
                        );
                        changed();
                      }}
                    />
                  </label>
                  <label>
                    Validade
                    <input
                      type="date"
                      required
                      value={lot.validade}
                      onChange={(event) => {
                        setLots((rows) =>
                          rows.map((value, i) =>
                            i === index ? { ...value, validade: event.target.value } : value,
                          ),
                        );
                        changed();
                      }}
                    />
                  </label>
                  <label>
                    Quantidade neste lote
                    <input
                      type="number"
                      required
                      min={1}
                      step={1}
                      inputMode="numeric"
                      value={lot.quantidade}
                      onChange={(event) => {
                        setLots((rows) =>
                          rows.map((value, i) =>
                            i === index ? { ...value, quantidade: event.target.value } : value,
                          ),
                        );
                        changed();
                      }}
                    />
                  </label>
                  {lots.length > 1 && (
                    <button
                      type="button"
                      className="text-button"
                      aria-label={`Remover lote ${index + 1}`}
                      onClick={() => {
                        setLots((rows) => rows.filter((_, i) => i !== index));
                        changed();
                      }}
                    >
                      <X size={18} /> Remover lote
                    </button>
                  )}
                </fieldset>
              ))}
              <p className="help-text" role="status">
                Distribuído: {total} de {amount} {item.unidade}.{' '}
                {total > amount
                  ? 'O total dos lotes ultrapassa a contagem.'
                  : `Faltam distribuir ${amount - total} ${item.unidade}.`}
              </p>
              <button
                type="button"
                className="secondary"
                disabled={lots.length >= 200}
                onClick={() => {
                  setLots((rows) => [...rows, { numero: '', validade: '', quantidade: '' }]);
                  changed();
                }}
              >
                <Plus size={18} /> Adicionar lote
              </button>
            </>
          )}
          <label>
            Como foi feita a conferência?
            <textarea
              required
              minLength={3}
              maxLength={1000}
              rows={3}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                changed();
              }}
              placeholder="Ex.: Contagem das embalagens no armário de materiais."
            />
          </label>
        </fieldset>
        <button
          className="primary"
          disabled={
            busy || quantity === '' || (item.controla_lote && amount > 0 && total !== amount)
          }
        >
          {busy ? 'Registrando…' : 'Registrar contagem inicial'}
        </button>
      </form>
    </section>
  );
}
