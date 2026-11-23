/** Calendar date used by the UBS, independent of the device timezone. */
export function todayInFortaleza(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Fortaleza',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function lotExpiryLabel(expiry: string, today: string): string {
  const days = (Date.parse(expiry) - Date.parse(today)) / 86400000;
  if (days === 0) return 'Vence hoje';
  if (days === 1) return 'Vence amanhã';
  if (days === -1) return 'Venceu ontem';
  return days > 0 ? `Vence em ${days} dias` : `Venceu há ${-days} dias`;
}

export function lotStatus(
  lot: { validade: string | null; bloqueado: boolean; saldo: number },
  today: string,
): string {
  if (lot.bloqueado) return 'Bloqueado';
  if (!lot.validade) return 'Sem validade informada';
  if (lot.validade < today) return 'Vencido';
  if (lot.saldo <= 0) return 'Sem saldo';
  return 'Disponível';
}

export function lotExpiring(
  lot: Parameters<typeof lotStatus>[0],
  today: string,
  windowDays: number,
): boolean {
  return Boolean(
    lot.validade &&
      lotStatus(lot, today) === 'Disponível' &&
      (Date.parse(lot.validade) - Date.parse(today)) / 86400000 <= windowDays,
  );
}

export function validReplenishmentDeadline(date: string, now = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T12:00:00Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date &&
    date >= todayInFortaleza(now)
  );
}
