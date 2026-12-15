import { randomUUID } from 'expo-crypto';
import { openDatabaseAsync } from 'expo-sqlite';

import type { KeyValueStore } from './persistence';
import { createResearchStorage } from './researchStorage';

export function appStorage(legacy: KeyValueStore) {
  return createResearchStorage(legacy, () => openDatabaseAsync('plasmapro.db'), randomUUID);
}
