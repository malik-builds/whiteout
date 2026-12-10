import {useEffect, useRef, useState} from 'react';

type Props = {onText: (text: string) => void; onClose: () => void};

type Detector = {detect: (source: HTMLVideoElement) => Promise<Array<{rawValue: string}>>};
type DetectorCtor = new (opts: {formats: string[]}) => Detector;

const SCAN_EVERY_MS = 250;

/**
 * Scans a neighbor's Whiteout Packet QR code with the camera. Works with no internet:
 * it uses the browser's built-in barcode detector when there is one, otherwise a small
 * bundled decoder (jsQR) that is precached with the app.
 */
export function QrScanner({onText, onClose}: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('Starting the camera');

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const canvas = document.createElement('canvas');

    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}, audio: false});
      } catch {
        setError('Camera not available. Allow camera access, or paste the packet text instead.');
        return;
      }
      const v = video.current;
      if (!v || stopped) return;
      v.srcObject = stream;
      await v.play().catch(() => undefined);
      setStatus('Point the camera at the QR code on their screen');
      const Native = (window as Window & {BarcodeDetector?: DetectorCtor}).BarcodeDetector;
      const native = Native ? new Native({formats: ['qr_code']}) : null;
      const jsQR = native ? null : (await import('jsqr')).default;
      const tick = async () => {
        if (stopped || !v.videoWidth) return schedule();
        try {
          let text: string | null = null;
          if (native) {
            text = (await native.detect(v))[0]?.rawValue ?? null;
          } else if (jsQR) {
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            const ctx = canvas.getContext('2d', {willReadFrequently: true});
            ctx?.drawImage(v, 0, 0);
            const img = ctx?.getImageData(0, 0, canvas.width, canvas.height);
            text = img ? jsQR(img.data, img.width, img.height)?.data ?? null : null;
          }
          if (text && /WO1/i.test(text)) {
            onText(text);
            return;
          }
          if (text) setStatus('That QR code is not a Whiteout packet');
        } catch {
          /* a bad frame: try the next one */
        }
        schedule();
      };
      const schedule = () => {
        timer = window.setTimeout(tick, SCAN_EVERY_MS);
      };
      schedule();
    };
    start();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onText]);

  return (
    <div className="scanner" role="dialog" aria-modal="true" aria-label="Scan a packet QR code">
      <div className="scanner-box">
        <video ref={video} className="scanner-video" muted playsInline />
        <div className="scanner-frame" aria-hidden="true" />
        <p className="scanner-status" role="status">{error ?? status}</p>
        <button type="button" className="btn" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
