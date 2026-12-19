import type { Enums } from './database.types';

type OrderStatus = Enums<'order_status'>;

export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: 'success' | 'neutral' }> = {
  awaiting_payment: { label: 'Not paid', tone: 'neutral' },
  paid: { label: 'Paid · awaiting pickup', tone: 'success' },
  picked_up: { label: 'Picked up', tone: 'success' },
  released: { label: 'Complete', tone: 'success' },
  disputed: { label: 'Problem reported', tone: 'neutral' },
  refunded: { label: 'Refunded', tone: 'neutral' },
  canceled: { label: 'Canceled', tone: 'neutral' },
};

export function formatWhen(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
