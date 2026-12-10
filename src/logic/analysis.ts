import type { AppData } from '../types';
import { ANALYSIS_SCHEMA, ParseError, arr, obj, oneOf, productsText, profileText, readJsonAnswer, routineText, str } from './claude';
import { evaluateProduct, mean, phaseOn, REC_LABEL } from './evaluate';
import { addDays, toDay, weekday } from './dates';

/**
 * "Deep trend analysis" handoff: a compact summary of check-ins, products and dates,
 * pasted into Claude, which answers with JSON the app shows as a card.
 */

export type Priority = 'high' | 'medium' | 'low';
export type ProductVerdict = 'working' | 'unclear' | 'not-working' | 'irritating';

export interface ClaudeAnalysis {
  schema: string;
  summary_he: string;
  products: { name: string; verdict: ProductVerdict; recommendation: 'continue' | 'wait' | 'swap' | 'stop'; explanation_he: string }[];
  patterns_he: string[];
  suggestions: { title_he: string; detail_he: string; priority: Priority }[];
  nextExperiment?: { title_he: string; detail_he: string; weeks?: number };
  warnings_he: string[];
}

const f1 = (x: number) => (Number.isFinite(x) ? (Math.round(x * 10) / 10).toString() : '');

/** Weekly rows (weeks start Sunday), oldest first, as CSV. */
export function weeklyCsv(data: AppData, weeks = 16, today = toDay()): string {
  const start = addDays(addDays(today, -weekday(today)), -7 * (weeks - 1));
  const rows = ['week_start,days,pimples,red,white,comedones,tone,spots,glow,sleep,stress,sun_days,irritation_days,dryness_days,pre_period_days,firmness,texture,under_eye'];
  for (let w = start; w <= today; w = addDays(w, 7)) {
    const end = addDays(w, 6);
    const ds = Object.values(data.daily).filter((c) => c.date >= w && c.date <= end);
    const wk = Object.values(data.weekly).filter((c) => c.date >= w && c.date <= end);
    if (!ds.length && !wk.length) continue;
    const avg = (f: (c: (typeof ds)[number]) => number) => f1(mean(ds.map(f)));
    const count = (f: (c: (typeof ds)[number]) => boolean) => ds.filter(f).length;
    const wAvg = (f: (c: (typeof wk)[number]) => number) => f1(mean(wk.map(f)));
    rows.push(
      [
        w,
        ds.length,
        avg((c) => c.white + c.red),
        avg((c) => c.red),
        avg((c) => c.white),
        avg((c) => c.comedones),
        avg((c) => c.tone),
        avg((c) => c.spots),
        avg((c) => c.glow),
        avg((c) => c.sleep),
        avg((c) => c.stress),
        count((c) => c.sun),
        count((c) => c.tags.some((t) => t === 'irritation' || t === 'burning' || t === 'redness')),
        count((c) => c.tags.includes('dryness')),
        count((c) => phaseOn(data, c.date) === 'pre'),
        wAvg((c) => c.firmness),
        wAvg((c) => c.texture),
        wAvg((c) => c.underEye),
      ].join(','),
    );
  }
  return rows.join('\n');
}

