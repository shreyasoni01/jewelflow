import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, X, Keyboard, AlertCircle, RefreshCw } from 'lucide-react';
import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { extractLookupCodeFromScan } from '../lib/barcodeGenerator';

interface BarcodeScannerModalProps {
  title?: string;
  subtitle?: string;
  onDetected: (code: string) => void;
  onClose: () => void;
}

export default function BarcodeScannerModal({
  title = 'Camera QR Code, Barcode & HUID Scanner',
  subtitle = 'Point your camera at a JewelFlow QR loop tag, BIS HUID, or barcode, or enter the code manually below.',
  onDetected,
  onClose,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const zxingControlsRef = useRef<IScannerControls | null>(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const [cameraStatus, setCameraStatus] = useState<'starting' | 'active' | 'unsupported' | 'error'>('starting');
  const [statusMessage, setStatusMessage] = useState('Initializing camera...');
  const [engineLabel, setEngineLabel] = useState<'Native BarcodeDetector' | 'ZXing Multi-Format' | ''>('');
  const [manualCode, setManualCode] = useState('');
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [retryToken, setRetryToken] = useState(0);

  const stopCamera = useCallback(() => {
    if (zxingControlsRef.current) {
      try {
        zxingControlsRef.current.stop();
      } catch {
        // ignore zxing stop error
      }
      zxingControlsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore track stop error
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const refreshCameraList = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      setCameras(videoInputs);
      if (!selectedDeviceId && videoInputs.length > 0) {
        const backCam = videoInputs.find((d) => /back|rear|environment/i.test(d.label));
        if (backCam) setSelectedDeviceId(backCam.deviceId);
      }
    } catch {
      // ignore enumeration error before permission grant
    }
  }, [selectedDeviceId]);

  useEffect(() => {
    let cancelled = false;
    let timerId: number | null = null;

    const handleCode = (raw: string) => {
      if (cancelled) return;
      const normalized = extractLookupCodeFromScan(raw);
      if (!normalized) return;
      cancelled = true;
      stopCamera();
      onDetectedRef.current(normalized);
    };

    const startScanner = async () => {
      stopCamera();
      setCameraStatus('starting');
      setStatusMessage('Initializing camera...');
      setEngineLabel('');

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraStatus('unsupported');
        setStatusMessage('Camera access is unavailable in this browser context. Enter the HUID or barcode manually.');
        return;
      }

      const BarcodeDetectorCtor = (window as unknown as {
        BarcodeDetector?: new (opts?: { formats?: string[] }) => {
          detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
        };
      }).BarcodeDetector;

      // Prefer native BarcodeDetector when available for low latency; otherwise use @zxing/browser
      if (BarcodeDetectorCtor) {
        try {
          const videoConstraints: MediaTrackConstraints = selectedDeviceId
            ? { deviceId: { exact: selectedDeviceId } }
            : { facingMode: { ideal: 'environment' } };
          const stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false,
          });

          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }

          streamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            await videoRef.current.play().catch(() => {});
          }
          await refreshCameraList();

          const detector = new BarcodeDetectorCtor({
            formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a'],
          });

          setEngineLabel('Native BarcodeDetector');
          setCameraStatus('active');
          setStatusMessage('Scanning... Hold barcode or HUID QR label steady in front of camera.');

          const scanFrame = async () => {
            if (cancelled || !videoRef.current) return;
            try {
              if (videoRef.current.readyState >= 2) {
                const codes = await detector.detect(videoRef.current);
                const raw = codes.find((c) => c.rawValue && c.rawValue.trim())?.rawValue?.trim();
                if (raw && !cancelled) {
                  handleCode(raw);
                  return;
                }
              }
            } catch {
              // ignore transient frame decode error
            }
            if (!cancelled) {
              timerId = window.setTimeout(scanFrame, 220);
            }
          };

          timerId = window.setTimeout(scanFrame, 250);
          return;
        } catch (err) {
          if (cancelled) return;
          setCameraStatus('error');
          setStatusMessage(
            err instanceof Error
              ? `Camera permission or hardware error: ${err.message}. Use Retry or manual entry below.`
              : 'Unable to start camera. Use Retry or manual entry below.'
          );
          return;
        }
      }

      // ZXing multi-format fallback (Chrome/Firefox/Safari without BarcodeDetector)
      try {
        if (!videoRef.current) return;
        const reader = new BrowserMultiFormatReader();
        const constraints: MediaStreamConstraints = {
          video: selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : { facingMode: { ideal: 'environment' } },
          audio: false,
        };

        const controls = await reader.decodeFromConstraints(constraints, videoRef.current, (result) => {
          if (result && !cancelled) {
            const rawText = result.getText()?.trim();
            if (rawText) {
              handleCode(rawText);
            }
          }
        });

        if (cancelled) {
          controls.stop();
          return;
        }

        zxingControlsRef.current = controls;
        if (videoRef.current?.srcObject instanceof MediaStream) {
          streamRef.current = videoRef.current.srcObject;
        }
        await refreshCameraList();

        setEngineLabel('ZXing Multi-Format');
        setCameraStatus('active');
        setStatusMessage('Scanning (ZXing)... Hold Code-128 barcode or QR label steady in front of camera.');
      } catch (err) {
        if (!cancelled) {
          setCameraStatus('error');
          setStatusMessage(
            err instanceof Error
              ? `Camera permission or hardware error: ${err.message}. Use Retry or manual entry below.`
              : 'Unable to start camera scanner. Use Retry or manual entry below.'
          );
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      stopCamera();
    };
  }, [selectedDeviceId, retryToken, stopCamera, refreshCameraList]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = extractLookupCodeFromScan(manualCode);
    if (!cleaned) return;
    stopCamera();
    onDetectedRef.current(cleaned);
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/65 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] rounded-xl border border-[#E6E0D4] dark:border-[#282C38] max-w-md w-full p-5 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#B68938]" />
              {title}
            </h3>
            <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-[#F3EFE6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {cameras.length > 1 && (
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-[#686259] dark:text-[#A39B8F] shrink-0">Camera:</label>
            <select
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              className="flex-1 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-1.5 text-xs focus:border-[#B68938] focus:outline-none"
            >
              <option value="">Default / Rear Camera</option>
              {cameras.map((cam, idx) => (
                <option key={cam.deviceId} value={cam.deviceId}>
                  {cam.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="relative rounded-lg overflow-hidden bg-[#12141A] border border-[#E6E0D4] dark:border-[#282C38] aspect-video flex items-center justify-center">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          {cameraStatus === 'active' && (
            <div className="pointer-events-none absolute inset-6 border-2 border-[#C99E4C]/80 rounded-lg" />
          )}
          {(cameraStatus === 'error' || cameraStatus === 'starting' || cameraStatus === 'unsupported') && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-xs text-white/85 bg-[#12141A]/80 gap-2.5">
              <AlertCircle className="w-6 h-6 text-[#E8C882]" />
              <p>{statusMessage}</p>
              {cameraStatus !== 'starting' && (
                <button
                  type="button"
                  onClick={() => setRetryToken((v) => v + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C99E4C] text-[#12141A] px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry Camera
                </button>
              )}
            </div>
          )}
        </div>

        {cameraStatus === 'active' && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#686259] dark:text-[#A39B8F]">
            <span>{statusMessage}</span>
            {engineLabel && (
              <span className="shrink-0 font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38]">
                {engineLabel}
              </span>
            )}
          </div>
        )}

        <form onSubmit={handleManualSubmit} className="space-y-2 pt-1 border-t border-[#E6E0D4] dark:border-[#282C38]">
          <label className="text-[11px] font-semibold flex items-center gap-1.5 text-[#686259] dark:text-[#A39B8F]">
            <Keyboard className="w-3.5 h-3.5 text-[#B68938]" />
            Manual Fallback / Handheld Scanner Input
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Enter QR Code (JF-...), HUID (e.g. A7K29P), or Barcode"
              className="flex-1 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs font-mono uppercase focus:border-[#B68938] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              Use Code
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
