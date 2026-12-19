import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { supabase } from './supabase';

export const PHOTO_BUCKET = 'listing-photos';
export const DOC_BUCKET = 'listing-docs';
export const MESSAGE_PHOTO_BUCKET = 'message-photos';

/** Public URL for a listing photo (the photos bucket is public). */
export function photoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Short-lived link to a private health or registration document. */
export async function docUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from(DOC_BUCKET).createSignedUrl(path, 60 * 10);
  return data?.signedUrl ?? null;
}

/** Shrink a picked photo so uploads stay small on rural connections. */
export async function compressPhoto(uri: string, maxWidth = 1600): Promise<string> {
  const ref = await ImageManipulator.manipulate(uri).resize({ width: maxWidth }).renderAsync();
  const result = await ref.saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
  return result.uri;
}

async function readBytes(uri: string): Promise<ArrayBuffer> {
  const res = await fetch(uri);
  return res.arrayBuffer();
}

export async function uploadFile(bucket: string, path: string, uri: string, contentType: string) {
  const body = await readBytes(uri);
  const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType, upsert: false });
  if (error) throw error;
  return path;
}

export function fileExtension(name: string | null | undefined, fallback: string) {
  const m = name?.match(/\.([a-z0-9]{1,5})$/i);
  return (m?.[1] ?? fallback).toLowerCase();
}
