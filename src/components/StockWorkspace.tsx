import { useEffect, useState } from 'react';
import { movementsInPeriod, movementMonths, validMonitoringPeriod } from '../domain/monitoring';
import type { MonitoringPeriod } from '../domain/monitoring';
import { useActionDialog } from './ActionDialogProvider';
import type { ReactNode } from 'react';
import type { Item, Movement } from '../domain/types';
import { getUsableStockStatus } from '../domain/stock';
import './StockWorkspace.css';

type Props = {
  items: Item[];
  movements: Movement[];
  usableBalance: ReadonlyMap<string, number>;
  materialsWithReceipts?: ReadonlySet<string>;
  loading: boolean;
  expired: number;
  expiring: number;
  expiryWindow: number;
  period: MonitoringPeriod;
  onPeriodChange: (period: MonitoringPeriod) => void;
  onFilter: (filter: string) => void;
  onLots: (filter: 'expiring' | 'expired') => void;
  children: ReactNode;
  quickActions?: ReactNode;
};

export function StockWorkspace({
  items,
  movements,
  usableBalance,
  materialsWithReceipts,
  loading,
  expired,
  expiring,
  expiryWindow,
  period,
  onPeriodChange,
  onFilter,
  onLots,
  children,
  quickActions,
}: Props) {
  const { notify } = useActionDialog();
  const [draftPeriod, setDraftPeriod] = useState(period);
  useEffect(() => setDraftPeriod(period), [period]);
  const periodMovements = movementsInPeriod(movements, period);
  const movementSeries = movementMonths(periodMovements);
  const statuses = items.map((item) =>
    getUsableStockStatus(
      item,
      usableBalance.get(item.id) ?? 0,
      materialsWithReceipts?.has(item.id),
    ),
  );
  const labels: Record<string, string> = {
    Normal: 'Estoque adequado',
    Crítico: 'Estoque baixo',
    Zerado: 'Sem estoque',
  };
  const distribution = [...new Set(statuses)].map((status) => ({
    status,
    label: labels[status] ?? status,
    count: statuses.filter((value) => value === status).length,
  }));
  const priorities = [
    { label: 'Materiais ativos', count: items.length, action: () => onFilter('Todos') },
    {
      label: 'Estoque baixo',
      count: statuses.filter((status) => status === 'Crítico').length,
      action: () => onFilter('Crítico'),
    },
    {
      label: 'Sem estoque disponível',
      count: statuses.filter((status) =>
        ['Zerado', 'Aguardando primeira entrada', 'Sem saldo para retirada'].includes(status),
      ).length,
      action: () => onFilter('Indisponíveis'),
    },
    {
      label: 'Mínimo não definido',
      count: items.filter((item) => item.estoque_minimo === null).length,
      action: () => onFilter('Sem mínimo'),
    },
    { label: 'Lotes vencidos', count: expired, action: () => onLots('expired') },
    {
      label: `Lotes a vencer em até ${expiryWindow} dias`,
      count: expiring,
      action: () => onLots('expiring'),
    },
  ];
  const sectors = new Map<string, number>();
  for (const movement of periodMovements) {
    if (movement.tipo !== 'saida') continue;
    const sector = movement.setor.trim() || 'Setor não informado';
    sectors.set(sector, (sectors.get(sector) ?? 0) + 1);
  }
  const leadingSectors = [...sectors].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const maximum = Math.max(
    1,
    ...(movementSeries ?? []).flatMap((row) => [row.entradas, row.saidas]),
  );
  const value = (count: number) => (loading ? '—' : count.toLocaleString('pt-BR'));

  return (
    <div className="stock-dashboard">
      <section className="panel stock-overview" aria-label="Visão geral do estoque">
        {quickActions}
        <p className="help-text">
          Situação atual do estoque. As datas abaixo filtram apenas movimentações e consumo.
        </p>
        <div className="stock-dashboard-cards" role="group" aria-label="Prioridades do estoque">
          {priorities.map(({ label, count, action }) => (
            <button key={label} type="button" className="stock-dashboard-card" onClick={action}>
              <span>{label}</span>
              <strong>{value(count)}</strong>
            </button>
          ))}
        </div>
      </section>
      <section className="panel" aria-label="Período de acompanhamento">
        <h2>Período das movimentações</h2>
        <p className="help-text">O período aplicado aqui também é usado ao abrir Relatórios.</p>
        <form
          className="report-filters"
          onSubmit={(event) => {
            event.preventDefault();
            if (!validMonitoringPeriod(draftPeriod)) {
              notify('Confira as datas: a data inicial deve ser anterior ou igual à final.');
              return;
            }
            onPeriodChange(draftPeriod);
          }}
        >
          <label>
            Data inicial
            <input
              type="date"
              required
              value={draftPeriod.start}
              max={draftPeriod.end}
              onChange={(event) =>
                setDraftPeriod((value) => ({ ...value, start: event.target.value }))
              }
            />
          </label>
          <label>
            Data final
            <input
              type="date"
              required
              value={draftPeriod.end}
              min={draftPeriod.start}
              onChange={(event) =>
                setDraftPeriod((value) => ({ ...value, end: event.target.value }))
              }
            />
          </label>
          <button className="secondary" disabled={loading}>
            Aplicar período
          </button>
        </form>
        <p className="help-text">
          Período aplicado: {period.start.split('-').reverse().join('/')} a{' '}
          {period.end.split('-').reverse().join('/')}. {periodMovements.length} movimentações.
        </p>
      </section>
      <div className="stock-dashboard-grid">
        <section className="panel" aria-label="Situação do estoque">
          <h2>Entradas e saídas</h2>
          <p className="help-text">Registros por mês no período aplicado</p>
          {movementSeries.length ? (
            <>
              <div className="stock-chart-key">
                <span>Entradas</span>
                <span>Saídas</span>
              </div>
              <ul className="stock-chart" aria-label="Movimentações por mês">
                {movementSeries.map(({ mes, entradas, saidas }) => {
                  const month = new Date(mes).toLocaleDateString('pt-BR', {
                    month: 'short',
                    timeZone: 'UTC',
                  });
                  const description = `${month} ${mes.slice(0, 4)}: ${entradas} entradas, ${saidas} saídas`;
                  return (
                    <li key={mes} aria-label={description} title={description} tabIndex={0}>
                      <div className="stock-chart-bars" aria-hidden="true">
                        <span style={{ height: `${(entradas / maximum) * 100}%` }} />
                        <span style={{ height: `${(saidas / maximum) * 100}%` }} />
                      </div>
                      <span aria-hidden="true">{month}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="muted">
              {loading
                ? 'Carregando movimentações…'
                : 'Nenhuma entrada ou retirada no período aplicado.'}
            </p>
          )}
          <h2>Situação do estoque</h2>
          <dl className="stock-distribution-legend">
            {distribution.map(({ status, label, count }) => (
              <div key={status}>
                <dt>{label}</dt>
                <dd>{value(count)}</dd>
              </div>
            ))}
          </dl>
          {!loading && !items.length && <p className="help-text">Nenhum material cadastrado.</p>}
        </section>
        <div className="stock-dashboard-activity">
          {children}
          <section className="panel" aria-labelledby="dashboard-sectors-title">
            <h2 id="dashboard-sectors-title">Retiradas por setor</h2>
            <p className="help-text">
              Até 5 setores com mais retiradas no período aplicado. Cada registro de saída conta
              como uma retirada.
            </p>
            {leadingSectors.length ? (
              <ul className="report-chart-bars">
                {leadingSectors.map(([sector, count]) => (
                  <li key={sector}>
                    <span>{sector}</span>
                    <span>
                      {value(count)} {count === 1 ? 'retirada' : 'retiradas'}
                    </span>
                    <div className="report-chart-track" aria-hidden="true">
                      <span style={{ width: `${(count / leadingSectors[0][1]) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">{loading ? 'Carregando…' : 'Nenhuma retirada registrada.'}</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
