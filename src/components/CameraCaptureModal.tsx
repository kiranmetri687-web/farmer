import React, { useRef, useState, useEffect } from 'react';
import { Camera, RefreshCw, CheckCircle, X, AlertTriangle } from 'lucide-react';

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (imageDataUrl: string) => void;
  productName: string;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({ isOpen, onClose, onCapture, productName }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCapturedImage(null);
      setCameraError(null);
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen]);

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err: any) {
      console.error('Camera access error:', err);
      setCameraError('Unable to access camera. Please check camera permissions in your browser settings.');
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setCapturedImage(dataUrl);
        stopCamera();
      }
    }
  };

  const retake = () => {
    setCapturedImage(null);
    startCamera();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between bg-emerald-700 px-6 py-4 text-white">
          <div className="flex items-center space-x-2">
            <Camera className="h-6 w-6" />
            <h3 className="text-lg font-bold">Live Camera Crop Capture</h3>
          </div>
          <button onClick={onClose} className="rounded-full p-1 text-emerald-100 hover:bg-emerald-600 transition">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {cameraError && (
            <div className="rounded-xl bg-amber-50 p-4 border border-amber-200 text-amber-800 text-sm flex items-start space-x-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Camera Access Notice</p>
                <p>{cameraError}</p>
              </div>
            </div>
          )}

          <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-slate-900 flex items-center justify-center shadow-inner">
            {!capturedImage ? (
              <video ref={videoRef} autoPlay playsInline className="h-full w-full object-cover" />
            ) : (
              <img src={capturedImage} alt="Captured Crop" className="h-full w-full object-cover" />
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {!capturedImage && !cameraError && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={capturePhoto}
                className="flex items-center space-x-2 rounded-full bg-emerald-600 px-8 py-3 font-bold text-white shadow-lg hover:bg-emerald-700 transition active:scale-95"
              >
                <Camera className="h-5 w-5" />
                <span>Capture Photograph</span>
              </button>
            </div>
          )}

          {capturedImage && (
            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                onClick={retake}
                className="flex-1 rounded-xl border border-slate-300 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition flex items-center justify-center space-x-2"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Retake Photo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCapture(capturedImage);
                  onClose();
                }}
                className="flex-1 rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white shadow-lg hover:bg-emerald-700 transition flex items-center justify-center space-x-2"
              >
                <CheckCircle className="h-4 w-4" />
                <span>Use This Photograph</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
