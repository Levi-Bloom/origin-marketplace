import { createContext, useContext, useMemo, useState, type PropsWithChildren } from 'react';

import type { Enums, SearchSort } from './database.types';

export type Filters = {
  species: Enums<'species'>[];
  radiusMiles: number | null;
  minDollars: string;
  maxDollars: string;
  healthCert: boolean;
  registered: boolean;
  verified: boolean;
  sort: SearchSort;
  query: string;
};

export const DEFAULT_FILTERS: Filters = {
  species: [],
  radiusMiles: 100,
  minDollars: '',
  maxDollars: '',
  healthCert: false,
  registered: false,
  verified: false,
  sort: 'nearest',
  query: '',
};

type FiltersState = {
  filters: Filters;
  setFilters: (f: Filters | ((f: Filters) => Filters)) => void;
  /** How many sheet filters differ from the defaults (shown on the filter button). */
  activeCount: number;
};

const FiltersContext = createContext<FiltersState>({ filters: DEFAULT_FILTERS, setFilters: () => {}, activeCount: 0 });

export function FiltersProvider({ children }: PropsWithChildren) {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const activeCount = useMemo(() => {
    let n = 0;
    if (filters.radiusMiles !== DEFAULT_FILTERS.radiusMiles) n++;
    if (filters.species.length > 1) n++;
    if (filters.minDollars || filters.maxDollars) n++;
    if (filters.healthCert) n++;
    if (filters.registered) n++;
    if (filters.verified) n++;
    return n;
  }, [filters]);
  return <FiltersContext.Provider value={{ filters, setFilters, activeCount }}>{children}</FiltersContext.Provider>;
}

export function useFilters() {
  return useContext(FiltersContext);
}

export function dollarsToCents(v: string): number | undefined {
  const n = Number(v.replace(/[^0-9.]/g, ''));
  return v.trim() && Number.isFinite(n) ? Math.round(n * 100) : undefined;
}