export function buildAnalysisPrompt(data: AppData, today = toDay()): string {
  const evals = data.products
    .filter((p) => p.status === 'active' || p.status === 'paused' || p.status === 'finished')
    .map((p) => {
      const e = evaluateProduct(data, p.id, today);
      return `- ${p.name} [${p.status}${p.startDate ? `, ${p.startDate}` : ''}${p.stopDate ? ` → ${p.stopDate}` : ''}]: ${e.headline}${e.recommendation !== 'none' ? ` → ${REC_LABEL[e.recommendation]}` : ''}`;
    });
  const plans = data.plans
    .filter((c) => c.status !== 'cancelled')
    .map((c) => `- [${c.status}] ${c.title}${c.startDate ? ` (from ${c.startDate}${c.endDate ? ` to ${c.endDate}` : ''})` : ''}${c.conclusion ? `: ${c.conclusion}` : ''}`);
  const notes = Object.values(data.daily)
    .filter((c) => c.note && c.date >= addDays(today, -60))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((c) => `- ${c.date}: ${c.note}`);

  return `You are helping me understand my skincare tracking data. I log my skin every day in a personal app. Please look for real patterns and tell me what seems to work, without over-reading noise.

## My skin
${profileText(data.profile)}

## Products (with start/stop dates)
${productsText(data.products) || '- none'}

## Weekly routine
${routineText(data)}

## Planned changes and experiments
${plans.join('\n') || '- none'}

## The app's own evaluation (before/after, adjusted for cycle phase)
${evals.join('\n') || '- none'}

## Weekly averages (today is ${today})
Daily check-in scales are 1–5 where higher is ALWAYS better (tone, spots, glow, comedones, sleep, stress: 5 = calm). Pimples are counts per day (lower is better). "pre_period_days" = days in the week before a period, when acne often flares. Firmness, texture and under_eye come from a weekly check-in (1–5, higher is better).
\`\`\`csv
${weeklyCsv(data, 16, today)}
\`\`\`

## Period start dates
${data.cycle.periods.slice(-8).join(', ') || 'none logged'}
${notes.length ? `\n## My notes (last 60 days)\n${notes.join('\n')}` : ''}

## What I need
1. A short honest summary of how my skin is doing and what changed.
2. Per product: is it working, unclear, not working, or irritating, and what to do (continue / wait / swap / stop). Remember products started before tracking have no "before" data.
3. Patterns: cycle, sleep, stress, sun, specific changes.
4. Up to 5 practical suggestions, and the single best next experiment (one change at a time).
5. Anything worrying that needs a dermatologist.

## Answer format (strict)
Reply with ONLY one JSON code block (\`\`\`json … \`\`\`), no text before or after it:
- "schema": always "${ANALYSIS_SCHEMA}"
- "summary_he": 2–4 sentences
- "products": [{ "name": exact product name from my list, "verdict": "working" | "unclear" | "not-working" | "irritating", "recommendation": "continue" | "wait" | "swap" | "stop", "explanation_he": "…" }]
- "patterns_he": ["…"]
- "suggestions": [{ "title_he": "…", "detail_he": "…", "priority": "high" | "medium" | "low" }]
- "nextExperiment": { "title_he": "…", "detail_he": "…", "weeks": number } or null
- "warnings_he": ["…"] (empty if none)
Every field ending in "_he" is in simple Hebrew. If there is too little data to say something, say so instead of guessing.

This is for my personal tracking, not medical advice.`;
}

/** Validate and normalize Claude's analysis answer. Throws ParseError with a Hebrew message. */
export function parseClaudeAnalysis(text: string): ClaudeAnalysis {
  const r = readJsonAnswer(text);
  const schema = str(r.schema) ?? ANALYSIS_SCHEMA;
  if (schema.startsWith('hilaglows.product')) throw new ParseError('זו תשובה של סריקת מוצר, לא של ניתוח מעמיק. מדביקים אותה במסך הסריקה בלשונית מוצרים.');
  if (!schema.startsWith('hilaglows.analysis.')) throw new ParseError('זה לא נראה כמו תשובה לניתוח המעמיק. האם הודבקה התשובה הנכונה?');
  const summary = str(r.summary_he);
  if (!summary) throw new ParseError('בתשובה חסר הסיכום. אפשר לבקש מ-Claude לשלוח שוב את ה-JSON המלא.');
  const strings = (v: unknown) => arr(v).map(str).filter((x): x is string => !!x);
  const next = obj(r.nextExperiment);
  const weeks = Number(next.weeks);
  return {
    schema: ANALYSIS_SCHEMA,
    summary_he: summary,
    products: arr(r.products)
      .map((x) => {
        const o = obj(x);
        const name = str(o.name);
        return name
          ? {
              name,
              verdict: oneOf(o.verdict, ['working', 'unclear', 'not-working', 'irritating'] as const, 'unclear'),
              recommendation: oneOf(o.recommendation, ['continue', 'wait', 'swap', 'stop'] as const, 'wait'),
              explanation_he: str(o.explanation_he) ?? '',
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => !!x),
    patterns_he: strings(r.patterns_he),
    suggestions: arr(r.suggestions)
      .map((x) => {
        const o = typeof x === 'string' ? { title_he: x } : obj(x);
        const title = str(o.title_he);
        return title ? { title_he: title, detail_he: str(o.detail_he) ?? '', priority: oneOf(o.priority, ['high', 'medium', 'low'] as const, 'medium') } : null;
      })
      .filter((x): x is NonNullable<typeof x> => !!x),
    nextExperiment: str(next.title_he) ? { title_he: str(next.title_he)!, detail_he: str(next.detail_he) ?? '', weeks: Number.isFinite(weeks) && weeks > 0 && weeks <= 52 ? Math.round(weeks) : undefined } : undefined,
    warnings_he: strings(r.warnings_he),
  };
}
