import type { AppSettings, ServiceTemplate, SpaProduct } from '../types/models';
import { stripUndefined } from './firestore.ts';

export function publicContact({spaName, spaPhone, spaZaloPhone, spaAddress}: AppSettings) {
  return stripUndefined({ spaName, spaPhone, spaZaloPhone, spaAddress: spaAddress || '' });
}

export function publicService(item: ServiceTemplate) {
  const { id, name, category, defaultPrice, defaultSessions, durationMinutes,
    publicDescription, imageUrl, displayPriority, publicOffers } = item;
  return stripUndefined({ id, name, category, defaultPrice, defaultSessions, durationMinutes,
    publicDescription, imageUrl, displayPriority: displayPriority || 0, publicOffers });
}

export function publicProduct(item: SpaProduct) {
  const { id, name, category, description, price, size, imageUrl, displayPriority } = item;
  return stripUndefined({ id, name, category, description, price, size, imageUrl,
    displayPriority: displayPriority || 0 });
}

export type CatalogGroup = 'contact' | 'services' | 'products';
export type PublicItem = Record<string, unknown>;

export function canonical(value: unknown): string | undefined {
  return JSON.stringify(value, (_, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(k => [k, item[k]]))
      : item
  );
}

export function catalogChanges(expected: Map<string, PublicItem>, current: Map<string, PublicItem>) {
  const ids = new Set([...expected.keys(), ...current.keys()]);
  return [...ids].filter(id => canonical(expected.get(id)) !== canonical(current.get(id)));
}
