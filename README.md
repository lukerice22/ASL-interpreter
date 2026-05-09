# ASL Finger-Spelling Interpreter

A real-time American Sign Language (ASL) finger-spelling web app built with React, Tailwind CSS, and MediaPipe. Detects A–Z hand signs via webcam and transcribes them as text. Includes a gamified learning mode ("Duolingo for ASL") where you spell words letter-by-letter and receive live per-joint feedback.

---

## Features

- **Live interpreter** — webcam feed with 21-point hand skeleton overlay, 30+ FPS detection, confidence buffer to eliminate flicker
- **Transcription** — confirmed letters append to a live transcript; space/clear/backspace controls; quick-word buttons
- **Learn mode** — spell words from structured levels, get per-finger feedback, streak bonuses, and a score system
- **Per-joint highlighting** — incorrect joints glow red, borderline joints orange, correct joints green on the canvas overlay
- **No backend** — entirely client-side; model weights load from CDN on first visit

---

## Detected signs

| Category | Letters |
|---|---|
| Static shapes | A B C D E F G H I K L M N O P Q R S T U V W X Y |
| Multi-finger combos | ILY (I Love You), SPACE (open hand / thumbs-up) |
| Motion-only (not detected) | J, Z |

---

## Setup

```bash
npm install
npm run dev
```

Requires Node 18+. On first load the browser downloads the MediaPipe WASM bundle (~6 MB) from CDN.

### Vite config notes

`vite.config.ts` excludes `@mediapipe/tasks-vision` from pre-bundling and injects COOP/COEP headers so the WASM threading SharedArrayBuffer is allowed:

```ts
optimizeDeps: { exclude: ['@mediapipe/tasks-vision'] },
plugins: [
  react(),
  {
    name: 'coop-coep',
    configureServer(server) {
      server.middlewares.use((_req, res, next) => {
        res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
        res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
        next();
      });
    },
  },
],
```

---

## Architecture

```
src/
├── App.tsx                  Routing shell — NavTabs + page swap
├── pages/
│   ├── InterpreterPage.tsx  Live transcription view
│   └── LearnPage.tsx        Game loop (useReducer state machine)
├── hooks/
│   └── useHandTracking.ts   Webcam init + RAF loop + confidence buffer
├── lib/
│   ├── HandDetector.ts      Thin wrapper around @mediapipe/tasks-vision HandLandmarker
│   ├── aslClassifier.ts     Heuristic A–Z classifier (21 landmarks → letter | null)
│   ├── letterFeedback.ts    Per-letter hints + joint highlight map
│   └── learningData.ts      Level definitions, word lists, scoring constants
└── components/
    ├── CameraView.tsx        <video> + canvas skeleton overlay (letterbox-aware)
    ├── TranscriptPanel.tsx   Scrollable text output
    ├── ControlBar.tsx        Space / Clear buttons
    ├── LegendPanel.tsx       A–Z reference grid
    └── QuickWordsPanel.tsx   One-tap common word buttons
```

---

## How the classifier works (`aslClassifier.ts`)

### Coordinate system

MediaPipe normalises all 21 landmarks to `[0, 1]` in both x and y.  
`y` **increases downward** (0 = top of frame, 1 = bottom).

### Scale-invariant distances

All threshold checks use normalised distances:

```
nd(a, b) = euclidean(lm[a], lm[b]) / handSize
handSize = euclidean(WRIST, MIDDLE_MCP)
```

This makes thresholds work regardless of how close the hand is to the camera.

### Finger "up" test

```
isFingerUp(tip, pip) = lm[tip].y < lm[pip].y
```

Because y increases downward, a tip that is _higher on screen_ has a smaller y value than its PIP joint.

### Thumb extension (handedness-agnostic)

```
isThumbExtended = dist(THUMB_TIP, INDEX_MCP) > dist(THUMB_MCP, INDEX_MCP) × 1.1
```

Comparing distances from a common anchor (INDEX_MCP) avoids flipping with left/right hand or mirrored camera.

### Classification order

The classifier checks signs from most-constrained to least-constrained to avoid false positives:

1. All four fingers up → **B** / **SPACE**
2. Three fingers up → **W**
3. Special combos → **ILY**, **Y**, **K**
4. Pinky only → **I**
5. Index + middle → **H** (sideways) / **R** (crossed) / **U** (together) / **V** (spread)
6. OK-circle with three up → **F**
7. Index-only bent hook → **X**
8. Index only up → **L** / **D** / **G**
9. All fingers down, thumb extended → **SPACE** (thumbs-up) / **C** / **A**
10. All fingers down, no thumb, circle → **O**
11. Thumb tucked variants → **T** / **N** / **M**
12. Tight fist variants → **E** / **S**

