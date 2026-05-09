/**
 * useHandTracking.ts
 *
 * React hook that:
 *  1. Starts the user's webcam
 *  2. Initialises HandDetector (downloads model on first call)
 *  3. Runs a requestAnimationFrame loop to process each camera frame
 *  4. Applies a "confidence buffer" — a letter is only confirmed after it
 *     appears in STREAK_REQUIRED consecutive frames (prevents flicker)
 *  5. Exposes landmarks + current detection + confidence progress to the UI
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { HandDetector, type NormalizedLandmark } from '../lib/HandDetector';
import { classifyASL } from '../lib/aslClassifier';

// Number of consecutive frames the same letter must appear before it's accepted
const STREAK_REQUIRED = 8;

export interface HandTrackingState {
  /** Raw 21-point landmark array from MediaPipe (null = no hand detected) */
  landmarks: NormalizedLandmark[] | null;
  /** The letter currently being held (may not yet be confirmed) */
  pendingLetter: string | null;
  /** 0–1 progress toward the confidence threshold */
  confidence: number;
  /** True while the model is downloading / initialising */
  loading: boolean;
  /** Non-null if camera or model initialisation failed */
  error: string | null;
}

interface UseHandTrackingOptions {
  videoRef: React.RefObject<HTMLVideoElement>;
  onLetterConfirmed: (letter: string) => void;
}

export function useHandTracking({
  videoRef,
  onLetterConfirmed,
}: UseHandTrackingOptions): HandTrackingState & { resetConfirmation: () => void } {
  const detectorRef  = useRef<HandDetector | null>(null);
  const rafRef       = useRef<number>(0);
  const streakRef    = useRef<{ letter: string | null; count: number }>({
    letter: null,
    count: 0,
  });
  // Prevent re-appending the same letter without an intervening null
  const lastConfirmedRef = useRef<string | null>(null);

  const [state, setState] = useState<HandTrackingState>({
    landmarks: null,
    pendingLetter: null,
    confidence: 0,
    loading: true,
    error: null,
  });

  // Stable callback so the RAF loop closure never goes stale
  const onLetterConfirmedRef = useRef(onLetterConfirmed);
  useEffect(() => { onLetterConfirmedRef.current = onLetterConfirmed; }, [onLetterConfirmed]);

  const processFrame = useCallback(() => {
    const video    = videoRef.current;
    const detector = detectorRef.current;

    if (!video || !detector || !detector.isReady) {
      rafRef.current = requestAnimationFrame(processFrame);
      return;
    }

    const result = detector.detectFrame(video);

    if (!result || result.landmarks.length === 0) {
      // No hand visible — reset streak so the same letter can be re-confirmed
      streakRef.current = { letter: null, count: 0 };
      lastConfirmedRef.current = null;
      setState(prev => ({ ...prev, landmarks: null, pendingLetter: null, confidence: 0 }));
      rafRef.current = requestAnimationFrame(processFrame);
      return;
    }

    const landmarks = result.landmarks[0];
    const detected  = classifyASL(landmarks);

    // ── Confidence buffer ─────────────────────────────────────────────
    const streak = streakRef.current;

    if (detected === streak.letter) {
      streak.count = Math.min(streak.count + 1, STREAK_REQUIRED);
    } else {
      // Sign changed — start a fresh streak
      streakRef.current = { letter: detected, count: 1 };
      // Allow the new letter to be confirmed even if it's the same as the
      // last confirmed one (the user deliberately moved then returned)
      lastConfirmedRef.current = null;
    }

    const confidence = streak.count / STREAK_REQUIRED;

    // ── Confirm when threshold reached ───────────────────────────────
    if (
      streak.count >= STREAK_REQUIRED &&
      detected !== null &&
      detected !== lastConfirmedRef.current
    ) {
      lastConfirmedRef.current = detected;
      onLetterConfirmedRef.current(detected);
    }

    setState({ landmarks, pendingLetter: detected, confidence, loading: false, error: null });
    rafRef.current = requestAnimationFrame(processFrame);
  }, [videoRef]);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      // ── Webcam ────────────────────────────────────────────────────
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: false,
        });
      } catch {
        if (!cancelled) {
          setState(prev => ({ ...prev, loading: false, error: 'Camera permission denied or unavailable.' }));
        }
        return;
      }

      if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }

      const video = videoRef.current!;
      video.srcObject = stream;
      await new Promise<void>(resolve => { video.onloadedmetadata = () => resolve(); });
      await video.play();

      // ── Model ─────────────────────────────────────────────────────
      const detector = new HandDetector();
      detectorRef.current = detector;
      try {
        await detector.initialize();
      } catch {
        if (!cancelled) {
          setState(prev => ({ ...prev, loading: false, error: 'Failed to load MediaPipe model. Check your internet connection.' }));
        }
        return;
      }

      if (!cancelled) {
        setState(prev => ({ ...prev, loading: false }));
        rafRef.current = requestAnimationFrame(processFrame);
      }
    }

    init();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafRef.current);
      // Stop camera stream on unmount
      const video = videoRef.current;
      if (video?.srcObject) {
        (video.srcObject as MediaStream).getTracks().forEach(t => t.stop());
      }
    };
  }, [videoRef, processFrame]);

  const resetConfirmation = useCallback(() => {
    lastConfirmedRef.current = null;
    streakRef.current = { letter: null, count: 0 };
  }, []);

  return { ...state, resetConfirmation };
}
