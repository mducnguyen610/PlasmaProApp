import type { KeyValueStore } from './persistence';

export function appStorage(legacy: KeyValueStore) {
  return { storage: legacy, needsImport: () => false };
}
