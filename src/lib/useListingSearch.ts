import { useCallback, useEffect, useState } from 'react';

import type { ListingSearchRow } from './database.types';
import { dollarsToCents, type Filters } from './filters';
import type { Place } from './location';
import { supabase } from './supabase';

function args(filters: Filters, place: Place | null) {
  return {
    p_lat: place?.latitude,
    p_lng: place?.longitude,
    p_radius_miles: place && filters.radiusMiles ? filters.radiusMiles : undefined,
    p_species: filters.species.length ? filters.species : undefined,
    p_query: filters.query.trim() || undefined,
    p_min_cents: dollarsToCents(filters.minDollars),
    p_max_cents: dollarsToCents(filters.maxDollars),
    p_health_cert: filters.healthCert,
    p_registered: filters.registered,
    p_verified: filters.verified,
    p_sort: filters.sort === 'nearest' && !place ? 'newest' : filters.sort,
    p_limit: 60,
  } as const;
}

export function searchListings(filters: Filters, place: Place | null) {
  return supabase.rpc('search_listings', args(filters, place));
}

/** Count only, for the filter sheet's "Show N listings" button. */
export async function countListings(filters: Filters, place: Place | null): Promise<number | null> {
  const { data, error } = await supabase.rpc('search_listings', { ...args(filters, place), p_limit: 1 });
  if (error) return null;
  return data?.[0]?.total_count ?? 0;
}

export function useListingSearch(filters: Filters, place: Place | null) {
  const [rows, setRows] = useState<ListingSearchRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [debounced, setDebounced] = useState(filters);

  // Wait for typing to pause before searching.
  useEffect(() => {
    const id = setTimeout(() => setDebounced(filters), filters.query === debounced.query ? 0 : 300);
    return () => clearTimeout(id);
  }, [filters, debounced.query]);

  const run = useCallback(async () => {
    const { data, error } = await searchListings(debounced, place);
    setError(error?.message ?? null);
    setRows(data ?? []);
    setLoaded(true);
  }, [debounced, place]);

  useEffect(() => {
    let active = true;
    searchListings(debounced, place).then(({ data, error }) => {
      if (!active) return;
      setError(error?.message ?? null);
      setRows(data ?? []);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [debounced, place]);

  return { rows, error, loaded, total: rows[0]?.total_count ?? 0, refresh: run };
}
