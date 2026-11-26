/** Los 14 alérgenos de declaración obligatoria en la UE, con su etiqueta de Open Food Facts */
export const ALLERGENS: { tag: string; label: string }[] = [
  { tag: 'en:gluten', label: 'Gluten' },
  { tag: 'en:milk', label: 'Lácteos' },
  { tag: 'en:eggs', label: 'Huevo' },
  { tag: 'en:nuts', label: 'Frutos de cáscara' },
  { tag: 'en:peanuts', label: 'Cacahuete' },
  { tag: 'en:soybeans', label: 'Soja' },
  { tag: 'en:fish', label: 'Pescado' },
  { tag: 'en:crustaceans', label: 'Crustáceos' },
  { tag: 'en:molluscs', label: 'Moluscos' },
  { tag: 'en:celery', label: 'Apio' },
  { tag: 'en:mustard', label: 'Mostaza' },
  { tag: 'en:sesame-seeds', label: 'Sésamo' },
  { tag: 'en:sulphur-dioxide-and-sulphites', label: 'Sulfitos' },
  { tag: 'en:lupin', label: 'Altramuz' },
];

const LABELS = new Map(ALLERGENS.map((a) => [a.tag, a.label]));
export const allergenLabel = (tag: string) => LABELS.get(tag) ?? tag.replace(/^\w+:/, '');

export function conflicts(productAllergens: string[], avoid: string[] | undefined) {
  if (!avoid?.length) return [];
  return productAllergens.filter((a) => avoid.includes(a));
}
