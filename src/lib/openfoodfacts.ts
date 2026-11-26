import { ALLERGENS } from './allergens';
import type { Family } from './types';
import { normalize } from './format';

export interface OffProduct {
  name: string;
  image_url: string | null;
  allergens: string[];
  categories: string[];
}

/** Busca un código de barras en Open Food Facts. Solo se envía el código. */
export async function lookupBarcode(code: string): Promise<OffProduct | null> {
  const fields = 'product_name,product_name_es,brands,quantity,image_front_small_url,image_front_url,allergens_tags,categories_tags';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`,
      { signal: ctrl.signal },
    );
    if (!res.ok) return null;
    const json = await res.json();
    if (json.status !== 1 || !json.product) return null;
    const p = json.product;
    const base: string = (p.product_name_es || p.product_name || '').trim();
    const brand: string = (p.brands || '').split(',')[0]?.trim() ?? '';
    let name = base;
    if (brand && !normalize(base).includes(normalize(brand))) name = base ? `${base} ${brand}` : brand;
    if (p.quantity && name) name = `${name} ${String(p.quantity).trim()}`;
    const known = new Set(ALLERGENS.map((a) => a.tag));
    return {
      name,
      image_url: p.image_front_small_url || p.image_front_url || null,
      allergens: ((p.allergens_tags as string[]) || []).filter((t) => known.has(t)),
      categories: (p.categories_tags as string[]) || [],
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const FAMILY_HINTS: [RegExp, string][] = [
  [/fruit|vegetable|legume|salad|potato/, 'frutas y verduras'],
  [/meat|fish|seafood|poultry|sausage|ham|charcuterie/, 'carne y pescado'],
  [/dair|milk|cheese|yogurt|egg|butter|cream/, 'lacteos y huevos'],
  [/bread|biscuit|pastr|cake|chocolate|cookie|confection|sweet/, 'panaderia y dulces'],
  [/frozen/, 'congelados'],
  [/beverage|drink|water|juice|wine|beer|coffee|tea|soda/, 'bebidas'],
  [/pasta|rice|cereal|canned|sauce|oil|condiment|spice|flour|sugar|snack|legume/, 'despensa'],
];

/** Intenta adivinar la familia a partir de las categorías de Open Food Facts */
export function guessFamily(categories: string[], families: Family[]): string | null {
  const cats = categories.join(' ');
  for (const [re, fam] of FAMILY_HINTS) {
    if (re.test(cats)) {
      const f = families.find((x) => normalize(x.name) === fam);
      if (f) return f.id;
    }
  }
  return null;
}
