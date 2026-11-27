import { userMessage } from '../../lib/userMessage';
import { usePageSize } from '../../lib/usePageSize';
import { Pagination } from '../../components/Pagination';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/client';
import { useActionDialog } from '../../components/ActionDialogProvider';
export type CatalogOption = {
  id: string;
  tipo: string;
  valor: string;
  ativo: boolean;
  validado: boolean;
};
export function CatalogSettings() {
  const { notify, confirmAction } = useActionDialog();
  const [options, setOptions] = useState<CatalogOption[]>([]),
    [type, setType] = useState('setor'),
    [value, setValue] = useState(''),
    [busy, setBusy] = useState(false),
    [page, setPage] = useState(1);
  const load = useCallback(async () => {
    const r = await supabase.from('catalogo_opcoes').select('*').order('tipo').order('valor');
    if (r.error) notify(userMessage(r.error));
    else setOptions(r.data || []);
  }, [notify]);
  useEffect(() => {
    void load();
  }, [load]);
  const save = async (o: Omit<CatalogOption, 'id'> & { id: string | null }) => {
    if (busy) return;
    if (
      !(await confirmAction({
        title: 'Atualizar lista de configuração?',
        description: `${o.tipo}: ${o.valor}. ${o.validado ? 'Você confirma a validação desta opção com a UBS.' : 'Opção pendente de validação institucional.'}`,
        confirmLabel: 'Salvar opção',
      }))
    )
      return;
    setBusy(true);
    try {
      const r = await supabase.rpc('salvar_opcao', {
        p_id: o.id,
        p_tipo: o.tipo,
        p_valor: o.valor,
        p_ativo: o.ativo,
        p_validado: o.validado,
      });
      if (r.error) throw r.error;
      await load();
      setValue('');
      notify('Lista atualizada.', 'success');
    } catch (e) {
      notify(userMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const lists: Record<
    string,
    { label: string; singular: string; field: string; description: string; example: string }
  > = {
    setor: {
      label: 'Setores',
      singular: 'setor',
      field: 'Novo setor',
      description: 'Onde o material será utilizado. O setor identifica o destino de uma retirada.',
      example: 'Sala de vacina',
    },
    categoria: {
      label: 'Categorias',
      singular: 'categoria',
      field: 'Nova categoria',
      description: 'Agrupa materiais semelhantes para facilitar a busca e os relatórios.',
      example: 'Curativo',
    },
    unidade: {
      label: 'Unidades',
      singular: 'unidade',
      field: 'Nova unidade',
      description:
        'Como o material é contado. Use a mesma unidade nas entradas e saídas; o sistema não converte embalagens.',
      example: 'caixa',
    },
  };
  const selected = lists[type];
  const selectedOptions = options.filter((option) => option.tipo === type);
  const catalogPageSize = usePageSize();
  const pages = Math.max(1, Math.ceil(selectedOptions.length / catalogPageSize));
  const currentPage = Math.min(page, pages);
  return (
    <section className="panel catalog-settings" aria-label="Opções de cadastro">
      <div
        className="desk-filters catalog-tabs"
        role="group"
        aria-label="Escolher lista de cadastro"
      >
        {Object.entries(lists).map(([key, list]) => (
          <button
            key={key}
            type="button"
            disabled={busy}
            aria-pressed={type === key}
            onClick={() => {
              setType(key);
              setPage(1);
            }}
          >
            {list.label}
          </button>
        ))}
      </div>
      <p className="catalog-explanation" id="catalog-explanation">
        {selected.description}{' '}
        <span>
          Exemplo: <strong>{selected.example}</strong>.
        </span>
      </p>
      <form
        className="catalog-add-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save({ id: null, tipo: type, valor: value.trim(), ativo: true, validado: false });
        }}
      >
        <label>
          {selected.field}
          <input
            required
            maxLength={120}
            value={value}
            placeholder={`Ex.: ${selected.example}`}
            aria-describedby="catalog-explanation"
            disabled={busy}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <button className="primary" disabled={busy || !value.trim()}>
          Adicionar {selected.singular}
        </button>
      </form>
      <div className="catalog-list-heading">
        <h3>
          {type === 'setor'
            ? 'Setores cadastrados'
            : type === 'categoria'
              ? 'Categorias cadastradas'
              : 'Unidades cadastradas'}
        </h3>
        <span>
          {selectedOptions.length} {selectedOptions.length === 1 ? 'opção' : 'opções'}
        </span>
      </div>
      {!selectedOptions.length && (
        <p className="empty-state">
          Nenhuma opção cadastrada. Use o campo acima para adicionar a primeira.
        </p>
      )}
      <ul className="catalog-options">
        {selectedOptions
          .slice((currentPage - 1) * catalogPageSize, currentPage * catalogPageSize)
          .map((o) => (
            <li key={o.id}>
              <div className="catalog-option-name">
                <strong>{o.valor}</strong>
                <span>
                  {!o.ativo
                    ? 'Inativa'
                    : o.validado
                      ? 'Validada com a UBS'
                      : 'Aguardando validação da UBS'}
                </span>
              </div>
              <div className="catalog-option-actions">
                <button
                  className="secondary"
                  disabled={busy}
                  aria-label={`${o.validado ? 'Retirar validação de' : 'Validar'} ${o.valor}`}
                  onClick={() => void save({ ...o, validado: !o.validado })}
                >
                  {o.validado ? 'Retirar validação' : 'Validar'}
                </button>
                <button
                  className="text-button"
                  disabled={busy}
                  aria-label={`${o.ativo ? 'Desativar' : 'Ativar'} ${o.valor}`}
                  onClick={() => void save({ ...o, ativo: !o.ativo })}
                >
                  {o.ativo ? 'Desativar' : 'Ativar'}
                </button>
              </div>
            </li>
          ))}
      </ul>
      {pages > 1 && <Pagination current={currentPage} total={pages} onChange={setPage} />}
      <details className="catalog-help">
        <summary>Como funcionam a validação e a desativação?</summary>
        <p>
          Valide com a UBS se o nome está correto. Ao desativar, a opção sai das sugestões; os
          registros existentes são preservados.
        </p>
      </details>
    </section>
  );
}
export function CatalogDatalists({ onLoad }: { onLoad?: (options: CatalogOption[]) => void }) {
  const [options, setOptions] = useState<CatalogOption[]>([]);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const r = await supabase.from('catalogo_opcoes').select('*').eq('ativo', true);
        if (!active) return;
        setFailed(Boolean(r.error));
        if (!r.error) {
          setOptions(r.data || []);
          onLoad?.(r.data || []);
        }
      } catch {
        if (active) setFailed(true);
      }
    };
    void load();
    const timer = setInterval(() => void load(), 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [retry, onLoad]);
  return (
    <>
      {failed && (
        <div className="notice feature-actions" role="status">
          <span>
            Não foi possível atualizar as sugestões de setores, categorias e unidades. Você pode
            preencher os campos manualmente.
          </span>
          <button
            type="button"
            className="secondary"
            onClick={() => setRetry((value) => value + 1)}
          >
            Tentar novamente
          </button>
        </div>
      )}
      {['setor', 'categoria', 'unidade'].map((type) => (
        <datalist id={'catalog-' + type} key={type}>
          {options
            .filter((o) => o.tipo === type)
            .map((o) => (
              <option value={o.valor} key={o.id}>
                {o.validado ? 'Validado' : 'Planilha piloto: conferir'}
              </option>
            ))}
        </datalist>
      ))}
    </>
  );
}
