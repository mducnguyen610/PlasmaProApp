import type { KeyValueStore } from './persistence';

export function appStorage(legacy: KeyValueStore) {
  return { storage: legacy, database: async () => null, needsImport: () => false };
}
