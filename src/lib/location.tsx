import * as Location from 'expo-location';
import { createContext, useCallback, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { useAuth } from './auth';
import { supabase } from './supabase';

export type Place = { latitude: number; longitude: number; city: string | null; state: string | null };

type LocationState = {
  place: Place | null;
  status: 'idle' | 'loading' | 'ready' | 'denied' | 'error';
  refresh: () => Promise<Place | null>;
};

const LocationContext = createContext<LocationState>({ place: null, status: 'idle', refresh: async () => null });

/** Two-letter code for US states that reverse geocoding returns as full names. */
function shortState(region: string | null | undefined): string | null {
  if (!region) return null;
  return region.length <= 3 ? region.toUpperCase() : region;
}

export async function locateDevice(): Promise<Place | null> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') return null;
  const pos =
    (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 })) ??
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  const { latitude, longitude } = pos.coords;
  let city: string | null = null;
  let state: string | null = null;
  try {
    const [addr] = await Location.reverseGeocodeAsync({ latitude, longitude });
    city = addr?.city ?? addr?.subregion ?? null;
    state = shortState(addr?.region);
  } catch {
    // Reverse geocoding isn't available everywhere (e.g. web); coordinates still work for distance.
  }
  return { latitude, longitude, city, state };
}

export function LocationProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const [place, setPlace] = useState<Place | null>(null);
  const [status, setStatus] = useState<LocationState['status']>('loading');

  const refresh = useCallback(async () => {
    setStatus('loading');
    try {
      const p = await locateDevice();
      setPlace(p);
      setStatus(p ? 'ready' : 'denied');
      return p;
    } catch {
      setStatus('error');
      return null;
    }
  }, []);

  // Fall back to the coordinates saved on the profile, then try the device.
  useEffect(() => {
    if (!session) return;
    let active = true;
    supabase.rpc('get_my_profile').then(({ data }) => {
      const p = data?.[0];
      if (active && p?.latitude != null && p?.longitude != null) {
        setPlace((cur) => cur ?? { latitude: p.latitude!, longitude: p.longitude!, city: p.city, state: p.state });
      }
    });
    locateDevice()
      .then((p) => {
        if (!active) return;
        if (p) {
          setPlace(p);
          setStatus('ready');
          supabase.from('profiles').update({ latitude: p.latitude, longitude: p.longitude }).eq('id', session.user.id).then(() => {});
        } else {
          setStatus('denied');
        }
      })
      .catch(() => active && setStatus('error'));
    return () => {
      active = false;
    };
  }, [session]);

  return <LocationContext.Provider value={{ place, status, refresh }}>{children}</LocationContext.Provider>;
}

export function useLocation() {
  return useContext(LocationContext);
}

export function placeLabel(place: Place | null): string {
  if (!place) return 'your area';
  if (place.city && place.state) return `${place.city}, ${place.state}`;
  return place.city ?? place.state ?? 'your location';
}
