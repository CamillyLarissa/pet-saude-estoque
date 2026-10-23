import { SquarePen, Ban } from 'lucide-react';
import type { Item } from '../domain/types';
import { getStockStatus } from '../domain/stock';

export function ItemList({
  rows,
  onEdit,
  onRemove,
  canEdit,
  emptyText,
}: {
  rows: Item[];
  onEdit: (i: Item) => void;
  onRemove: (i: Item) => void;
  canEdit: boolean;
  emptyText?: string;
}) {
  return (
    <div className="table-wrap">
      <table role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col">Material</th>
            <th scope="col">Categoria</th>
            <th scope="col">Disponível</th>
            <th scope="col">Mínimo</th>
            <th scope="col">Situação</th>
            {canEdit && <th scope="col">Ações</th>}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((i) => (
            <tr role="row" key={i.id}>
              <td role="cell" data-label="Material">
                <b>{i.nome}</b>
              </td>
              <td role="cell" data-label="Categoria">
                {i.categoria}
              </td>
              <td role="cell" data-label="Disponível">
                {i.saldo} {i.unidade}
              </td>
              <td role="cell" data-label="Mínimo">
                {i.estoque_minimo === null ? 'Não definido' : `${i.estoque_minimo} ${i.unidade}`}
              </td>
              <td role="cell" data-label="Situação">
                <span className={'tag ' + (getStockStatus(i)==='Sem mínimo'?'indefinido':getStockStatus(i).toLowerCase())}>
                  {getStockStatus(i) === 'Crítico'
                    ? 'Estoque baixo'
                    : getStockStatus(i) === 'Zerado'
                      ? 'Sem estoque'
                      : getStockStatus(i)}
                </span>
              </td>
              {canEdit && (
                <td role="cell" className="table-actions" data-label="Ações">
                  <button
                    className="icon-button"
                    aria-label={'Editar ' + i.nome}
                    title={'Editar ' + i.nome}
                    onClick={() => onEdit(i)}
                  >
                    <SquarePen size={18} aria-hidden="true" />
                  </button>
                  <button
                    className="icon-button danger-button"
                    aria-label={'Desativar ' + i.nome}
                    title={'Desativar ' + i.nome}
                    onClick={() => onRemove(i)}
                  >
                    <Ban size={18} aria-hidden="true" />
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && (
        <div className="empty">
          {emptyText ||
            'Nenhum material precisa de reposição. Se ainda não há materiais cadastrados, acesse Insumos para começar.'}
        </div>
      )}
    </div>
  );
}
