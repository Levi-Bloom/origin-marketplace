import type { Enums } from './database.types';

export function formatPrice(cents: number, type: Enums<'price_type'>): string {
  const dollars = (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  });
  if (type === 'per_lb') return `${dollars}/lb`;
  if (type === 'lot') return `${dollars} for the lot`;
  return dollars;
}

export const SPECIES_LABELS: Record<Enums<'species'>, string> = {
  cattle: 'Cattle',
  bison: 'Bison',
  sheep: 'Sheep',
  goats: 'Goats',
  swine: 'Pigs',
  horses: 'Horses',
  poultry: 'Poultry',
  rabbits: 'Rabbits',
  alpacas_llamas: 'Alpacas & llamas',
  other: 'Other',
};
