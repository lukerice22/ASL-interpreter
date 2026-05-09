/**
 * letterFeedback.ts
 *
 * Given a TARGET letter and the current 21-point MediaPipe landmarks,
 * produces:
 *   • hints[]          — up to 3 human-readable correction hints
 *   • highlights       — Map<landmarkIndex, 'correct'|'error'|'warning'>
 *                        used to colour-code joints on the canvas overlay
 *   • matchPct         — 0-100 score: how close the current sign is to correct
 *
 * ─── How the math works ────────────────────────────────────────────────────
 *
 *  1.  Finger "up/down" state  (same test as the classifier):
 *        tip.y < pip.y  →  finger is extended (pointing upward)
 *
 *  2.  Scale-invariant distances:
 *        nd(a, b) = euclidean(lm[a], lm[b]) / handSize
 *        where handSize = euclidean(WRIST, MIDDLE_MCP)
 *
 *      Example — detecting whether V fingers are spread enough:
 *        nd(lm, INDEX_TIP, MIDDLE_TIP)  > 0.30  →  spread (V)
 *        nd(lm, INDEX_TIP, MIDDLE_TIP)  < 0.20  →  crossed (R)
 *
 *  3.  For each letter we define the EXPECTED state of all 5 fingers.
 *      A finger that doesn't affect the sign is left `undefined`.
 *      We compare actual vs expected and:
 *        - Colour the finger tip GREEN  if it matches
 *        - Colour the finger tip RED    if it's wrong
 *        - Generate a plain-English fix hint for each wrong finger
 *
 *  4.  A second pass of letter-specific checks catches fine details the
 *      binary up/down test misses (spread, crossing, curl depth, etc.).
 */

import type { Landmark } from './aslClassifier';
import { euclideanDistance } from './aslClassifier';

// ─── Landmark index constants ─────────────────────────────────────────────

const LM = {
  WRIST: 0,
  THUMB_MCP: 2, THUMB_TIP: 4,
  INDEX_MCP: 5, INDEX_PIP: 6, INDEX_DIP: 7, INDEX_TIP: 8,
  MIDDLE_MCP: 9, MIDDLE_PIP: 10, MIDDLE_TIP: 12,
  RING_MCP: 13, RING_PIP: 14, RING_TIP: 16,
  PINKY_MCP: 17, PINKY_PIP: 18, PINKY_TIP: 20,
} as const;

const TIPS = { thumb: LM.THUMB_TIP, index: LM.INDEX_TIP, middle: LM.MIDDLE_TIP, ring: LM.RING_TIP, pinky: LM.PINKY_TIP };

const FINGER_LABELS: Record<string, string> = {
  thumb: 'thumb', index: 'index finger', middle: 'middle finger', ring: 'ring finger', pinky: 'pinky',
};

// ─── Local helpers (mirror classifier internals) ──────────────────────────

function handSize(lm: Landmark[]): number {
  return euclideanDistance(lm[LM.WRIST], lm[LM.MIDDLE_MCP]) || 0.001;
}

function nd(lm: Landmark[], a: number, b: number): number {
  return euclideanDistance(lm[a], lm[b]) / handSize(lm);
}

function isUp(lm: Landmark[], tip: number, pip: number): boolean {
  return lm[tip].y < lm[pip].y;
}

function isThumbOut(lm: Landmark[]): boolean {
  return euclideanDistance(lm[LM.THUMB_TIP], lm[LM.INDEX_MCP]) >
         euclideanDistance(lm[LM.THUMB_MCP], lm[LM.INDEX_MCP]) * 1.1;
}

type FingerKey = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';

function getFingers(lm: Landmark[]): Record<FingerKey, boolean> {
  return {
    thumb:  isThumbOut(lm),
    index:  isUp(lm, LM.INDEX_TIP,  LM.INDEX_PIP),
    middle: isUp(lm, LM.MIDDLE_TIP, LM.MIDDLE_PIP),
    ring:   isUp(lm, LM.RING_TIP,   LM.RING_PIP),
    pinky:  isUp(lm, LM.PINKY_TIP,  LM.PINKY_PIP),
  };
}

// ─── Per-letter expected finger states ───────────────────────────────────
// undefined = "don't care for this letter"

type Expected = Partial<Record<FingerKey, boolean>>;

