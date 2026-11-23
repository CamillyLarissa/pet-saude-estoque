import { Grid3X3, Hand, PillBottle, Package } from 'lucide-react';

export function MaterialIcon({ name }: { name: string }) {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const Icon = /\bgaze\b/.test(normalized)
    ? Grid3X3
    : /\bluvas?\b/.test(normalized)
      ? Hand
      : /\balcool\b/.test(normalized)
        ? PillBottle
        : Package;

  return <Icon className="material-glyph" size={16} strokeWidth={1.5} aria-hidden="true" />;
}
