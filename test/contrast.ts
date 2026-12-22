/** The red, green, and blue channels of a `#rrggbb` color, from 0 to 255. */
function channels(hex: string) {
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
}

/** WCAG relative luminance of a `#rrggbb` color, so "darker" has one meaning in every test. */
export function luminance(hex: string) {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio between two `#rrggbb` colors. */
export function contrast(a: string, b: string) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

/** The color that `top`, drawn at `opacity`, shows over `bottom`. */
export function mix(top: string, bottom: string, opacity: number) {
  const under = channels(bottom);
  return `#${channels(top)
    .map((value, i) =>
      Math.round(opacity * value + (1 - opacity) * under[i])
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}
