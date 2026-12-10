import { describe, expect, it } from 'vitest';
import { matchInci, productActiveIds, splitInci } from './inci';

describe('matchInci', () => {
  it('splits a typical list', () => {
    expect(splitInci('Ingredients: Aqua (Water), Glycerin, Niacinamide.')).toEqual(['aqua (water)', 'glycerin', 'niacinamide']);
  });

  it('finds actives with their INCI names', () => {
    const ids = matchInci('Water, Sodium Ascorbyl Phosphate, Sodium Hyaluronate, Ceramide NP, Panthenol, Salicylic Acid').map((m) => m.id);
    expect(ids).toEqual(['vitc-deriv', 'hyaluronic', 'ceramides', 'panthenol', 'salicylic']);
  });

  it('prefers the longest match', () => {
    expect(matchInci('3-O-Ethyl Ascorbic Acid')[0].id).toBe('vitc-deriv');
    expect(matchInci('Ascorbic Acid')[0].id).toBe('vitc-laa');
    expect(matchInci('Copper Tripeptide-1')[0].id).toBe('copper-peptides');
  });

  it('does not confuse similar names', () => {
    expect(matchInci('Ethylhexyl Salicylate').map((m) => m.id)).toEqual(['sunscreen']);
    expect(matchInci('Zinc Oxide').map((m) => m.id)).toEqual(['sunscreen']);
    expect(matchInci('Retinyl Palmitate').map((m) => m.id)).toEqual(['retinoid-gentle']);
    expect(matchInci('Sodium Lauryl Sulfate')).toEqual([]);
  });

  it('flags possible pore-cloggers', () => {
    expect(matchInci('Isopropyl Myristate, Cocos Nucifera Oil').map((m) => m.id)).toEqual(['ipm', 'coconut']);
  });

  it('merges hand-entered actives with the ingredient list', () => {
    expect(productActiveIds({ actives: [{ id: 'vitc', verified: false }], inci: 'Water, Ascorbyl Glucoside' })).toEqual(['vitc-deriv']);
  });
});
