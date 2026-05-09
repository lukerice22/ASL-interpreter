/**
 * aslClassifier.ts
 *
 * Heuristic ASL finger-spelling (A–Z + ILY word sign) from 21 MediaPipe
 * hand landmarks.
 *
 * ─── Coordinate System ───────────────────────────────────────────────────
 *  x : 0 = left edge,  1 = right edge
 *  y : 0 = top edge,   1 = bottom edge   (y INCREASES downward)
 *  z : depth relative to wrist (positive → closer to camera)
 *
 * ─── Landmark Map ────────────────────────────────────────────────────────
 *  0  WRIST
 *  1–4   THUMB  (CMC → MCP → IP → TIP)
 *  5–8   INDEX  (MCP → PIP → DIP → TIP)
 *  9–12  MIDDLE (MCP → PIP → DIP → TIP)
 *  13–16 RING   (MCP → PIP → DIP → TIP)
 *  17–20 PINKY  (MCP → PIP → DIP → TIP)
 *
 * ─── Scale Invariance ───────────────────────────────────────────────────
 *  All distances are divided by handSize() — wrist → middle-MCP distance —
 *  so thresholds work regardless of how close the hand is to the camera.
 *
 * ─── Thumb Extension ────────────────────────────────────────────────────
 *  We compare dist(THUMB_TIP, INDEX_MCP) vs dist(THUMB_MCP, INDEX_MCP).
 *  If the tip has moved further from the index base than the thumb's own
 *  MCP has, the thumb is extended.  This is handedness-agnostic (works for
 *  left/right hands and mirrored/unmirrored cameras alike).
 *
 * ─── Letters NOT detected (require motion) ──────────────────────────────
 *  J  — I-shape traced in a J arc
 *  Z  — index draws a Z in the air
 */

export interface Landmark {
  x: number;
  y: number;
  z: number;
}

const LM = {
  WRIST: 0,
  THUMB_CMC: 1, THUMB_MCP: 2, THUMB_IP: 3, THUMB_TIP: 4,
  INDEX_MCP:  5, INDEX_PIP:  6, INDEX_DIP:  7, INDEX_TIP:  8,
  MIDDLE_MCP: 9, MIDDLE_PIP: 10, MIDDLE_DIP: 11, MIDDLE_TIP: 12,
  RING_MCP:  13, RING_PIP:  14, RING_DIP:   15, RING_TIP:   16,
  PINKY_MCP: 17, PINKY_PIP: 18, PINKY_DIP:  19, PINKY_TIP:  20,
} as const;

// ─── Distance primitives ──────────────────────────────────────────────────

export function euclideanDistance(a: Landmark, b: Landmark): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2);
}

function handSize(lm: Landmark[]): number {
  return euclideanDistance(lm[LM.WRIST], lm[LM.MIDDLE_MCP]) || 0.001;
}

/** Normalized distance between two landmarks (scale-invariant). */
function nd(lm: Landmark[], a: number, b: number): number {
  return euclideanDistance(lm[a], lm[b]) / handSize(lm);
}

// ─── Finger state ─────────────────────────────────────────────────────────

/**
 * Finger "up" = tip is higher on screen than PIP joint.
 * Because y increases downward, "higher" means smaller y value.
 */
function isFingerUp(lm: Landmark[], tip: number, pip: number): boolean {
  return lm[tip].y < lm[pip].y;
}

/**
 * Thumb extension: tip must be farther from INDEX_MCP than THUMB_MCP is.
 * Avoids dependence on x-direction, which flips with handedness / mirroring.
 */
function isThumbExtended(lm: Landmark[]): boolean {
  const tipToBase = euclideanDistance(lm[LM.THUMB_TIP], lm[LM.INDEX_MCP]);
  const mcpToBase = euclideanDistance(lm[LM.THUMB_MCP], lm[LM.INDEX_MCP]);
  return tipToBase > mcpToBase * 1.1;
}

interface Fingers {
  thumb: boolean;
  index: boolean;
  middle: boolean;
  ring: boolean;
  pinky: boolean;
}

function getFingers(lm: Landmark[]): Fingers {
  return {
    thumb:  isThumbExtended(lm),
    index:  isFingerUp(lm, LM.INDEX_TIP,  LM.INDEX_PIP),
    middle: isFingerUp(lm, LM.MIDDLE_TIP, LM.MIDDLE_PIP),
    ring:   isFingerUp(lm, LM.RING_TIP,   LM.RING_PIP),
    pinky:  isFingerUp(lm, LM.PINKY_TIP,  LM.PINKY_PIP),
  };
}

