export type BackendKind = 'local' | 'supabase';

export interface StorageConfig {
  backend: BackendKind;
  supabaseUrl: string;
  supabaseKey: string;
}

const KEY = 'vehicle-log:storage';

/** The saved choice, else on-device storage. */
export function loadConfig(): StorageConfig {
  const fallback: StorageConfig = { backend: 'local', supabaseUrl: '', supabaseKey: '' };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<StorageConfig> | null;
    if (!saved) return fallback;
    return {
      backend: saved.backend === 'supabase' ? 'supabase' : 'local',
      supabaseUrl: saved.supabaseUrl ?? '',
      supabaseKey: saved.supabaseKey ?? '',
    };
  } catch {
    return fallback;
  }
}

export function saveConfig(config: StorageConfig): void {
  localStorage.setItem(KEY, JSON.stringify(config));
}
