import { describe, expect, it } from 'vitest';
import { emptyData } from '../data/defaults';
import { buildAnalysisPrompt, parseClaudeAnalysis, weeklyCsv } from './analysis';
import { ANALYSIS_SCHEMA, parseClaudeProduct } from './claude';

const answer = {
  schema: ANALYSIS_SCHEMA,
  summary_he: 'העור יציב.',
  products: [{ name: 'Azelaic', verdict: 'Working', recommendation: 'continue', explanation_he: 'עוזר' }, { verdict: 'unclear' }],
  patterns_he: ['יותר פצעונים לפני מחזור', ''],
  suggestions: ['לישון יותר', { title_he: 'ניסוי', detail_he: 'x', priority: 'urgent' }],
  nextExperiment: { title_he: 'להפסיק טונר', detail_he: 'ל-4 שבועות', weeks: '4' },
  warnings_he: [],
};

describe('parseClaudeAnalysis', () => {
  it('parses and normalizes', () => {
    const r = parseClaudeAnalysis('Sure!\n```json\n' + JSON.stringify(answer) + '\n```');
    expect(r.products).toEqual([{ name: 'Azelaic', verdict: 'working', recommendation: 'continue', explanation_he: 'עוזר' }]);
    expect(r.patterns_he).toEqual(['יותר פצעונים לפני מחזור']);
    expect(r.suggestions).toEqual([
      { title_he: 'לישון יותר', detail_he: '', priority: 'medium' },
      { title_he: 'ניסוי', detail_he: 'x', priority: 'medium' },
    ]);
    expect(r.nextExperiment).toEqual({ title_he: 'להפסיק טונר', detail_he: 'ל-4 שבועות', weeks: 4 });
  });
  it('allows no next experiment', () => {
    expect(parseClaudeAnalysis(JSON.stringify({ ...answer, nextExperiment: null })).nextExperiment).toBeUndefined();
  });
  it('tells product and analysis answers apart, in Hebrew', () => {
    expect(() => parseClaudeAnalysis('{"schema":"hilaglows.product.v1","product":{"name":"x"}}')).toThrow(/סריקת מוצר/);
    expect(() => parseClaudeProduct(JSON.stringify(answer))).toThrow(/ניתוח מעמיק/);
    expect(() => parseClaudeAnalysis('{"schema":"hilaglows.analysis.v1"}')).toThrow(/הסיכום/);
    expect(() => parseClaudeAnalysis('')).toThrow(/לא הודבק/);
  });
});

describe('buildAnalysisPrompt', () => {
  it('summarizes weeks as CSV and includes the schema', () => {
    const d = emptyData();
    for (let i = 0; i < 10; i++) {
      const date = `2027-01-${String(3 + i).padStart(2, '0')}`;
      d.daily[date] = { date, white: 1, red: 3, tone: 3, spots: 3, glow: 4, comedones: 3, sleep: 4, stress: 4, sun: i === 0, tags: i === 1 ? ['dryness'] : [], savedAt: '' };
    }
    const csv = weeklyCsv(d, 4, '2027-01-12').split('\n');
    expect(csv).toHaveLength(3);
    expect(csv[1]).toBe('2027-01-03,7,4,3,1,3,3,3,4,4,4,1,0,1,0,,,');
    const text = buildAnalysisPrompt(d, '2027-01-12');
    expect(text).toContain(ANALYSIS_SCHEMA);
    expect(text).toContain('```csv');
  });
});
