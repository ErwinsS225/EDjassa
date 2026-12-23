import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
const supabasePublishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) || '';

function isPlaceholderValue(value: string): boolean {
  const v = value.trim().toLowerCase();
  if (!v) return true;
  return (
    v.includes('votre_projet') ||
    v.includes('votre-projet') ||
    v.includes('votre_') ||
    v.includes('your_project') ||
    v.includes('your-project') ||
    v.includes('placeholder') ||
    v.includes('example.supabase.co') ||
    v.includes('<') ||
    v.includes('>')
  );
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseBrowserConfigured =
  !isPlaceholderValue(supabaseUrl) &&
  !isPlaceholderValue(supabasePublishableKey) &&
  isValidHttpUrl(supabaseUrl);

export const supabaseBrowser = isSupabaseBrowserConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
