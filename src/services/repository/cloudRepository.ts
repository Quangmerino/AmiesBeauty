import { LocalRepository } from './localRepository';

/**
 * CloudRepository adapter placeholder for Firebase Firestore / Supabase.
 * Automatically falls back to LocalRepository (IndexedDB) when cloud env vars
 * (VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY or VITE_FIREBASE_API_KEY) are not configured.
 */
export function hasCloudConfig(): boolean {
  const env = import.meta.env;
  const hasSupabase = Boolean(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY);
  const hasFirebase = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID);
  return hasSupabase || hasFirebase;
}

export class CloudRepository extends LocalRepository {
  // Extend and override CRUD methods here with Firestore/Supabase SDK calls
  // once cloud credentials are provisioned in .env.local or GitHub Secrets.
}
