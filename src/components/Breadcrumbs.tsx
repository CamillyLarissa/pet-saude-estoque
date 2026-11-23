import type { ReactNode } from 'react';
export type BreadcrumbItem = { label: string; onClick?: () => void };
export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav className="breadcrumbs" aria-label="Caminho de navegação">
      <ol>
        {items.map((item, index) => (
          <li key={index} aria-current={index === items.length - 1 ? 'page' : undefined}>
            {item.onClick && index < items.length - 1 ? (
              <button type="button" onClick={item.onClick}>
                {item.label}
              </button>
            ) : (
              <span>{item.label as ReactNode}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
