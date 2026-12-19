import type { Enums } from './database.types';

export function formatMoney(cents: number): string {
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  });
}

export const PRICE_UNIT: Record<Enums<'price_type'>, string> = { each: 'each', per_lb: '/lb', lot: 'for the lot' };

export function formatPrice(cents: number, type: Enums<'price_type'>): string {
  return `${formatMoney(cents)} ${PRICE_UNIT[type]}`;
}

/** Total for the whole listing when it is priced per head; null otherwise. */
export function lotTotal(cents: number, type: Enums<'price_type'>, head: number): number | null {
  if (type === 'each') return cents * head;
  if (type === 'lot') return cents;
  return null;
}

export const SPECIES: { id: Enums<'species'>; label: string }[] = [
  { id: 'cattle', label: 'Cattle' },
  { id: 'goats', label: 'Goats' },
  { id: 'sheep', label: 'Sheep' },
  { id: 'swine', label: 'Pigs' },
  { id: 'horses', label: 'Horses' },
  { id: 'poultry', label: 'Poultry' },
  { id: 'bison', label: 'Bison' },
  { id: 'rabbits', label: 'Rabbits' },
  { id: 'alpacas_llamas', label: 'Alpacas & llamas' },
  { id: 'other', label: 'Other' },
];

export const SPECIES_LABELS = Object.fromEntries(SPECIES.map((s) => [s.id, s.label])) as Record<Enums<'species'>, string>;

export const SEX_LABELS: Record<Enums<'animal_sex'>, string> = {
  male: 'Male',
  female: 'Female',
  castrated: 'Castrated',
  mixed: 'Mixed',
  unknown: 'Not stated',
};

export function formatAge(months: number | null): string | null {
  if (months == null) return null;
  if (months < 1) return 'Under 1 mo';
  if (months < 24) return `${months} mo`;
  const years = Math.floor(months / 12);
  return `${years} yr`;
}

export function formatDistance(miles: number | null | undefined): string | null {
  if (miles == null) return null;
  if (miles < 1) return '<1 mi';
  return `${Math.round(miles)} mi`;
}

export function placeText(city: string | null, state: string | null): string | null {
  return [city, state].filter(Boolean).join(', ') || null;
}

/** "9:41 AM", "Yesterday", "Mon" or "Dec 12" for list timestamps. */
export function shortTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (days === 0) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString('en-US', { weekday: 'short' });
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function listedAgo(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'Listed today';
  if (days === 1) return 'Listed yesterday';
  if (days < 30) return `Listed ${days} days ago`;
  return `Listed ${new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}
