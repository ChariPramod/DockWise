import { isRecord } from '../../api/client';

/** A field of a model card, or undefined. The cards are loose records: every step can be missing. */
export function fieldOf(card: unknown, ...path: string[]): unknown {
  return path.reduce<unknown>((value, key) => (isRecord(value) ? value[key] : undefined), card);
}

export function figureOf(card: unknown, ...path: string[]): number | null {
  const value = fieldOf(card, ...path);
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
