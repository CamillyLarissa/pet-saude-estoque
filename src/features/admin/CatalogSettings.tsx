import { SearchableSelect } from '../../components/SearchableSelect';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/client';
import { useActionDialog } from '../../components/ActionDialogProvider';
type Option = { id: string; tipo: string; valor: string; ativo: boolean; validado: boolean };
export function CatalogSettings() {
  const { notify, confirmAction } = useActionDialog();
  const [options, setOptions] = useState<Option[]>([]),
    [type, setType] = useState('setor'),
    [value, setValue] = useState(''),
    [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await supabase.from('catalogo_opcoes').select('*').order('tipo').order('valor');
    if (r.error) notify(r.error.message);
    else setOptions(r.data || []);
  }, [notify]);
  useEffect(() => {
    void load();
  }, [load]);
  const save = async (o: Omit<Option, 'id'> & { id: string | null }) => {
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
      notify(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="panel">
      <h2>Listas de setores, categorias e unidades</h2>
      <p className="muted">
        Personalize as opções que a equipe usa ao cadastrar materiais e registrar movimentações.
      </p>
      <div className="settings-guide">
        <h3>Para que serve cada lista?</h3>
        <ul>
          <li>
            <strong>Setor:</strong> local da UBS que recebe ou utiliza o material, como Sala de
            vacina ou Sala de curativo. Ajuda a identificar o destino das saídas e acompanhar o
            consumo por setor.
          </li>
          <li>
            <strong>Categoria:</strong> agrupa materiais semelhantes, como EPI e Curativo, para
            facilitar a busca e os relatórios.
          </li>
          <li>
            <strong>Unidade:</strong> indica como contar o material, como caixa, frasco ou unidade.
            Mantenha a mesma unidade ao registrar entradas e saídas; o sistema não converte
            embalagens.
          </li>
        </ul>
        <p>
          Escolha a lista, escreva a nova opção e clique em “Adicionar opção”. Em “Revisar e validar
          listas”, confirme com a UBS se a opção está correta. Desativar retira a opção das
          sugestões, preservando os registros existentes.
        </p>
      </div>
      <form
        className="report-filters"
        onSubmit={(e) => {
          e.preventDefault();
          void save({ id: null, tipo: type, valor: value, ativo: true, validado: false });
        }}
      >
        <label>
          Lista
          <SearchableSelect value={type} onChange={(e) => setType(e.target.value)}>
            <option value="setor">Setor</option>
            <option value="categoria">Categoria</option>
            <option value="unidade">Unidade</option>
          </SearchableSelect>
        </label>
        <label>
          Nova opção
          <input
            required
            maxLength={120}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <button className="secondary" disabled={busy}>
          Adicionar opção
        </button>
      </form>
      <details>
        <summary>Revisar e validar listas ({options.length} opções)</summary>
        {options.map((o) => (
          <div className="recipient-row" key={o.id}>
            <span>
              {o.tipo} · {o.valor} · {o.validado ? 'validado' : 'pendente de validação'} ·{' '}
              {o.ativo ? 'ativo' : 'inativo'}
            </span>
            <div className="feature-actions">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => void save({ ...o, validado: !o.validado })}
              >
                {o.validado ? 'Retirar validação' : 'Validar com a UBS'}
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => void save({ ...o, ativo: !o.ativo })}
              >
                {o.ativo ? 'Desativar' : 'Ativar'}
              </button>
            </div>
          </div>
        ))}
      </details>
    </section>
  );
}
export function CatalogDatalists() {
  const [options, setOptions] = useState<Option[]>([]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      const r = await supabase.from('catalogo_opcoes').select('*').eq('ativo', true);
      if (active) setOptions(r.data || []);
    };
    void load();
    const timer = setInterval(() => void load(), 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  return (
    <>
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
