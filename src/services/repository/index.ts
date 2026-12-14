import { CloudRepository, hasCloudConfig } from './cloudRepository';
import type { DataRepository } from './types';

export { hasCloudConfig };
export type { DataRepository };

let instance: DataRepository | null = null;

export function getRepository(): DataRepository {
  if (!instance) {
    instance = new CloudRepository();
  }
  return instance;
}
