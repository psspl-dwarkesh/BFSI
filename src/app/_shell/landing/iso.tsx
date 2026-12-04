// Isometric helpers for the welcome-page art.
// World units project to screen with a 30° isometric projection:
// +x runs down-right, +y runs down-left, +z runs up.

export const COS = Math.cos(Math.PI / 6);

export type V3 = [number, number, number];

/** Round to 2 decimals so the server and browser render identical attribute strings. */
export const r2 = (n: number) => Math.round(n * 100) / 100;

export function P(x: number, y: number, z = 0): [number, number] {
  return [r2((x - y) * COS), r2((x + y) * 0.5 - z)];
}

export function pts(list: V3[]): string {
  return list
    .map(([x, y, z]) => {
      const [a, b] = P(x, y, z);
      return `${a.toFixed(1)},${b.toFixed(1)}`;
    })
    .join(' ');
}

export interface BoxProps {
  x: number;
  y: number;
  z?: number;
  w: number;
  d: number;
  h: number;
  top?: string;
  left?: string;
  right?: string;
  stroke?: string;
}

/** A shaded isometric box: top, +y face (lower left), +x face (lower right). */
export function Box({ x, y, z = 0, w, d, h, top = '#ffffff', left = '#e8f0ef', right = '#d3e2e0', stroke = '#8fa9ab' }: BoxProps) {
  const t = z + h;
  return (
    <g stroke={stroke} strokeWidth={0.8} strokeLinejoin="round">
      <polygon points={pts([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, t], [x, y + d, t]])} fill={left} />
      <polygon points={pts([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, t], [x + w, y, t]])} fill={right} />
      <polygon points={pts([[x, y, t], [x + w, y, t], [x + w, y + d, t], [x, y + d, t]])} fill={top} />
    </g>
  );
}