// ─── Classifier ───────────────────────────────────────────────────────────

export function classifyASL(landmarks: Landmark[]): string | null {
  if (landmarks.length < 21) return null;
  if (handSize(landmarks) < 0.04) return null;

  const f  = getFingers(landmarks);
  const lm = landmarks;

  // ══ ALL FOUR FINGERS UP ═══════════════════════════════════════════════
  // B: four up, thumb in
  if (f.index && f.middle && f.ring && f.pinky && !f.thumb) return 'B';
  // Open hand (all five): SPACE gesture
  if (f.index && f.middle && f.ring && f.pinky && f.thumb)  return 'SPACE';

  // ══ THREE FINGERS UP ══════════════════════════════════════════════════
  // W: index + middle + ring, no thumb, no pinky
  if (f.index && f.middle && f.ring && !f.pinky && !f.thumb) return 'W';

  // ══ SPECIAL COMBOS ════════════════════════════════════════════════════
  // ILY: "I Love You" — thumb + index + pinky (unique three-way shape)
  if (f.thumb && f.index && !f.middle && !f.ring && f.pinky) return 'ILY';
  // Y: thumb + pinky only (shaka / hang-loose)
  if (f.thumb && !f.index && !f.middle && !f.ring && f.pinky) return 'Y';
  // K: index + middle up with thumb extended between them
  if (f.thumb && f.index && f.middle && !f.ring && !f.pinky) return 'K';

  // ══ PINKY ONLY ════════════════════════════════════════════════════════
  if (!f.thumb && !f.index && !f.middle && !f.ring && f.pinky) return 'I';

  // ══ INDEX + MIDDLE (H / R / U / V) ════════════════════════════════════
  if (f.index && f.middle && !f.ring && !f.pinky && !f.thumb) {
    // H: index + middle pointing SIDEWAYS — the index vector is more
    //    horizontal than vertical (hand rotated ~90°)
    const dy = Math.abs(lm[LM.INDEX_TIP].y - lm[LM.INDEX_MCP].y);
    const dx = Math.abs(lm[LM.INDEX_TIP].x - lm[LM.INDEX_MCP].x);
    if (dx > dy) return 'H';

    // R / U / V: distinguish by how spread the two fingertips are
    const spread = nd(lm, LM.INDEX_TIP, LM.MIDDLE_TIP);
    if (spread < 0.20) return 'R'; // crossed
    if (spread < 0.30) return 'U'; // together
    return 'V';                    // spread / peace sign
  }

  // ══ F: OK sign (index + thumb circle, three fingers up) ═══════════════
  if (!f.index && f.middle && f.ring && f.pinky) {
    if (nd(lm, LM.THUMB_TIP, LM.INDEX_TIP) < 0.32) return 'F';
  }

  // ══ INDEX-ONLY SIGNS ══════════════════════════════════════════════════

  // X: index bent into a hook — DIP is still raised but TIP curls forward
  if (!f.index && !f.middle && !f.ring && !f.pinky && !f.thumb) {
    const dipAboveMCP  = lm[LM.INDEX_DIP].y < lm[LM.INDEX_MCP].y;
    const tipHookedDown = lm[LM.INDEX_TIP].y > lm[LM.INDEX_DIP].y - 0.03;
    if (dipAboveMCP && tipHookedDown) return 'X';
  }

  if (f.index && !f.middle && !f.ring && !f.pinky) {
    if (f.thumb) return 'L'; // index up + thumb out → classic "L"
    // D vs G: in D the thumb circles toward the middle finger
    return nd(lm, LM.THUMB_TIP, LM.MIDDLE_TIP) < 0.45 ? 'D' : 'G';
  }

  // ══ ALL FINGERS DOWN (fist variants + pointing-down signs) ═══════════
  if (!f.index && !f.middle && !f.ring && !f.pinky) {
    // G / Q / P: index (or index+middle) extended but NOT "up" by the
    //            y-test — happens when the hand is rotated or tilted down.
    const indexExtent  = nd(lm, LM.INDEX_TIP, LM.INDEX_MCP);
    const middleExtent = nd(lm, LM.MIDDLE_TIP, LM.MIDDLE_MCP);
    const indexDown    = lm[LM.INDEX_TIP].y > lm[LM.INDEX_MCP].y + 0.06;
    const indexSide    = indexExtent > 0.65 && !indexDown;

    // P: index + middle extended downward, thumb out
    if (indexExtent > 0.60 && middleExtent > 0.60 && indexDown && f.thumb) return 'P';
    // Q: index pointing downward, no thumb
    if (indexExtent > 0.60 && indexDown && !f.thumb) return 'Q';
    // G: index pointing sideways from a fist, no thumb extended separately
    if (indexSide && !f.thumb) return 'G';

    // C / A: check thumb-extended cases FIRST so 'A' is never mistaken for 'O'.
    //    In 'A' the thumb sits alongside the fist — that small THUMB_TIP↔INDEX_TIP
    //    distance would falsely trigger the O circle test below.
    if (f.thumb) {
      const thumbHigh = lm[LM.THUMB_TIP].y < lm[LM.INDEX_MCP].y - 0.12;
      if (thumbHigh) return 'SPACE'; // thumbs-up gesture
      const indexCurl = nd(lm, LM.INDEX_TIP, LM.INDEX_MCP);
      return indexCurl > 0.52 ? 'C' : 'A';
    }

    // O: thumb + index tips form a near-closed circle (thumb is NOT extended)
    const tiDist = nd(lm, LM.THUMB_TIP, LM.INDEX_TIP);
    if (tiDist < 0.32) return 'O';

    // ── No thumb extended from here ──────────────────────────────────

    // T: thumb peeks between index and middle finger (close to both PIPs)
    // M: three fingers curl over the thumb (thumb near ring PIP)
    // N: two fingers curl over thumb (thumb near index + middle PIPs)
    const thIdx  = nd(lm, LM.THUMB_TIP, LM.INDEX_PIP);
    const thMid  = nd(lm, LM.THUMB_TIP, LM.MIDDLE_PIP);
    const thRing = nd(lm, LM.THUMB_TIP, LM.RING_PIP);

    // M: thumb tucked deeply under all three (index, middle, ring)
    if (thRing < 0.34 && thMid < 0.34 && thIdx < 0.34) return 'M';
    // N: thumb under index + middle only
    if (thIdx < 0.30 && thMid < 0.30 && thRing > 0.32) return 'N';
    // T: thumb inserted between index and middle
    if (thIdx < 0.32 && thMid > 0.30) return 'T';

    // E: fingertips curl very tightly toward palm
    // S: standard fist, thumb wrapped across front
    const indexCurl = nd(lm, LM.INDEX_TIP, LM.INDEX_MCP);
    return indexCurl < 0.42 ? 'E' : 'S';
  }

  return null;
}

