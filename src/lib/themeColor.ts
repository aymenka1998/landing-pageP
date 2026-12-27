const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const value = String(hex || '').trim();
  if (!HEX_COLOR_RE.test(value)) return null;
  const raw = value.slice(1);
  const full = raw.length === 3
    ? raw.split('').map((ch) => ch + ch).join('')
    : raw;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function relativeLuminance(rgb: { r: number; g: number; b: number }): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const rgbA = parseHexRgb(hexA);
  const rgbB = parseHexRgb(hexB);
  if (!rgbA || !rgbB) return 0;
  const lumA = relativeLuminance(rgbA);
  const lumB = relativeLuminance(rgbB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function resolveAccessibleBrandColor(
  themeColor: string | undefined,
  fallback = '#0f766e',
  minWhiteContrast = 4.5,
): string {
  const candidate = String(themeColor || '').trim();
  if (!parseHexRgb(candidate)) return fallback;
  const contrastWithWhite = getContrastRatio(candidate, '#ffffff');
  if (contrastWithWhite < minWhiteContrast) return fallback;
  return candidate;
}
