import {useMemo} from 'react';
import qrcode from 'qrcode-generator';

type Props = {text: string; size?: number; label: string};

/** A QR code drawn as SVG on the device. No network, works offline. */
export function QrCode({text, size = 180, label}: Props) {
  const cells = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c},${r}h1v1h-1z`;
    return {n, d};
  }, [text]);
  const q = 2; // quiet zone
  return (
    <svg className="qr" width={size} height={size} viewBox={`${-q} ${-q} ${cells.n + q * 2} ${cells.n + q * 2}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect x={-q} y={-q} width={cells.n + q * 2} height={cells.n + q * 2} fill="#fff" />
      <path d={cells.d} fill="#000" />
    </svg>
  );
}
