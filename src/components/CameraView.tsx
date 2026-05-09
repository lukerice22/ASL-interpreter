import { useEffect, useRef } from 'react';
import type { NormalizedLandmark } from '../lib/HandDetector';
import type { HighlightState } from '../lib/letterFeedback';

const CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

const FINGER_TIPS = new Set([4, 8, 12, 16, 20]);

const HIGHLIGHT_COLORS: Record<HighlightState, string> = {
  correct: 'rgba(52, 168, 83, 1)',    // Google Green
  error:   'rgba(234, 67, 53, 1)',    // Google Red
  warning: 'rgba(251, 188, 5, 1)',    // Google Yellow
};

interface Props {
  videoRef: React.RefObject<HTMLVideoElement>;
  landmarks: NormalizedLandmark[] | null;
  pendingLetter: string | null;
  confidence: number;
  loading: boolean;
  error: string | null;
  landmarkHighlights?: Map<number, HighlightState>;
  letterStatus?: 'correct' | 'wrong' | null;
}

export function CameraView({
  videoRef, landmarks, pendingLetter, confidence, loading, error,
  landmarkHighlights, letterStatus,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video  = videoRef.current;
    if (!canvas || !video) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cW = canvas.clientWidth  || 640;
    const cH = canvas.clientHeight || 480;
    canvas.width  = cW;
    canvas.height = cH;

    ctx.clearRect(0, 0, cW, cH);
    if (!landmarks || video.videoWidth === 0) return;

    // Letterbox offset (video uses object-contain)
    const vAR = video.videoWidth / video.videoHeight;
    const cAR = cW / cH;
    let displayW: number, displayH: number, offX: number, offY: number;

    if (vAR > cAR) {
      displayW = cW; displayH = cW / vAR;
      offX = 0; offY = (cH - displayH) / 2;
    } else {
      displayH = cH; displayW = cH * vAR;
      offX = (cW - displayW) / 2; offY = 0;
    }

    // Mirror x to match CSS scaleX(-1) on the video
    const px = (lm: NormalizedLandmark) => (1 - lm.x) * displayW + offX;
    const py = (lm: NormalizedLandmark) => lm.y * displayH + offY;

    // Bones — Google Blue
    ctx.lineWidth   = 2.5;
    ctx.strokeStyle = 'rgba(66, 133, 244, 0.7)';
    for (const [a, b] of CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(px(landmarks[a]), py(landmarks[a]));
      ctx.lineTo(px(landmarks[b]), py(landmarks[b]));
      ctx.stroke();
    }

    // Joints
    for (let i = 0; i < landmarks.length; i++) {
      const isTip   = FINGER_TIPS.has(i);
      const hlState = landmarkHighlights?.get(i);

      ctx.beginPath();
      ctx.arc(px(landmarks[i]), py(landmarks[i]), isTip ? 6 : 3.5, 0, Math.PI * 2);

      if (hlState) {
        ctx.fillStyle = HIGHLIGHT_COLORS[hlState];
        if (isTip) {
          ctx.shadowColor = HIGHLIGHT_COLORS[hlState];
          ctx.shadowBlur  = 10;
        }
      } else {
        ctx.fillStyle = isTip ? 'rgba(66,133,244,1)' : 'rgba(255,255,255,0.9)';
        ctx.shadowBlur = 0;
      }
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }, [landmarks, videoRef, landmarkHighlights]);

  const badgeText = letterStatus === 'correct'
    ? 'text-gsuccess-400' : letterStatus === 'wrong'
    ? 'text-gdanger-400' : 'text-brand-400';
  const badgeBorder = letterStatus === 'correct'
    ? 'border-gsuccess-400/60' : letterStatus === 'wrong'
    ? 'border-gdanger-400/60' : confidence >= 1 ? 'border-gsuccess-400/60' : 'border-brand-400/50';
  const barColor = letterStatus === 'correct'
    ? 'bg-gsuccess-400' : letterStatus === 'wrong'
    ? 'bg-gdanger-400' : confidence >= 1 ? 'bg-gsuccess-400' : 'bg-brand-400';

  return (
    <div className="relative h-full rounded-xl overflow-hidden bg-gray-800 shadow-card-lg border border-gray-200">
      <video
        ref={videoRef}
        className="absolute inset-0 w-full h-full object-contain"
        style={{ transform: 'scaleX(-1)' }}
        autoPlay muted playsInline
      />

      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {loading && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/85 gap-3">
          <div className="w-10 h-10 border-4 border-brand-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-white font-medium">Loading hand model…</p>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-900/90 p-6">
          <p className="text-gdanger-400 text-sm text-center">{error}</p>
        </div>
      )}

      {/* Letter badge */}
      {pendingLetter && !loading && (
        <div className="absolute bottom-3 left-3 flex flex-col items-start gap-1.5">
          <div className={`
            flex items-center justify-center w-14 h-14 rounded-xl
            bg-white/90 backdrop-blur border-2 shadow-card transition-colors duration-100
            ${badgeBorder}
          `}>
            <span className={`text-3xl font-bold font-mono leading-none ${badgeText}`}>
              {pendingLetter === 'SPACE' ? '⎵' : pendingLetter}
            </span>
          </div>

          <div className="w-14 h-1.5 bg-white/30 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-75 ${barColor}`}
              style={{ width: `${confidence * 100}%` }}
            />
          </div>

          {confidence >= 1 && letterStatus !== 'wrong' && (
            <span className="text-xs font-medium text-gsuccess-400 bg-white/80 px-2 py-0.5 rounded-full shadow-sm">
              ✓ confirmed
            </span>
          )}
          {letterStatus === 'wrong' && (
            <span className="text-xs font-medium text-gdanger-400 bg-white/80 px-2 py-0.5 rounded-full shadow-sm animate-pulse">
              ✗ wrong sign
            </span>
          )}
        </div>
      )}

      {!pendingLetter && !loading && !error && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2">
          <span className="text-xs text-white/60 font-medium tracking-wide animate-pulse">
            Show hand to camera
          </span>
        </div>
      )}
    </div>
  );
}
