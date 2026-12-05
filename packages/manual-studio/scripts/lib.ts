import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const STUDIO_DIR = path.resolve(__dirname, '..');
export const OUT_DIR = path.join(STUDIO_DIR, 'out');
export const BUCKET = 'manuals';

// manual-studio/.env first, then the API's .env for the Supabase values (no override).
dotenv.config({ path: path.join(STUDIO_DIR, '.env') });
dotenv.config({ path: path.resolve(STUDIO_DIR, '../api/.env') });

export function warn(msg: string) {
  console.warn(`\x1b[33m⚠ ${msg}\x1b[0m`);
}

/** Service-role Supabase client, or null (with a warning) when the env is missing. */
export function supabaseOrNull(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    warn('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set (manual-studio/.env or api/.env).');
    return null;
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Creates the public "manuals" bucket when it does not exist yet. */
export async function ensureBucket(sb: SupabaseClient) {
  const { data } = await sb.storage.getBucket(BUCKET);
  if (data) {
    if (!data.public) warn(`Bucket "${BUCKET}" exists but is not public — the app needs public URLs.`);
    return;
  }
  const { error } = await sb.storage.createBucket(BUCKET, { public: true });
  if (error && !/already exists/i.test(error.message)) throw error;
  console.log(`Created public bucket "${BUCKET}".`);
}

/** cacheControl: max-age in seconds (default one hour). */
export async function uploadFile(sb: SupabaseClient, storagePath: string, file: string, contentType: string, cacheControl = '3600') {
  const { error } = await sb.storage.from(BUCKET).upload(storagePath, fs.readFileSync(file), {
    contentType,
    upsert: true,
    cacheControl,
  });
  if (error) throw new Error(`upload ${storagePath}: ${error.message}`);
}
