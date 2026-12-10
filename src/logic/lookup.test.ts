import { describe, expect, it } from 'vitest';
import { decoderUrl, fromObf, fromObfSearch, guessCategory, normalizeBarcode } from './lookup';

const inci = 'Aqua/Water/Eau, Cocamidopropyl Hydroxysultaine, Glycerin, Sodium Lauroyl Sarcosinate, Niacinamide, Ceramide NP';

describe('lookup', () => {
  it('links to the INCIDecoder search', () => {
    expect(decoderUrl(' La Roche-Posay Effaclar Duo ')).toBe('https://inkeedecoder.com/search?query=La%20Roche-Posay%20Effaclar%20Duo');
  });
  it('cleans barcodes', () => {
    expect(normalizeBarcode(' 3606 0005 37750 ')).toBe('3606000537750');
    expect(normalizeBarcode('123')).toBeNull();
  });
  it('guesses the product type', () => {
    expect(guessCategory('cleansers face-cleansers Foaming Facial Cleanser')).toBe('cleanser');
    expect(guessCategory('Anthelios UVMune 400 SPF50+ Fluid')).toBe('spf');
    expect(guessCategory('Moisturizing Cream')).toBe('moisturizer');
    expect(guessCategory('Niacinamide 10% + Zinc 1% serum')).toBe('serum');
    expect(guessCategory('Oil-free gel cream')).toBe('moisturizer');
    expect(guessCategory('Rosehip Seed Oil')).toBe('oil');
    expect(guessCategory('Eye Cream')).toBe('eye');
    expect(guessCategory('Something')).toBeUndefined();
  });
  it('reads a database record', () => {
    const p = fromObf({ code: '3606000537750', product_name: 'Foaming Facial Cleanser', brands: 'CeraVe, L’Oréal', quantity: '236 ml', ingredients_text: 'Ingredients: ' + inci, categories_tags: ['en:cleansers'] });
    expect(p).toEqual({ code: '3606000537750', name: 'Foaming Facial Cleanser', brand: 'CeraVe', quantity: '236 ml', inci, category: 'cleanser' });
    expect(fromObf({ product_name: 'X', ingredients_text: 'Niacinamide 10%' })!.inci).toBeUndefined();
    expect(fromObf({ brands: 'X' })).toBeNull();
    expect(fromObf(undefined)).toBeNull();
  });
  it('puts results with ingredients first, without repeats', () => {
    const r = fromObfSearch({
      products: [
        { product_name: 'Foaming Facial Cleanser', brands: 'CeraVe' },
        { product_name: 'Foaming Facial Cleanser', brands: 'Cerave' },
        { product_name: 'Foaming Facial Cleanser', brands: 'CeraVe', ingredients_text: inci },
        { product_name: 'Foaming Facial Cleanser', brands: 'CeraVe', ingredients_text: inci },
      ],
    });
    expect(r.map((p) => !!p.inci)).toEqual([true, false]);
  });
});
