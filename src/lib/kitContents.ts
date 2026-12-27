export type KitContentItem = {
  name: string;
  volume?: string;
};

type KitSourceProduct = {
  kitContents?: KitContentItem[];
  features?: Array<{ title?: string; description?: string }>;
  description?: string;
};

const VOLUME_ITEM_RE = /([^،,.+]+?)\s*\((\d+(?:[.,]\d+)?\s*(?:مل|ملل|غ|جم|ml|g))\)/gi;

function cleanKitItemName(raw: string): string {
  return raw
    .replace(/^\s*(?:يحتوي على|يتضمن|يشمل|بالإضافة إلى|إضافة إلى|وكذلك|مع)\s+/u, '')
    .replace(/^\s*و(?=(?:ماء|غسول|مرطب|كريم|سيروم|جل|تونر|منظف|زيت|مقشر|قناع))/u, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseKitItemsFromText(text: string): KitContentItem[] {
  const items: KitContentItem[] = [];
  const matches = text.matchAll(VOLUME_ITEM_RE);
  for (const match of matches) {
    const name = cleanKitItemName(match[1] || '');
    const volume = (match[2] || '').replace(/\s+/g, ' ').trim();
    if (name && volume) {
      items.push({ name, volume });
    }
  }
  return items.length >= 2 ? items : [];
}

export function resolveKitContents(product: KitSourceProduct): KitContentItem[] {
  if (Array.isArray(product.kitContents) && product.kitContents.length > 0) {
    const normalized = product.kitContents
      .filter((item) => item && typeof item.name === 'string' && item.name.trim())
      .map((item) => ({
        name: item.name.trim(),
        volume: typeof item.volume === 'string' && item.volume.trim() ? item.volume.trim() : undefined,
      }));
    if (normalized.length > 0) return normalized;
  }

  if (Array.isArray(product.features)) {
    for (const feature of product.features) {
      if (!feature?.description) continue;
      const parsed = parseKitItemsFromText(feature.description);
      if (parsed.length >= 2) return parsed;
    }
  }

  if (typeof product.description === 'string' && product.description.trim()) {
    const parsed = parseKitItemsFromText(product.description);
    if (parsed.length >= 2) return parsed;
  }

  return [];
}
