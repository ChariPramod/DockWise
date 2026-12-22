import { describe, expect, it } from 'vitest';

const files = import.meta.glob<string>(['../**/*.{css,ts,tsx}', '!../**/*.test.*'], { query: '?raw', import: 'default', eager: true });
const texts = new Map(Object.entries(files).map(([file, text]) => [file, text.replace(/\/\*[\s\S]*?\*\//g, '')]));

describe('tokens', () => {
  it('reads the stylesheets', () => {
    expect(texts.get('./tokens.css')).toContain('--waiting:');
    expect(texts.size).toBeGreaterThan(40);
  });

  it('defines every custom property that a style or a component reads', () => {
    const defined = new Set<string>();
    for (const text of texts.values()) {
      for (const [, name] of text.matchAll(/(--[\w-]+)['"]?\s*:/g)) defined.add(name ?? '');
    }
    const unknown: string[] = [];
    for (const [file, text] of texts) {
      for (const [, name] of text.matchAll(/var\((--[\w-]+)/g)) if (!defined.has(name ?? '')) unknown.push(`${file}: ${name}`);
    }
    expect(unknown).toEqual([]);
  });

  it('gives every colour of the theme a light and a dark value', () => {
    const tokens = texts.get('./tokens.css') ?? '';
    const single = [...tokens.matchAll(/(--[\w-]+):\s*#[0-9a-f]{3,8};/gi)].map(([, name]) => name);
    // One grey works on both, and --surface-deep is only used on dark.
    expect(single.sort()).toEqual(['--line', '--surface-deep']);
  });

  it('asks no other site for a font or an image', () => {
    const outside = [...texts].filter(([file, text]) => file.endsWith('.css') && /(url\(|@import)\s*['"]?(https?:)?\/\//.test(text));
    expect(outside.map(([file]) => file)).toEqual([]);
  });
});