const EXPECTED: Record<string, Expected> = {
  A: { thumb: true,  index: false, middle: false, ring: false, pinky: false },
  B: { thumb: false, index: true,  middle: true,  ring: true,  pinky: true  },
  C: { thumb: true,  index: false, middle: false, ring: false, pinky: false },
  D: { thumb: false, index: true,  middle: false, ring: false, pinky: false },
  E: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  F: {               index: false, middle: true,  ring: true,  pinky: true  },
  G: { thumb: false, index: true,  middle: false, ring: false, pinky: false },
  H: { thumb: false, index: true,  middle: true,  ring: false, pinky: false },
  I: { thumb: false, index: false, middle: false, ring: false, pinky: true  },
  ILY: { thumb: true, index: true, middle: false, ring: false, pinky: true  },
  K: { thumb: true,  index: true,  middle: true,  ring: false, pinky: false },
  L: { thumb: true,  index: true,  middle: false, ring: false, pinky: false },
  M: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  N: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  O: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  P: { thumb: true,  index: false, middle: false, ring: false, pinky: false },
  Q: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  R: { thumb: false, index: true,  middle: true,  ring: false, pinky: false },
  S: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  T: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  U: { thumb: false, index: true,  middle: true,  ring: false, pinky: false },
  V: { thumb: false, index: true,  middle: true,  ring: false, pinky: false },
  W: { thumb: false, index: true,  middle: true,  ring: true,  pinky: false },
  X: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  Y: { thumb: true,  index: false, middle: false, ring: false, pinky: true  },
  SPACE: { thumb: true, index: true, middle: true, ring: true, pinky: true  },
};

// ─── Return type ──────────────────────────────────────────────────────────

export type HighlightState = 'correct' | 'error' | 'warning';

export interface FeedbackResult {
  /** Plain-English correction hints (max 3). */
  hints: string[];
  /** Landmark index → colour override for the canvas skeleton. */
  highlights: Map<number, HighlightState>;
  /** 0-100: percentage of finger states that are currently correct. */
  matchPct: number;
}

// ─── Main export ──────────────────────────────────────────────────────────

export function getLetterFeedback(targetLetter: string, landmarks: Landmark[]): FeedbackResult {
  const emptyResult: FeedbackResult = { hints: [], highlights: new Map(), matchPct: 0 };
  if (landmarks.length < 21) return emptyResult;

  const expected = EXPECTED[targetLetter];
  if (!expected) return emptyResult;

  const current    = getFingers(landmarks);
  const hints: string[] = [];
  const highlights = new Map<number, HighlightState>();
  const fingers: FingerKey[] = ['thumb', 'index', 'middle', 'ring', 'pinky'];

  let correct = 0;
  let total   = 0;

  // ── Finger-by-finger comparison ─────────────────────────────────────
  for (const f of fingers) {
    if (expected[f] === undefined) continue;
    total++;
    const tipIdx = TIPS[f];

    if (current[f] === expected[f]) {
      correct++;
      highlights.set(tipIdx, 'correct');
    } else {
      highlights.set(tipIdx, 'error');
      if (expected[f]) {
        hints.push(`Extend your ${FINGER_LABELS[f]} upward`);
      } else {
        hints.push(`Curl your ${FINGER_LABELS[f]} down toward your palm`);
      }
    }
  }

  // ── Letter-specific fine-grained hints ──────────────────────────────
  addSpecificHints(targetLetter, landmarks, current, hints, highlights);

  return {
    hints: hints.slice(0, 3),
    highlights,
    matchPct: total > 0 ? Math.round((correct / total) * 100) : 0,
  };
}

// ─── Per-letter extra hints ───────────────────────────────────────────────

