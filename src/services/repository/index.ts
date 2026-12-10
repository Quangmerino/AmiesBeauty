import { CloudRepository, hasCloudConfig } from './cloudRepository';
import { LocalRepository } from './localRepository';
import type { DataRepository } from './types';

export type { DataRepository };

let instance: DataRepository | null = null;

export function getRepository(): DataRepository {
  if (!instance) {
    instance = hasCloudConfig() ? new CloudRepository() : new LocalRepository();
  }
  return instance;
}
