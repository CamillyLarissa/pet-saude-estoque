import { MaterialIcon } from './MaterialIcon';
import { PackageSearch } from 'lucide-react';
import type { Item } from '../domain/types';
import { getStockStatus, getUsableStockStatus } from '../domain/stock';

export function ItemList({
  rows,
  usableBalance,
  materialsWithReceipts,
  onInspect,
  emptyText,
}: {
  rows: Item[];
  usableBalance?: ReadonlyMap<string, number>;
  materialsWithReceipts?: ReadonlySet<string>;
  onInspect?: (i: Item) => void;
  emptyText?: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="empty-state material-list-empty" role="status">
        <PackageSearch size={24} aria-hidden="true" />
        <p>
          {emptyText ||
            'Nenhum material precisa de reposição. Se ainda não há materiais cadastrados, acesse Materiais para começar.'}
        </p>
      </div>
    );
  }
  return (
    <div className="table-wrap material-list-table">
      <table role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col">Material</th>
            <th scope="col">Categoria</th>
            <th scope="col">Estoque</th>
            <th scope="col">Mínimo</th>
            <th scope="col">Situação</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((i) => {
            const available = usableBalance?.get(i.id) ?? 0;
            const status = usableBalance
              ? getUsableStockStatus(i, available, materialsWithReceipts?.has(i.id))
              : getStockStatus(i);
            return (
              <tr role="row" key={i.id}>
                <td role="cell" data-label="Material">
                  <div className="table-identity">
                    <MaterialIcon name={i.nome} />
                    {onInspect ? (
                      <button
                        type="button"
                        className="material-name-link"
                        onClick={() => onInspect(i)}
                      >
                        {i.nome}
                      </button>
                    ) : (
                      <b className="table-title">{i.nome}</b>
                    )}
                  </div>
                </td>
                <td role="cell" data-label="Categoria">
                  {i.categoria}
                </td>
                <td role="cell" data-label="Estoque">
                  {usableBalance && i.controla_lote && available < i.saldo ? (
                    <>
                      <span>
                        {available} {i.unidade} para retirada
                      </span>
                      <div className="help-text">
                        {i.saldo - available} {i.unidade} fora de uso
                      </div>
                    </>
                  ) : (
                    <span>
                      {i.saldo} {i.unidade}
                    </span>
                  )}
                </td>
                <td role="cell" data-label="Mínimo">
                  {i.estoque_minimo === null ? 'Não definido' : `${i.estoque_minimo} ${i.unidade}`}
                </td>
                <td role="cell" data-label="Situação">
                  <span
                    className={
                      'tag ' +
                      (status === 'Sem mínimo' ||
                      status === 'Saldo sem lote' ||
                      status === 'Aguardando primeira entrada'
                        ? 'indefinido'
                        : status === 'Sem saldo para retirada'
                          ? 'zerado'
                          : status.toLowerCase())
                    }
                  >
                    {status === 'Crítico'
                      ? 'Estoque baixo'
                      : status === 'Zerado'
                        ? 'Sem estoque'
                        : status === 'Normal'
                          ? 'Estoque adequado'
                          : status}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
