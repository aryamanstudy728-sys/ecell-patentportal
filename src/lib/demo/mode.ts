import { ENV } from '../../config/env';

/**
 * Demo (portfolio) mode flag.
 *
 * Demo mode is ON by default, and is OFF only when VITE_DEMO_MODE is exactly
 * "false". It is also ON when VITE_SUPABASE_URL is missing entirely (a
 * deployment without keys never touches the network).
 *
 * When OFF, the app talks to the real Supabase backend exactly as before.
 */
export function isDemoMode(): boolean {
  if (ENV.DEMO_MODE) return true;
  if (!import.meta.env.VITE_SUPABASE_URL) return true;
  return false;
}

export const DEMO_SEED_VERSION = 3;
