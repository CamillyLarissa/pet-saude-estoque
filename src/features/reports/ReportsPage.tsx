import { SearchableSelect } from '../../components/SearchableSelect';
import { useState } from 'react';
import type { Item, Movement } from '../../domain/types';
import { useActionDialog } from '../../components/ActionDialogProvider';
import { Pagination } from '../../components/Pagination';
import { exportExcel, fetchReport, saveFile, toCSV } from './service';
export function ReportsPage({ items }: { items: Item[] }) {
  const { notify } = useActionDialog();
  const today = new Date().toLocaleDateString('sv-SE');
  const [start, setStart] = useState(today.slice(0, 8) + '01'),
    [end, setEnd] = useState(today),
    [item, setItem] = useState(''),
    [sector, setSector] = useState(''),
    [rows, setRows] = useState<Movement[]>([]),
    [busy, setBusy] = useState(false),
    [page, setPage] = useState(1),
    [applied, setApplied] = useState('');
  const exported: (string | number)[][] = [
    [
      'Data',
      'Material',
      'Código',
      'Tipo',
      'Quantidade',
      'Unidade',
      'Setor',
      'Documento / motivo',
      'Observação',
      'Responsável (ID)',
    ],
    ...rows.map((m) => {
      const i = items.find((i) => i.id === m.insumo_id);
      return [
        m.data_movimento || m.criado_em,
        i?.nome || m.insumo_id,
        i?.codigo || '',
        m.tipo,
        m.quantidade,
        i?.unidade || '',
        m.setor,
        m.documento || '',
        m.observacao,
        m.usuario_id || '',
      ];
    }),
  ];
  const grouped = new Map<string, { item: Item | undefined; sector: string; qty: number }>();
  rows
    .filter((r) => r.tipo === 'saida')
    .forEach((r) => {
      const key = r.insumo_id + '|' + r.setor;
      const current = grouped.get(key) || {
        item: items.find((i) => i.id === r.insumo_id),
        sector: r.setor,
        qty: 0,
      };
      current.qty += r.quantidade;
      grouped.set(key, current);
    });
  const pages = Math.max(1, Math.ceil(rows.length / 20));
  return (
    <div className="feature-stack">
      <section className="panel">
        <h2>Relatórios por período, material e setor</h2>
        <form
          className="report-filters"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              setRows(await fetchReport({ start, end, item, sector }));
              setPage(1);
              setApplied(`${start} a ${end}`);
            } catch (e) {
              notify(e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Início
            <input type="date" required value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label>
            Fim
            <input type="date" required value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          <label>
            Material
            <SearchableSelect value={item} onChange={(e) => setItem(e.target.value)}>
              <option value="">Todos</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nome}
                </option>
              ))}
            </SearchableSelect>
          </label>
          <label>
            Setor (correspondência exata)
            <input
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              placeholder="Todos os setores"
            />
          </label>
          <button className="primary" disabled={busy}>
            Consultar período
          </button>
        </form>
        <div className="feature-actions">
          <button
            className="secondary"
            disabled={!rows.length || busy}
            onClick={() =>
              saveFile(
                new Blob([toCSV(exported)], { type: 'text/csv;charset=utf-8' }),
                'pet-estoque.csv',
              )
            }
          >
            Exportar CSV
          </button>
          <button
            className="secondary"
            disabled={!rows.length || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await exportExcel(exported);
              } catch {
                notify('Não foi possível gerar o Excel.');
              } finally {
                setBusy(false);
              }
            }}
          >
            Exportar Excel (.xlsx)
          </button>
        </div>
        <p className="help-text">
          {applied
            ? `${rows.length} registros no período ${applied}. Exportação inclui todos os resultados consultados.`
            : 'Escolha os filtros e consulte para carregar os dados.'}
        </p>
        <div className="table-wrap">
          <table role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th>Data</th>
                <th>Material</th>
                <th>Tipo</th>
                <th>Quantidade</th>
                <th>Setor</th>
                <th>Documento / motivo</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {rows.slice((page - 1) * 20, page * 20).map((r) => (
                <tr role="row" key={r.id}>
                  <td role="cell" data-label="Data">
                    {r.data_movimento || r.criado_em.slice(0, 10)}
                  </td>
                  <td role="cell" data-label="Material">
                    {items.find((i) => i.id === r.insumo_id)?.nome}
                  </td>
                  <td role="cell" data-label="Tipo">
                    {r.tipo}
                  </td>
                  <td role="cell" data-label="Quantidade">
                    {r.quantidade} {items.find((i) => i.id === r.insumo_id)?.unidade}
                  </td>
                  <td role="cell" data-label="Setor">
                    {r.setor || '—'}
                  </td>
                  <td role="cell" data-label="Motivo">
                    {r.documento || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pages > 1 && <Pagination current={page} total={pages} onChange={setPage} />}
      </section>
      <section className="panel">
        <h2>Consumo por setor no período consultado</h2>
        <p className="muted">
          Somente saídas para consumo. Ajustes não entram no consumo e unidades diferentes não são
          somadas.
        </p>
        {Array.from(grouped.values()).map((g, index) => (
          <div key={index} className="recipient-row">
            <span>
              {g.item?.nome} · {g.sector || 'Não informado'}
            </span>
            <strong>
              {g.qty} {g.item?.unidade}
            </strong>
          </div>
        ))}
        {!grouped.size && <p>Nenhuma saída no período consultado.</p>}
      </section>
    </div>
  );
}