The A/O ordering is critical: `A` is checked _before_ `O` because in the A sign the thumb sits alongside the fist, producing a small THUMB_TIP↔INDEX_TIP distance that would falsely trigger the O circle check.

### Quality gate

```ts
if (handSize(landmarks) < 0.04) return null;
```

Ignores detections where the hand is too far from the camera or the landmark model has produced a degenerate result.

---

## Confidence buffer (`useHandTracking.ts`)

A letter is only confirmed after it appears in **8 consecutive frames** (`STREAK_REQUIRED = 8`). This prevents single-frame glitches from polluting the transcript.

```
streak.count++ when detected === streak.letter
streak reset   when a different letter appears
confirmed      when streak.count >= 8 AND detected !== lastConfirmed
```

`lastConfirmedRef` prevents the same letter from being re-appended unless the user's hand moves away first (streak resets on sign change, clearing `lastConfirmedRef`). `resetConfirmation()` is exposed to the Learn mode so back-to-back identical letters in a word (e.g. the two L's in "HELLO") each confirm independently.

---

## Canvas overlay (`CameraView.tsx`)

The video uses CSS `object-contain`, so when the video aspect ratio differs from the container the image is letterboxed with black bars. Landmark coordinates must be offset and scaled to land on the correct pixels:

```ts
const videoAR     = video.videoWidth / video.videoHeight;
const containerAR = container.clientWidth / container.clientHeight;

let displayW, displayH, offX, offY;
if (videoAR > containerAR) {
  displayW = container.clientWidth;
  displayH = displayW / videoAR;
  offX = 0;
  offY = (container.clientHeight - displayH) / 2;
} else {
  displayH = container.clientHeight;
  displayW = displayH * videoAR;
  offX = (container.clientWidth - displayW) / 2;
  offY = 0;
}
```

The video is CSS-mirrored (`scaleX(-1)`) for a natural selfie view. The canvas x-coordinates flip to match:

```ts
const px = (1 - lm.x) * displayW + offX;
const py = lm.y * displayH + offY;
```

Joint colours: green (`rgba(74,222,128,1)`) = correct, red (`rgba(248,113,113,1)`) = error, orange (`rgba(251,146,60,1)`) = warning. Highlighted joints emit a glow via `ctx.shadowColor / shadowBlur`.

---

## Per-letter feedback (`letterFeedback.ts`)

`getLetterFeedback(targetLetter, landmarks)` returns:

| Field | Type | Description |
|---|---|---|
| `hints` | `string[]` | Up to 3 plain-English correction hints |
| `highlights` | `Map<landmarkIndex, 'correct'\|'error'\|'warning'>` | Joint colours for the canvas |
| `matchPct` | `number` | 0–100: percentage of finger states matching the target |

**Pass 1** — each finger is compared against an expected up/down state table. Mismatches produce "Extend your index finger upward" / "Curl your ring finger down" hints.

**Pass 2** — letter-specific geometry checks catch finer distinctions the binary up/down test misses: V vs U spread, R crossing, H hand rotation, C vs O openness, O circle closure, thumb placement for A/S/B, etc.

---

## Learning mode game loop (`LearnPage.tsx`)

### State machine

```
start ──► playing ──► letter-flash (600 ms) ──► playing (next letter)
              │                                         │
              └──► word-flash  (1 800 ms) ──► playing (next word)
                                                │
                                          level-flash (2 200 ms)
                                                │
                                             finished
```

Implemented with `useReducer`. Phase transitions with timers are fired from `useEffect` watching `gs.phase`.

### Scoring

```
letterPts   = LETTER_SCORE × (0.6 + 0.4 × confidence)  →  60–100 pts
streakBonus = streak × STREAK_BONUS                     →  10 pts per consecutive correct
wordBonus   = word.length × WORD_BONUS_PER_LETTER       →  20 pts per letter in word
```

### Levels

| Level | Word length | Example words |
|---|---|---|
| Starter | 3 | CAT, DOG, SUN |
| Beginner | 4 | DUCK, FISH, FROG |
| Intermediate | 5 | APPLE, TIGER, MANGO |
| Advanced | 6+ | TURTLE, BANANA, CHERRY |
| Expert | 8+ | ELEPHANT, CHAMPION |

Alphabet mode loops through A–Y (no J or Z — require motion) indefinitely.

### Camera fix

`CameraView` (and its `<video>` element) is **always mounted** regardless of game phase. Previously the start / level-flash / finished phases returned early JSX without a `<video>` element, so `videoRef.current` was null when `useHandTracking` tried to attach the camera stream. Now overlays are layered on top of the persistent camera feed.

---

## Tech stack

| Library | Purpose |
|---|---|
| React 18 | UI + state |
| Tailwind CSS v3 | Styling |
| @mediapipe/tasks-vision | Hand landmark model (GPU delegate, VIDEO mode) |
| Lucide React | Icons |
| Vite | Build tool |
