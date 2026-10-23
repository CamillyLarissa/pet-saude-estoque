import type { ReactNode } from 'react';

export function Metric({
  icon,
  title,
  value,
  note,
  tone = 'blue',
  loading = false,
}: {
  icon: ReactNode;
  title: string;
  value: number;
  note: string;
  tone?: string;
  loading?: boolean;
}) {
  return (
    <article className={`metric ${tone}`} aria-busy={loading}>
      <div className="metric-label">
        <span>{title}</span>
        <span className={`metric-icon ${tone}`} aria-hidden="true">
          {icon}
        </span>
      </div>
      <strong>{loading ? '—' : value.toLocaleString('pt-BR')}</strong>
      <p>{loading ? 'Atualizando informações…' : note}</p>
    </article>
  );
}