// ─── UI reference data ────────────────────────────────────────────────────

/** Shown in the legend and hint bar. Describes the HAND SHAPE, not what letter it is. */
export const ASL_HINTS: Record<string, string> = {
  A:    'Fist with thumb resting against the side of the index finger',
  B:    'Four fingers flat together pointing up, thumb tucked across palm',
  C:    'Fingers and thumb curve into an open "C" — like gripping a can',
  D:    'Index points up while thumb + middle finger form a closed circle',
  E:    'All fingertips curl tightly down toward the palm, thumb tucked under',
  F:    'Index + thumb pinch into an "OK" circle; middle, ring, pinky point up',
  G:    'Index + thumb point sideways like a gun, other fingers folded',
  H:    'Index + middle point sideways together (hand rotated 90°)',
  I:    'Pinky only straight up, all other fingers and thumb closed',
  ILY:  '"I Love You" — thumb + index finger + pinky all extended out',
  J:    '(Motion) — Pinky up, trace a J in the air  ✗ not detected',
  K:    'Index + middle form a V, thumb presses up between them',
  L:    'Index points straight up + thumb points out to the side — "L" shape',
  M:    'Index, middle + ring fingers fold down over the tucked thumb',
  N:    'Index + middle fold down over the tucked thumb (2-finger cover)',
  O:    'All fingers and thumb curve to form a round closed "O"',
  P:    'Like K but hand tilts forward so fingers point downward',
  Q:    'Index + thumb point downward toward the floor',
  R:    'Index + middle crossed over each other, other fingers closed',
  S:    'Fist with thumb wrapped across the front of the curled fingers',
  T:    'Fist with thumb peeking up between the index and middle finger',
  U:    'Index + middle held close together pointing straight up',
  V:    'Index + middle spread apart in a peace / victory sign',
  W:    'Index, middle + ring all point straight up, pinky closed',
  X:    'Index finger bends into a hook; all other fingers closed',
  Y:    'Thumb + pinky extend outward (shaka / "hang loose")',
  Z:    '(Motion) — Index traces a Z in the air  ✗ not detected',
  SPACE: 'All five fingers open flat, or thumbs-up with fingers closed',
};