function addSpecificHints(
  letter: string,
  lm: Landmark[],
  f: Record<FingerKey, boolean>,
  hints: string[],
  hi: Map<number, HighlightState>,
) {
  switch (letter) {

    case 'V':
      if (f.index && f.middle) {
        const spread = nd(lm, LM.INDEX_TIP, LM.MIDDLE_TIP);
        if (spread < 0.28) {
          hints.push('Spread your index and middle fingers wider apart — make a clear "V"');
          hi.set(LM.INDEX_TIP, 'warning'); hi.set(LM.MIDDLE_TIP, 'warning');
        }
      }
      break;

    case 'U':
      if (f.index && f.middle) {
        const spread = nd(lm, LM.INDEX_TIP, LM.MIDDLE_TIP);
        if (spread > 0.30) {
          hints.push('Bring your index and middle fingers closer together — they should be parallel');
          hi.set(LM.INDEX_TIP, 'warning'); hi.set(LM.MIDDLE_TIP, 'warning');
        }
      }
      break;

    case 'R':
      if (f.index && f.middle) {
        const spread = nd(lm, LM.INDEX_TIP, LM.MIDDLE_TIP);
        if (spread > 0.20) {
          hints.push('Cross your index finger OVER your middle finger so they overlap');
          hi.set(LM.INDEX_TIP, 'warning'); hi.set(LM.MIDDLE_TIP, 'warning');
        }
      }
      break;

    case 'H':
      if (f.index && f.middle) {
        const dy = Math.abs(lm[LM.INDEX_TIP].y - lm[LM.INDEX_MCP].y);
        const dx = Math.abs(lm[LM.INDEX_TIP].x - lm[LM.INDEX_MCP].x);
        if (dx < dy) {
          hints.push('Rotate your hand 90° — index and middle should point SIDEWAYS, not upward');
          hi.set(LM.INDEX_TIP, 'warning'); hi.set(LM.MIDDLE_TIP, 'warning');
        }
      }
      break;

    case 'G':
      if (f.index) {
        const dy = Math.abs(lm[LM.INDEX_TIP].y - lm[LM.INDEX_MCP].y);
        const dx = Math.abs(lm[LM.INDEX_TIP].x - lm[LM.INDEX_MCP].x);
        if (dx < dy * 0.8) {
          hints.push('Rotate your hand so your index finger points sideways, not straight up');
          hi.set(LM.INDEX_TIP, 'warning');
        }
      }
      break;

    case 'L':
      if (f.index && f.thumb) {
        hints.push('Index points straight UP and thumb points OUT to the side — they should form a right angle "L"');
      }
      break;

    case 'K':
      if (f.index && f.middle && !f.thumb) {
        hints.push('Also extend your thumb upward between your index and middle fingers');
        hi.set(LM.THUMB_TIP, 'error');
      }
      break;

    case 'C':
      if (!f.index) {
        const curl = nd(lm, LM.INDEX_TIP, LM.INDEX_MCP);
        if (curl < 0.45) {
          hints.push('Relax into a loose open curve — C is more open than O, like holding a tennis ball');
          hi.set(LM.INDEX_TIP, 'warning');
        }
      }
      break;

    case 'O':
      if (!f.index && !f.middle && !f.ring && !f.pinky) {
        const dist = nd(lm, LM.THUMB_TIP, LM.INDEX_TIP);
        if (dist > 0.40) {
          hints.push('Curve your fingers and thumb tips together until they almost touch — form a circle');
          hi.set(LM.THUMB_TIP, 'warning'); hi.set(LM.INDEX_TIP, 'warning');
        }
      }
      break;

    case 'A':
      if (!f.thumb) {
        hints.push('Extend your thumb to the side of your fist — it rests against the index finger');
        hi.set(LM.THUMB_TIP, 'error');
      }
      break;

    case 'S':
      if (f.thumb) {
        hints.push('Wrap your thumb across the FRONT of your curled fingers, covering the index knuckle');
        hi.set(LM.THUMB_TIP, 'warning');
      }
      break;

    case 'F':
      if (!f.index) {
        const tiDist = nd(lm, LM.THUMB_TIP, LM.INDEX_TIP);
        if (tiDist > 0.35) {
          hints.push('Pinch your index finger and thumb so their tips touch, forming an "OK" circle');
          hi.set(LM.THUMB_TIP, 'warning'); hi.set(LM.INDEX_TIP, 'warning');
        }
      }
      break;

    case 'D':
      if (f.index) {
        const thumbToMiddle = nd(lm, LM.THUMB_TIP, LM.MIDDLE_TIP);
        if (thumbToMiddle > 0.50) {
          hints.push('Curve your middle, ring, and pinky fingers to touch your thumb — this makes the circle around the upright index');
          hi.set(LM.THUMB_TIP, 'warning');
        }
      }
      break;

    case 'B':
      if (f.thumb) {
        hints.push('Tuck your thumb flat across your palm — do not let it stick out');
        hi.set(LM.THUMB_TIP, 'warning');
      }
      if (!f.pinky) {
        hints.push('Extend your pinky finger straight up to join the other three');
        hi.set(LM.PINKY_TIP, 'error');
      }
      break;

    case 'I':
      if (f.index || f.middle || f.ring) {
        hints.push('Fold ALL fingers except the pinky completely down into a fist');
      }
      break;

    case 'Y':
      if (!f.thumb || !f.pinky) {
        hints.push('Extend thumb + pinky while keeping index, middle, and ring curled — "shaka" or "hang loose"');
        if (!f.thumb)  hi.set(LM.THUMB_TIP, 'error');
        if (!f.pinky)  hi.set(LM.PINKY_TIP, 'error');
      }
      break;

    case 'W':
      if (f.pinky) {
        hints.push('Keep your pinky curled down — only index, middle, and ring should point up');
        hi.set(LM.PINKY_TIP, 'warning');
      }
      break;

    case 'T':
      hints.push('Make a fist then push your thumb UP between your index and middle fingers so it peeks out');
      break;

    case 'M':
      hints.push('Curl index, middle, and ring fingers DOWN over your tucked thumb — three fingers covering the thumb');
      break;

    case 'N':
      hints.push('Curl index and middle fingers DOWN over your tucked thumb — two fingers covering the thumb');
      break;

    case 'X':
      if (!f.index) {
        hints.push('Start with a pointing hand, then bend just the tip of your index finger into a hook');
        hi.set(LM.INDEX_TIP, 'warning'); hi.set(LM.INDEX_DIP ?? 7, 'warning');
      }
      break;

    case 'P':
      hints.push('Tilt your K-shaped hand downward so the index and middle fingers point toward the floor');
      break;

    case 'Q':
      hints.push('Point your index finger and thumb downward toward the floor (like G but facing down)');
      break;

    case 'E':
      hints.push('Curl all fingertips tightly downward toward your palm — fingernails nearly touching the palm');
      break;
  }
}
