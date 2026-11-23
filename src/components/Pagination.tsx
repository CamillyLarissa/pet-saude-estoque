import { ChevronLeft, ChevronRight } from 'lucide-react';

export function Pagination({
  current,
  total,
  onChange,
}: {
  current: number;
  total: number;
  onChange: (value: number) => void;
}) {
  if (total <= 1) return null;

  return (
    <nav className="pagination" aria-label="Páginas da lista">
      <button className="secondary" disabled={current === 1} onClick={() => onChange(current - 1)}>
        <ChevronLeft size={20} aria-hidden="true" /> Anterior
      </button>
      <span role="status">
        Página {current} de {total}
      </span>
      <button
        className="secondary"
        disabled={current === total}
        onClick={() => onChange(current + 1)}
      >
        Próxima <ChevronRight size={20} aria-hidden="true" />
      </button>
    </nav>
  );
}
