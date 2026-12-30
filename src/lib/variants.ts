export type ProductColorVariant = {
  name: string;
  hex: string;
  imageIndex?: number | null;
  available?: boolean;
};

export type ProductSizeVariant = {
  name: string;
  available?: boolean;
};

export type ProductVariantsConfig = {
  colorsEnabled?: boolean;
  colorLabel?: string;
  colors?: ProductColorVariant[];
  sizesEnabled?: boolean;
  sizeLabel?: string;
  sizes?: ProductSizeVariant[];
};

export type NormalizedProductVariants = {
  colorsEnabled: boolean;
  colorLabel: string;
  colors: Array<{
    name: string;
    hex: string;
    imageIndex: number | null;
    available: boolean;
  }>;
  sizesEnabled: boolean;
  sizeLabel: string;
  sizes: Array<{
    name: string;
    available: boolean;
  }>;
  hasColors: boolean;
  hasSizes: boolean;
  hasAny: boolean;
};

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function normalizeProductVariants(raw: unknown): NormalizedProductVariants {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as ProductVariantsConfig)
    : {};

  const colorLabel = typeof source.colorLabel === 'string' && source.colorLabel.trim()
    ? source.colorLabel.trim().slice(0, 60)
    : 'اللون';
  const sizeLabel = typeof source.sizeLabel === 'string' && source.sizeLabel.trim()
    ? source.sizeLabel.trim().slice(0, 60)
    : 'المقاس';

  const seenColors = new Set<string>();
  const colors = Array.isArray(source.colors)
    ? source.colors
        .map((item) => {
          const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 60) : '';
          if (!name) return null;
          const key = name.toLowerCase();
          if (seenColors.has(key)) return null;
          seenColors.add(key);
          const hex = typeof item?.hex === 'string' && HEX_COLOR_RE.test(item.hex.trim())
            ? item.hex.trim()
            : '#111827';
          const rawIdx = item?.imageIndex;
          const imageIndex = rawIdx !== null && rawIdx !== undefined && String(rawIdx) !== '' && Number.isInteger(Number(rawIdx)) && Number(rawIdx) >= 0 && Number(rawIdx) < 6
            ? Number(rawIdx)
            : null;
          return {
            name,
            hex,
            imageIndex,
            available: item?.available !== false,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : [];

  const seenSizes = new Set<string>();
  const sizes = Array.isArray(source.sizes)
    ? source.sizes
        .map((item) => {
          const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 60) : '';
          if (!name) return null;
          const key = name.toLowerCase();
          if (seenSizes.has(key)) return null;
          seenSizes.add(key);
          return {
            name,
            available: item?.available !== false,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : [];

  const colorsEnabled = Boolean(source.colorsEnabled);
  const sizesEnabled = Boolean(source.sizesEnabled);
  const hasColors = colorsEnabled && colors.length > 0;
  const hasSizes = sizesEnabled && sizes.length > 0;

  return {
    colorsEnabled,
    colorLabel,
    colors,
    sizesEnabled,
    sizeLabel,
    sizes,
    hasColors,
    hasSizes,
    hasAny: hasColors || hasSizes,
  };
}

export function getDefaultVariantSelection(variants: NormalizedProductVariants): {
  color: string;
  size: string;
  colorImageIndex: number | null;
} {
  const firstColor = variants.hasColors
    ? (variants.colors.find((c) => c.available) || variants.colors[0])
    : null;
  const firstSize = variants.hasSizes
    ? (variants.sizes.find((s) => s.available) || variants.sizes[0])
    : null;
  return {
    color: firstColor && firstColor.available ? firstColor.name : '',
    size: firstSize && firstSize.available ? firstSize.name : '',
    colorImageIndex: firstColor && firstColor.available ? firstColor.imageIndex : null,
  };
}

export function formatVariantSummary(color?: string, size?: string): string {
  const parts = [
    typeof color === 'string' ? color.trim() : '',
    typeof size === 'string' ? size.trim() : '',
  ].filter(Boolean);
  return parts.join(' / ');
}

export function validateSelectedVariant(
  rawVariants: unknown,
  selectedColor: unknown,
  selectedSize: unknown,
): {
  valid: boolean;
  error?: string;
  color: string;
  size: string;
  variant: string;
} {
  const variants = normalizeProductVariants(rawVariants);
  let color = '';
  let size = '';

  if (variants.hasColors) {
    const requested = typeof selectedColor === 'string' ? selectedColor.trim() : '';
    const match = variants.colors.find((c) => c.name === requested && c.available);
    if (!match) {
      return {
        valid: false,
        error: `يرجى اختيار ${variants.colorLabel} متوفر للمنتج.`,
        color: '',
        size: '',
        variant: '',
      };
    }
    color = match.name;
  }

  if (variants.hasSizes) {
    const requested = typeof selectedSize === 'string' ? selectedSize.trim() : '';
    const match = variants.sizes.find((s) => s.name === requested && s.available);
    if (!match) {
      return {
        valid: false,
        error: `يرجى اختيار ${variants.sizeLabel} متوفر للمنتج.`,
        color: '',
        size: '',
        variant: '',
      };
    }
    size = match.name;
  }

  return {
    valid: true,
    color,
    size,
    variant: formatVariantSummary(color, size),
  };
}
