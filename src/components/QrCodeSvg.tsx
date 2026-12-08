interface QrCodeSvgProps {
  value: string;
  size?: number;
}

/**
 * Deterministic visual QR matrix SVG for referral sharing.
 */
export function QrCodeSvg({ value, size = 128 }: QrCodeSvgProps) {
  const grid = 21;
  const cells: boolean[][] = Array.from({ length: grid }, () => Array(grid).fill(false));

  const placeFinder = (rowOffset: number, colOffset: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        cells[rowOffset + r][colOffset + c] = isBorder || isCenter;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, grid - 7);
  placeFinder(grid - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= grid - 8;
      const inBottomLeft = r >= grid - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      cells[r][c] = (hash & 1) === 1;
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${grid + 2} ${grid + 2}`}
      className="rounded-xl bg-white p-1.5 shadow-sm"
      role="img"
      aria-label={`QR Code para ${value}`}
    >
      <rect width={grid + 2} height={grid + 2} fill="#FFFFFF" />
      {cells.map((row, r) =>
        row.map((active, c) =>
          active ? (
            <rect key={`${r}-${c}`} x={c + 1} y={r + 1} width={1} height={1} fill="#090B10" />
          ) : null
        )
      )}
    </svg>
  );
}
