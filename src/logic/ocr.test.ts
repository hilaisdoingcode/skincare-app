import { describe, expect, it } from 'vitest';
import { cleanOcrText } from './ocr';

describe('cleanOcrText', () => {
  it('joins broken words and lines', () => {
    expect(cleanOcrText('Aqua,Glycerin , Niacin-\namide, Sodium\nhyaluronate')).toBe('Aqua, Glycerin, Niacinamide, Sodium hyaluronate');
  });
});

import { inciFromText } from './ocr';
describe('inciFromText', () => {
  it('drops the text before "Ingredients:"', () => {
    expect(inciFromText('Made in Korea\nINGREDIENTS: Aqua, Glycerin,\nNiacinamide.')).toBe('Aqua, Glycerin, Niacinamide');
    expect(inciFromText('Aqua, Glycerin')).toBe('Aqua, Glycerin');
  });
});
