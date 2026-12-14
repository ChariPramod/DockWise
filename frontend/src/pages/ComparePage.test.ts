import { describe, expect, it } from 'vitest';
import { compareResponse } from '../test/fixtures';
import { MAX_PORTS, pairRows, parseSelection } from './ComparePage';

describe('parseSelection', () => {
  it('trims, drops empties and duplicates, and keeps at most four ports', () => {
    expect(parseSelection(' savannah, ,charleston,savannah ')).toEqual(['savannah', 'charleston']);
    expect(parseSelection('a,b,c,d,e')).toHaveLength(MAX_PORTS);
    expect(parseSelection(null)).toEqual([]);
  });
});

describe('pairRows', () => {
  it('pairs rows with the keys asked for, in order, skipping keys the API could not match', () => {
    const data = { ...compareResponse, not_found: [{ query: 'atlantis', candidates: [] }] };
    const paired = pairRows(['SAV', 'atlantis', 'Charleston'], data);
    expect(paired.get('SAV')?.slug).toBe('savannah');
    expect(paired.get('Charleston')?.slug).toBe('charleston');
    expect(paired.has('atlantis')).toBe(false);
  });
});
