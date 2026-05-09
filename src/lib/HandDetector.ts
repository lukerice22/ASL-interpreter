/**
 * HandDetector.ts
 *
 * Thin wrapper around @mediapipe/tasks-vision HandLandmarker.
 *
 * Responsibilities:
 *  - Async initialization (downloads the hand landmarker WASM + model)
 *  - Per-frame inference via detectForVideo()
 *  - Exposes raw NormalizedLandmark arrays for the classifier and canvas
 *
 * The model is loaded from Google's CDN so no local asset bundling is needed.
 */

import {
  HandLandmarker,
  FilesetResolver,
  type HandLandmarkerResult,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';

export type { NormalizedLandmark };
export type { HandLandmarkerResult };

// Model hosted by Google — no local copy needed.
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';

export class HandDetector {
  private landmarker: HandLandmarker | null = null;
  private lastVideoTime = -1;

  /** Downloads WASM runtime and model weights. Call once before the first frame. */
  async initialize(): Promise<void> {
    const vision = await FilesetResolver.forVisionTasks(WASM_URL);
    this.landmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MODEL_URL,
        // GPU delegate speeds up inference significantly on modern hardware.
        // Falls back to CPU automatically if GPU is unavailable.
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  }

  /**
   * Run inference on the current video frame.
   *
   * Must be called inside a requestAnimationFrame loop so that
   * `video.currentTime` advances each call.  MediaPipe requires a
   * monotonically increasing timestamp — we skip duplicate frames.
   */
  detectFrame(video: HTMLVideoElement): HandLandmarkerResult | null {
    if (!this.landmarker) return null;
    if (video.currentTime === this.lastVideoTime) return null;

    this.lastVideoTime = video.currentTime;
    return this.landmarker.detectForVideo(video, performance.now());
  }

  get isReady(): boolean {
    return this.landmarker !== null;
  }
}
