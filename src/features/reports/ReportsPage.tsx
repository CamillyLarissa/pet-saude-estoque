import type { MonitoringPeriod } from '../../domain/monitoring';
import { userMessage } from '../../lib/userMessage';
import { withReadTimeout } from '../../lib/withReadTimeout';
import { usePageSize } from '../../lib/usePageSize';
import { SearchableSelect } from '../../components/SearchableSelect';
import { useCallback, useEffect, useRef, useState } from 'react';
import { todayInFortaleza } from '../../domain/dates';
import { supabase } from '../../lib/client';
import type { Item, Movement } from '../../domain/types';
import { movementLabels } from '../../domain/movementLabels';
import { useActionDialog } from '../../components/ActionDialogProvider';
import { Pagination } from '../../components/Pagination';
import { exportExcel, fetchReport, saveFile, toCSV } from './service';
export function ReportsPage({
  items,
  onInspect,
  authorNames,
  initialPeriod,
  onPeriodApplied,
}: {
  items: Item[];
  initialPeriod?: MonitoringPeriod;
  onPeriodApplied?: (period: MonitoringPeriod) => void;
  authorNames: Readonly<Record<string, string>>;
  onInspect?: (item: Item) => void;
}) {
  const { notify } = useActionDialog();
  const [chartDimension, setChartDimension] = useState<'material' | 'sector'>('material');
  const [chartUnit, setChartUnit] = useState('');
  const [chartPage, setChartPage] = useState(1);
  const [catalogSectors, setCatalogSectors] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    void (async () => {
      const { data, error } = await supabase
        .from('catalogo_opcoes')
        .select('valor')
        .eq('tipo', 'setor');
      if (!active) return;
      if (error)
        notify(
          'Não foi possível carregar os setores. Confira sua conexão e abra Relatórios novamente.',
        );
      else setCatalogSectors((data ?? []).map(({ valor }) => valor));
    })();
    return () => {
      active = false;
    };
  }, [notify]);
  const mountedPeriod = useRef(initialPeriod);
  const periodApplied = useRef(onPeriodApplied);
  periodApplied.current = onPeriodApplied;
  const today = todayInFortaleza();
  const firstDay = today.slice(0, 8) + '01';
  const [start, setStart] = useState(initialPeriod?.start ?? firstDay),
    [end, setEnd] = useState(initialPeriod?.end ?? today),
    [item, setItem] = useState(''),
    [sector, setSector] = useState(''),
    [rows, setRows] = useState<Movement[]>([]),
    [busy, setBusy] = useState(false),
    [page, setPage] = useState(1),
    [applied, setApplied] = useState(''),
    [appliedFilters, setAppliedFilters] = useState('');
  const currentFilters = JSON.stringify([start, end, item, sector]);
  const filtersChanged = Boolean(applied && appliedFilters !== currentFilters);
  const loadReport = useCallback(
    async (filters: Parameters<typeof fetchReport>[0], sharePeriod = false) => {
      setBusy(true);
      try {
        const { start, end, item, sector } = filters;
        setRows(await withReadTimeout(fetchReport(filters)));
        if (sharePeriod) periodApplied.current?.({ start, end });
        setAppliedFilters(JSON.stringify([start, end, item, sector]));
        setPage(1);
        setChartPage(1);
        setApplied([start, end].map((date) => date.split('-').reverse().join('/')).join(' a '));
      } catch (error) {
        notify(userMessage(error));
      } finally {
        setBusy(false);
      }
    },
    [notify],
  );
  useEffect(() => {
    void loadReport({
      start: mountedPeriod.current?.start ?? firstDay,
      end: mountedPeriod.current?.end ?? today,
      item: '',
      sector: '',
    });
  }, [firstDay, today, loadReport]);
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
      'Responsável',
      'Responsável (ID)',
    ],
    ...rows.map((m) => {
      const i = items.find((i) => i.id === m.insumo_id);
      return [
        (m.data_movimento || m.criado_em.slice(0, 10)).split('-').reverse().join('/'),
        i?.nome || m.insumo_id,
        i?.codigo || '',
        {
          entrada: 'Recebimento',
          saida: 'Retirada',
          ajuste_positivo: 'Correção: aumento do estoque',
          ajuste_negativo: 'Correção: redução do estoque',
        }[m.tipo],
        m.quantidade,
        i?.unidade || '',
        m.setor,
        m.documento || '',
        m.observacao,
        m.usuario_id ? authorNames[m.usuario_id] || 'Profissional não identificado' : 'Sistema',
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
  const sectors = [...new Set([...grouped.values()].map((row) => row.sector))].sort();
  const totals = new Map<
    string,
    { material?: Item; total: number; sectors: Map<string, number> }
  >();
  for (const [key, row] of grouped) {
    const id = key.slice(0, key.indexOf('|'));
    const entry = totals.get(id) ?? {
      material: row.item,
      total: 0,
      sectors: new Map<string, number>(),
    };
    entry.total += row.qty;
    entry.sectors.set(row.sector, row.qty);
    totals.set(id, entry);
  }
  const chartUnits = [
    ...new Set([...totals.values()].flatMap((row) => (row.material ? [row.material.unidade] : []))),
  ].sort();
  const selectedUnit = chartUnits.includes(chartUnit) ? chartUnit : chartUnits[0];
  const chartTotals = new Map<string, { label: string; quantity: number }>();
  for (const [id, row] of totals) {
    if (!row.material || row.material.unidade !== selectedUnit) continue;
    if (chartDimension === 'material') {
      chartTotals.set(id, { label: row.material.nome, quantity: row.total });
    } else {
      for (const [name, quantity] of row.sectors) {
        const current = chartTotals.get(name)?.quantity ?? 0;
        chartTotals.set(name, {
          label: name || 'Setor não informado',
          quantity: current + quantity,
        });
      }
    }
  }
  const chartRows = [...chartTotals].sort(
    (a, b) => b[1].quantity - a[1].quantity || a[1].label.localeCompare(b[1].label, 'pt-BR'),
  );
  const chartMax = chartRows[0]?.[1].quantity ?? 1;
  const matrix = [
    ['Material', 'Unidade', ...sectors.map((name) => name || 'Não informado'), 'Total de saídas'],
    ...Array.from(totals.values(), (row) => [
      row.material?.nome ?? 'Material indisponível',
      row.material?.unidade ?? '',
      ...sectors.map((name) => row.sectors.get(name) ?? 0),
      row.total,
    ]),
  ];
  const reportPageSize = usePageSize();
  const chartPages = Math.max(1, Math.ceil(chartRows.length / reportPageSize));
  const currentChartPage = Math.min(chartPage, chartPages);
  const pages = Math.max(1, Math.ceil(rows.length / reportPageSize));
  const currentPage = Math.min(page, pages);
  return (
    <div className="feature-stack">
      <section className="panel">
        <form
          className="report-filters"
          aria-label="Filtrar relatórios"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) void loadReport({ start, end, item, sector }, true);
          }}
        >
          <label>
            Data inicial
            <input type="date" required value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label>
            Data final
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
            Setor
            <SearchableSelect value={sector} onChange={(e) => setSector(e.target.value)}>
              <option value="">Todos os setores</option>
              {[...new Set([...catalogSectors, ...rows.map((row) => row.setor), sector])]
                .filter(Boolean)
                .sort((a, b) => a.localeCompare(b, 'pt-BR'))
                .map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
            </SearchableSelect>
          </label>
          <button className="primary" disabled={busy}>
            {busy ? 'Aguarde…' : 'Consultar período'}
          </button>
        </form>
        <div className="feature-actions">
          <button
            className="secondary"
            disabled={!rows.length || busy || filtersChanged}
            onClick={() =>
              saveFile(
                new Blob([toCSV(exported)], { type: 'text/csv;charset=utf-8' }),
                'pet-estoque.csv',
              )
            }
          >
            Baixar arquivo CSV
          </button>
          <button
            className="secondary"
            disabled={!rows.length || busy || filtersChanged}
            onClick={async () => {
              setBusy(true);
              try {
                await exportExcel(exported, matrix);
              } catch {
                notify(
                  'Não foi possível gerar a planilha. Consulte o período novamente e tente baixar o arquivo. Se continuar, peça ajuda ao administrador.',
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            Baixar planilha Excel
          </button>
        </div>
        <p className="help-text" role="status">
          {filtersChanged
            ? 'Você mudou os filtros. Clique em Consultar período para atualizar a tabela, o gráfico e a exportação.'
            : applied
              ? `${rows.length} registros no período ${applied}. Exportação inclui todos os resultados consultados.`
              : busy
                ? 'Carregando relatório…'
                : 'Use Consultar período para carregar o relatório.'}
        </p>
        {applied && !busy && rows.length === 0 && (
          <p className="empty-state">Nenhuma movimentação no período e nos filtros consultados.</p>
        )}
        {rows.length > 0 && (
          <div className="table-wrap">
            <table role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col">Data</th>
                  <th scope="col">Material</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">Quantidade</th>
                  <th scope="col">Setor</th>
                  <th scope="col">Documento / motivo</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {rows
                  .slice((currentPage - 1) * reportPageSize, currentPage * reportPageSize)
                  .map((r) => (
                    <tr role="row" key={r.id}>
                      <td role="cell" data-label="Data">
                        {(r.data_movimento || r.criado_em.slice(0, 10))
                          .split('-')
                          .reverse()
                          .join('/')}
                      </td>
                      <td role="cell" data-label="Material">
                        {onInspect && items.find((i) => i.id === r.insumo_id) ? (
                          <button
                            type="button"
                            className="material-name-link"
                            onClick={() => onInspect(items.find((i) => i.id === r.insumo_id)!)}
                          >
                            {items.find((i) => i.id === r.insumo_id)?.nome}
                          </button>
                        ) : (
                          items.find((i) => i.id === r.insumo_id)?.nome
                        )}
                      </td>
                      <td role="cell" data-label="Tipo">
                        <span className={'tag ' + r.tipo}>{movementLabels[r.tipo]}</span>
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
        )}
        {pages > 1 && <Pagination current={currentPage} total={pages} onChange={setPage} />}
      </section>
      {applied && rows.length > 0 && (
        <section className="panel report-chart" aria-labelledby="report-chart-title">
          <h2 id="report-chart-title">
            {chartDimension === 'material'
              ? 'Quais materiais mais saíram?'
              : 'Quais setores mais retiraram?'}
          </h2>
          <p className="help-text">
            Período: {applied}
            {selectedUnit && ' · Unidade: ' + selectedUnit}
          </p>
          {chartRows.length ? (
            <>
              <p className="help-text">
                Este resumo considera apenas retiradas para uso. Correções de estoque não entram no
                consumo. Cada unidade de medida é apresentada separadamente.
              </p>
              <div className="feature-actions">
                <div
                  className="desk-filters filter-options"
                  role="group"
                  aria-label="Agrupar saídas"
                >
                  <button
                    type="button"
                    aria-pressed={chartDimension === 'material'}
                    onClick={() => {
                      setChartDimension('material');
                      setChartPage(1);
                    }}
                  >
                    Por material
                  </button>
                  <button
                    type="button"
                    aria-pressed={chartDimension === 'sector'}
                    onClick={() => {
                      setChartDimension('sector');
                      setChartPage(1);
                    }}
                  >
                    Por setor
                  </button>
                </div>
                {chartUnits.length > 1 && (
                  <label>
                    Unidade de medida
                    <SearchableSelect
                      value={selectedUnit}
                      onChange={(event) => {
                        setChartUnit(event.target.value);
                        setChartPage(1);
                      }}
                    >
                      {chartUnits.map((unit) => (
                        <option key={unit} value={unit}>
                          {unit}
                        </option>
                      ))}
                    </SearchableSelect>
                  </label>
                )}
              </div>
              <div className="table-wrap">
                <table role="table" aria-label="Comparação das retiradas">
                  <thead role="rowgroup">
                    <tr role="row">
                      <th scope="col">{chartDimension === 'material' ? 'Material' : 'Setor'}</th>
                      <th scope="col">Quantidade retirada</th>
                      {chartDimension === 'material' && <th scope="col">Setor que mais retirou</th>}
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {chartRows
                      .slice(
                        (currentChartPage - 1) * reportPageSize,
                        currentChartPage * reportPageSize,
                      )
                      .map(([id, row]) => (
                        <tr role="row" key={id}>
                          <td
                            role="cell"
                            data-label={chartDimension === 'material' ? 'Material' : 'Setor'}
                          >
                            {row.label}
                          </td>
                          <td role="cell" data-label="Quantidade retirada">
                            {row.quantity.toLocaleString('pt-BR')} {selectedUnit}
                            <div className="report-chart-track" aria-hidden="true">
                              <span style={{ width: (row.quantity / chartMax) * 100 + '%' }} />
                            </div>
                          </td>
                          {chartDimension === 'material' && (
                            <td role="cell" data-label="Setor que mais retirou">
                              {(() => {
                                const material = totals.get(id);
                                if (!material) return 'Não informado';
                                const maximum = Math.max(...material.sectors.values());
                                return [...material.sectors]
                                  .filter(([, quantity]) => quantity === maximum)
                                  .map(([sector]) => sector || 'Não informado')
                                  .join(', ');
                              })()}
                            </td>
                          )}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <Pagination current={currentChartPage} total={chartPages} onChange={setChartPage} />
            </>
          ) : (
            <div className="empty-state" role="status">
              <p>
                {totals.size
                  ? 'Há retiradas registradas, mas os dados dos materiais estão indisponíveis. Consulte o período novamente. Se continuar, peça ajuda ao responsável pelo estoque.'
                  : 'Nenhuma retirada para uso neste período. Para consultar outro intervalo, altere as datas e clique em Consultar período.'}
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
