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
  movementSeries: { mes: string; entradas: number; saidas: number }[] | null;
  onFilter: (filter: string) => void;
  onLots: (filter: 'expiring' | 'expired') => void;
  children: ReactNode;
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
  movementSeries,
  onFilter,
  onLots,
  children,
}: Props) {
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
    { label: 'Lotes vencidos', count: expired, action: () => onLots('expired') },
    {
      label: `Lotes a vencer em até ${expiryWindow} dias`,
      count: expiring,
      action: () => onLots('expiring'),
    },
    {
      label: 'Precisam de reposição',
      count: statuses.filter((status) =>
        ['Crítico', 'Zerado', 'Aguardando primeira entrada', 'Sem saldo para retirada'].includes(
          status,
        ),
      ).length,
      action: () => onFilter('Prioridades'),
    },
  ];
  const sectors = new Map<string, number>();
  for (const movement of movements) {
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
      <section className="stock-dashboard-cards" aria-label="Prioridades do estoque">
        {priorities.map(({ label, count, action }) => (
          <button key={label} type="button" className="stock-dashboard-card" onClick={action}>
            <span>{label}</span>
            <strong>{value(count)}</strong>
          </button>
        ))}
      </section>
      <div className="stock-dashboard-grid">
        <section className="panel" aria-label="Situação do estoque">
          <h2>Entradas e saídas</h2>
          <p className="help-text">Registros por mês · últimos 6 meses</p>
          {movementSeries ? (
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
              {loading ? 'Carregando movimentações…' : 'Resumo mensal indisponível.'}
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
              Até 5 setores com mais retiradas entre os 300 registros mais recentes.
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
