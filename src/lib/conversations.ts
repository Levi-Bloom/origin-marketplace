import { supabase } from './supabase';

/** Open the buyer's conversation about a listing, creating it on first contact. */
export async function startConversation(listingId: string, sellerId: string, buyerId: string): Promise<string> {
  const existing = await supabase
    .from('conversations')
    .select('id')
    .eq('listing_id', listingId)
    .eq('buyer_id', buyerId)
    .maybeSingle();
  if (existing.data) return existing.data.id;

  const created = await supabase
    .from('conversations')
    .insert({ listing_id: listingId, buyer_id: buyerId, seller_id: sellerId })
    .select('id')
    .single();
  if (created.error) throw created.error;
  return created.data.id;
}
