/**
 * LearnPage.tsx  —  "Duolingo for ASL" game
 *
 * CameraView is ALWAYS mounted — start/level-flash/finished are overlays
 * or right-panel content so the video element always exists for useHandTracking.
 */

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { BookOpen, ChevronRight, RefreshCw, Star, Trophy, Zap } from 'lucide-react';

import { useHandTracking }  from '../hooks/useHandTracking';
import { CameraView }       from '../components/CameraView';
import { getLetterFeedback, type HighlightState } from '../lib/letterFeedback';
import { LEVELS, ALPHABET_WORD, LETTER_SCORE, STREAK_BONUS, WORD_BONUS_PER_LETTER } from '../lib/learningData';
import { ASL_HINTS } from '../lib/aslClassifier';
import type { NormalizedLandmark } from '../lib/HandDetector';

// ─── State machine ────────────────────────────────────────────────────────

type Phase = 'start' | 'playing' | 'letter-flash' | 'word-flash' | 'level-flash' | 'finished';

interface GameState {
  phase: Phase;
  mode: 'words' | 'alphabet';
  levelIdx: number;
  wordIdx: number;
  letterIdx: number;
  score: number;
  streak: number;
  lastPts: number;
  wordsCompleted: number;
}

type Action =
  | { type: 'START_LEVEL';    levelIdx: number }
  | { type: 'START_ALPHABET' }
  | { type: 'LETTER_OK';      confidence: number }
  | { type: 'ADVANCE_LETTER' }
  | { type: 'ADVANCE_WORD' }
  | { type: 'ADVANCE_LEVEL' }
  | { type: 'RESET' };

const INIT: GameState = {
  phase: 'start', mode: 'words', levelIdx: 0, wordIdx: 0,
  letterIdx: 0, score: 0, streak: 0, lastPts: 0, wordsCompleted: 0,
};

function currentWords(state: GameState): string[] {
  return state.mode === 'alphabet' ? [ALPHABET_WORD] : LEVELS[state.levelIdx].words;
}

function reducer(s: GameState, a: Action): GameState {
  switch (a.type) {
    case 'START_LEVEL':
      return { ...INIT, phase: 'playing', mode: 'words', levelIdx: a.levelIdx };
    case 'START_ALPHABET':
      return { ...INIT, phase: 'playing', mode: 'alphabet', levelIdx: 0 };
    case 'LETTER_OK': {
      if (s.phase !== 'playing') return s;
      const pts   = Math.round(LETTER_SCORE * (0.6 + 0.4 * a.confidence)) + s.streak * STREAK_BONUS;
      const word  = currentWords(s)[s.wordIdx % currentWords(s).length];
      return { ...s, phase: s.letterIdx + 1 >= word.length ? 'word-flash' : 'letter-flash',
               score: s.score + pts, streak: s.streak + 1, lastPts: pts };
    }
    case 'ADVANCE_LETTER':
      if (s.phase !== 'letter-flash') return s;
      return { ...s, phase: 'playing', letterIdx: s.letterIdx + 1 };
    case 'ADVANCE_WORD': {
      if (s.phase !== 'word-flash') return s;
      const words    = currentWords(s);
      const wordPts  = words[s.wordIdx % words.length].length * WORD_BONUS_PER_LETTER;
      const newScore = s.score + wordPts;
      const total    = s.wordsCompleted + 1;
      if (s.mode === 'alphabet') return { ...s, phase: 'playing', wordIdx: 0, letterIdx: 0, score: newScore, wordsCompleted: total };
      const lastWord  = s.wordIdx + 1 >= words.length;
      const lastLevel = s.levelIdx + 1 >= LEVELS.length;
      if (lastWord && lastLevel) return { ...s, phase: 'finished', score: newScore, wordsCompleted: total };
      if (lastWord) return { ...s, phase: 'level-flash', score: newScore, wordsCompleted: total };
      return { ...s, phase: 'playing', wordIdx: s.wordIdx + 1, letterIdx: 0, score: newScore, wordsCompleted: total };
    }
    case 'ADVANCE_LEVEL':
      if (s.phase !== 'level-flash') return s;
      return { ...s, phase: 'playing', levelIdx: s.levelIdx + 1, wordIdx: 0, letterIdx: 0, streak: 0 };
    case 'RESET':
      return INIT;
  }
}

// ─── FingerDiagram ────────────────────────────────────────────────────────

const EXPECTED_FINGERS: Record<string, Partial<Record<string, boolean>>> = {
  A: { T: true, I: false, M: false, R: false, P: false },
  B: { T: false, I: true, M: true, R: true, P: true },
  C: { T: true, I: false, M: false, R: false, P: false },
  D: { T: false, I: true, M: false, R: false, P: false },
  E: { T: false, I: false, M: false, R: false, P: false },
  F: { I: false, M: true, R: true, P: true },
  G: { T: false, I: true, M: false, R: false, P: false },
  H: { T: false, I: true, M: true, R: false, P: false },
  I: { T: false, I: false, M: false, R: false, P: true },
  ILY: { T: true, I: true, M: false, R: false, P: true },
  K: { T: true, I: true, M: true, R: false, P: false },
  L: { T: true, I: true, M: false, R: false, P: false },
  M: { T: false, I: false, M: false, R: false, P: false },
  N: { T: false, I: false, M: false, R: false, P: false },
  O: { T: false, I: false, M: false, R: false, P: false },
  P: { T: true, I: false, M: false, R: false, P: false },
  Q: { T: false, I: false, M: false, R: false, P: false },
  R: { T: false, I: true, M: true, R: false, P: false },
  S: { T: false, I: false, M: false, R: false, P: false },
  T: { T: false, I: false, M: false, R: false, P: false },
  U: { T: false, I: true, M: true, R: false, P: false },
  V: { T: false, I: true, M: true, R: false, P: false },
  W: { T: false, I: true, M: true, R: true, P: false },
  X: { T: false, I: false, M: false, R: false, P: false },
  Y: { T: true, I: false, M: false, R: false, P: true },
  SPACE: { T: true, I: true, M: true, R: true, P: true },
};

function isFingerActuallyUp(lm: NormalizedLandmark[], tip: number, pip: number) {
  return lm[tip].y < lm[pip].y;
}

function FingerDiagram({ targetLetter, landmarks }: { targetLetter: string; landmarks: NormalizedLandmark[] | null }) {
  const expected = EXPECTED_FINGERS[targetLetter] ?? {};
  const actual = useMemo(() => {
    if (!landmarks || landmarks.length < 21) return { T: false, I: false, M: false, R: false, P: false };
    return {
      T: landmarks[4].y < landmarks[2].y,
      I: isFingerActuallyUp(landmarks, 8, 6),
      M: isFingerActuallyUp(landmarks, 12, 10),
      R: isFingerActuallyUp(landmarks, 16, 14),
      P: isFingerActuallyUp(landmarks, 20, 18),
    };
  }, [landmarks]);

  const bars = [
    { key: 'T', label: 'Thumb' }, { key: 'I', label: 'Index' },
    { key: 'M', label: 'Mid' },   { key: 'R', label: 'Ring' },
    { key: 'P', label: 'Pink' },
  ];

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-gray-400 font-medium uppercase tracking-widest">Finger positions</span>
      <div className="flex items-end gap-1.5 bg-white border border-gray-200 rounded-xl p-3 shadow-sm">
        {bars.map(({ key, label }) => {
          const exp = expected[key] as boolean | undefined;
          const act = actual[key as keyof typeof actual];
          const state = exp === undefined ? 'neutral' : act === exp ? 'correct' : 'error';
          return (
            <div key={key} className="flex flex-col items-center gap-1 w-8">
              <span className={`text-[10px] font-mono ${exp === true ? 'text-gsuccess-400' : exp === false ? 'text-gray-300' : 'text-transparent'}`}>
                {exp === true ? '↑' : exp === false ? '↓' : '·'}
              </span>
              <div className={`w-5 rounded transition-all duration-150 ${exp === true ? 'h-10' : 'h-4'} ${
                state === 'correct' ? 'bg-gsuccess-400' :
                state === 'error'   ? 'bg-gdanger-400 ring-2 ring-gdanger-400/30' : 'bg-gray-200'
              }`} />
              <span className="text-[9px] font-medium text-gray-400 uppercase">{label}</span>
            </div>
          );
        })}
        <div className="ml-auto flex flex-col items-end gap-1 text-[9px] font-medium">
          <span className="flex items-center gap-1 text-gsuccess-400"><span className="w-2 h-2 rounded-sm bg-gsuccess-400" />ok</span>
          <span className="flex items-center gap-1 text-gdanger-400"><span className="w-2 h-2 rounded-sm bg-gdanger-400" />wrong</span>
          <span className="flex items-center gap-1 text-gray-400"><span className="w-2 h-2 rounded-sm bg-gray-200" />n/a</span>
        </div>
      </div>
    </div>
  );
}

// ─── WordProgress ─────────────────────────────────────────────────────────

function WordProgress({ word, letterIdx, phase }: { word: string; letterIdx: number; phase: Phase }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs text-gray-400 font-medium uppercase tracking-widest">Spell this word</span>
      <div className="flex gap-1.5 flex-wrap">
        {word.split('').map((ch, i) => {
          const done    = i < letterIdx || phase === 'word-flash';
          const current = i === letterIdx && phase === 'playing';
          const flash   = i === letterIdx - 1 && phase === 'letter-flash';
          return (
            <div key={i} className={`
              w-9 h-9 flex items-center justify-center rounded-lg border-2 font-bold font-mono text-base
              transition-all duration-150
              ${done    ? 'bg-gsuccess-50 border-gsuccess-400 text-gsuccess-400' : ''}
              ${current ? 'bg-brand-50 border-brand-400 text-brand-500 shadow-md scale-110' : ''}
              ${flash   ? 'bg-gsuccess-50 border-gsuccess-400 text-gsuccess-400 scale-105' : ''}
              ${!done && !current && !flash ? 'bg-white border-gray-200 text-gray-300 shadow-sm' : ''}
            `}>
              {ch}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── ScoreBar ─────────────────────────────────────────────────────────────

function ScoreBar({ score, streak, levelName, wordsCompleted }: { score: number; streak: number; levelName: string; wordsCompleted: number }) {
  return (
    <div className="flex-shrink-0 flex items-center gap-3 px-4 py-2 bg-white border-b border-gray-200">
      <div className="flex items-center gap-1.5 text-sm font-semibold">
        <Trophy size={14} className="text-gwarning-400" />
        <span className="text-gray-700 tabular-nums">{score.toLocaleString()}</span>
        <span className="text-gray-400 font-normal text-xs">pts</span>
      </div>
      {streak > 1 && (
        <div className="flex items-center gap-1 text-xs font-semibold text-orange-500 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-full">
          <Zap size={10} />{streak}× streak
        </div>
      )}
      <div className="flex items-center gap-1 text-xs text-gray-400">
        <Star size={10} className="text-gwarning-400" />
        <span className="font-medium">{levelName}</span>
      </div>
      <div className="ml-auto text-xs text-gray-400">
        {wordsCompleted} word{wordsCompleted !== 1 ? 's' : ''} done
      </div>
    </div>
  );
}

// ─── StartPanel ───────────────────────────────────────────────────────────

const LEVEL_COLORS = [
  'border-brand-200 bg-brand-50 hover:border-brand-400',
  'border-green-200 bg-gsuccess-50 hover:border-gsuccess-400',
  'border-yellow-200 bg-gwarning-50 hover:border-gwarning-400',
  'border-orange-200 bg-orange-50 hover:border-orange-400',
  'border-red-200 bg-gdanger-50 hover:border-gdanger-400',
];

function StartPanel({ dispatch }: { dispatch: React.Dispatch<Action> }) {
  return (
    <div className="flex flex-col gap-4 py-1">
      <div>
        <h2 className="text-base font-bold text-gray-800">ASL Spelling Challenge</h2>
        <p className="text-xs text-gray-400 mt-0.5">
          Spell words letter-by-letter with ASL signs.<br />
          Hold each sign steady to confirm it.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {LEVELS.map((level, i) => (
          <button
            key={level.id}
            onClick={() => dispatch({ type: 'START_LEVEL', levelIdx: level.id })}
            className={`flex flex-col items-start gap-1.5 p-3 rounded-xl border-2 text-left transition-all duration-100 group bg-white ${LEVEL_COLORS[i % LEVEL_COLORS.length]}`}
          >
            <div className="flex items-center gap-2 w-full">
              <span className="text-xl">{level.emoji}</span>
              <span className="text-sm font-semibold text-gray-700 group-hover:text-gray-900">{level.name}</span>
              <ChevronRight size={13} className="ml-auto text-gray-300 group-hover:text-gray-500" />
            </div>
            <p className="text-[11px] text-gray-400">{level.description}</p>
            <div className="flex gap-1 flex-wrap">
              {level.words.slice(0, 3).map(w => (
                <span key={w} className="text-[10px] font-mono text-gray-500 bg-white/80 border border-gray-200 px-1.5 py-0.5 rounded-full">{w}</span>
              ))}
              {level.words.length > 3 && <span className="text-[10px] text-gray-300">+{level.words.length - 3} more</span>}
            </div>
          </button>
        ))}
      </div>

      <button
        onClick={() => dispatch({ type: 'START_ALPHABET' })}
        className="flex items-center justify-center gap-2 p-3 rounded-xl border-2 border-purple-200 bg-purple-50 hover:bg-purple-100 hover:border-purple-400 text-purple-600 text-sm font-semibold transition-all duration-100"
      >
        <BookOpen size={14} />
        Full Alphabet (A → Y)
      </button>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────

export function LearnPage() {
  const videoRef    = useRef<HTMLVideoElement>(null);
  const [gs, dispatch] = useReducer(reducer, INIT);
  const gsRef       = useRef(gs);
  gsRef.current     = gs;

  const confidenceRef = useRef(0);
  const [wrongFlash, setWrongFlash] = useState(false);
  const wrongTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [floats, setFloats] = useState<{ id: number; pts: number }[]>([]);
  const floatIdRef = useRef(0);

  const words       = useMemo(() => currentWords(gs), [gs]);
  const currentWord = words[gs.wordIdx % words.length] ?? '';
  const targetLetter = (gs.phase === 'playing' || gs.phase === 'letter-flash') ? currentWord[gs.letterIdx] ?? null : null;
  const levelName    = gs.mode === 'alphabet' ? 'Alphabet' : LEVELS[gs.levelIdx]?.name ?? '';

  useEffect(() => {
    if (gs.phase === 'letter-flash') { const t = setTimeout(() => dispatch({ type: 'ADVANCE_LETTER' }), 600);  return () => clearTimeout(t); }
    if (gs.phase === 'word-flash')   { const t = setTimeout(() => dispatch({ type: 'ADVANCE_WORD' }),   1800); return () => clearTimeout(t); }
    if (gs.phase === 'level-flash')  { const t = setTimeout(() => dispatch({ type: 'ADVANCE_LEVEL' }),  2200); return () => clearTimeout(t); }
  }, [gs.phase]);

  const onLetterConfirmed = useCallback((letter: string) => {
    const { phase, letterIdx } = gsRef.current;
    const word = currentWords(gsRef.current)[gsRef.current.wordIdx % currentWords(gsRef.current).length];
    const target = phase === 'playing' ? word?.[letterIdx] : null;
    if (!target) return;
    if (letter === target) {
      dispatch({ type: 'LETTER_OK', confidence: confidenceRef.current });
      const id = ++floatIdRef.current;
      const pts = Math.round(LETTER_SCORE * (0.6 + 0.4 * confidenceRef.current)) + gsRef.current.streak * STREAK_BONUS;
      setFloats(prev => [...prev, { id, pts }]);
      setTimeout(() => setFloats(prev => prev.filter(f => f.id !== id)), 1200);
    } else {
      if (wrongTimerRef.current) clearTimeout(wrongTimerRef.current);
      setWrongFlash(true);
      wrongTimerRef.current = setTimeout(() => setWrongFlash(false), 900);
    }
  }, []);

  const { landmarks, pendingLetter, confidence, loading, error, resetConfirmation } = useHandTracking({
    videoRef: videoRef as React.RefObject<HTMLVideoElement>,
    onLetterConfirmed,
  });

  const prevLetterIdx = useRef(gs.letterIdx);
  useEffect(() => {
    if (gs.letterIdx !== prevLetterIdx.current) { prevLetterIdx.current = gs.letterIdx; resetConfirmation(); }
  }, [gs.letterIdx, resetConfirmation]);

  confidenceRef.current = confidence;

  const feedback = useMemo(() => {
    if (!targetLetter || !landmarks || gs.phase !== 'playing') return null;
    return getLetterFeedback(targetLetter, landmarks);
  }, [targetLetter, landmarks, gs.phase]);

  const letterStatus: 'correct' | 'wrong' | null =
    wrongFlash ? 'wrong'
    : (pendingLetter && targetLetter && pendingLetter === targetLetter) ? 'correct'
    : null;

  const highlights = feedback?.highlights as Map<number, HighlightState> | undefined;
  const isActiveGame = gs.phase !== 'start';

  // Camera overlays
  const wordDoneOverlay = gs.phase === 'word-flash' && (
    <div className="absolute inset-0 bg-white/85 backdrop-blur-sm flex flex-col items-center justify-center gap-3 rounded-xl z-10 pointer-events-none">
      <div className="text-4xl">✨</div>
      <p className="text-2xl font-bold text-gsuccess-400">{currentWord}</p>
      <p className="text-sm text-gray-500 font-medium">+{currentWord.length * WORD_BONUS_PER_LETTER} word bonus!</p>
    </div>
  );

  const completionOverlay = (gs.phase === 'level-flash' || gs.phase === 'finished') && (
    <div className="absolute inset-0 bg-white/90 backdrop-blur-sm flex flex-col items-center justify-center gap-5 rounded-xl z-20">
      <div className="text-5xl">{gs.phase === 'finished' ? '🏆' : '🎉'}</div>
      <div className="text-center">
        <h2 className="text-xl font-bold text-gray-800">
          {gs.phase === 'finished' ? 'All Levels Complete!' : 'Level Up!'}
        </h2>
        {gs.phase === 'level-flash' && (
          <p className="text-sm text-gray-400 mt-1">Starting {LEVELS[gs.levelIdx + 1]?.name ?? ''} in a moment…</p>
        )}
      </div>
      <div className="flex items-center gap-2 text-2xl font-bold text-gwarning-400">
        <Trophy size={22} />{gs.score.toLocaleString()} pts
      </div>
      {gs.phase === 'finished' && (
        <button
          onClick={() => dispatch({ type: 'RESET' })}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-400 hover:bg-brand-500 text-white font-semibold text-sm shadow-md transition-all"
        >
          <RefreshCw size={14} /> Play Again
        </button>
      )}
    </div>
  );

  return (
    <div className="h-full flex flex-col bg-slate-50">
      {isActiveGame && (
        <ScoreBar score={gs.score} streak={gs.streak} levelName={levelName} wordsCompleted={gs.wordsCompleted} />
      )}

      <main className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[3fr_2fr] gap-4 p-4">

        {/* Left: camera — always rendered */}
        <div className="min-h-0 flex flex-col gap-2">
          <div className="flex-1 min-h-0 relative">
            <CameraView
              videoRef={videoRef as React.RefObject<HTMLVideoElement>}
              landmarks={landmarks}
              pendingLetter={pendingLetter}
              confidence={confidence}
              loading={loading}
              error={error}
              landmarkHighlights={highlights}
              letterStatus={letterStatus}
            />
            {wordDoneOverlay}
            {completionOverlay}
            {floats.map(f => (
              <div key={f.id} className="absolute top-4 right-4 text-gwarning-400 font-bold text-xl pointer-events-none select-none"
                style={{ animation: 'floatUp 1.1s ease-out forwards' }}>
                +{f.pts}
              </div>
            ))}
          </div>

          <div className="flex-shrink-0 h-5 flex items-center justify-center">
            {isActiveGame && targetLetter && (
              <p className="text-xs text-gray-400 text-center truncate max-w-full px-2">{ASL_HINTS[targetLetter] ?? ''}</p>
            )}
          </div>
        </div>

        {/* Right: start screen OR game panel */}
        <div className="min-h-0 overflow-y-auto pr-0.5">
          {gs.phase === 'start' ? (
            <StartPanel dispatch={dispatch} />
          ) : (
            <div className="flex flex-col gap-3">

              {/* Word progress */}
              <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
                <WordProgress word={currentWord} letterIdx={gs.letterIdx} phase={gs.phase} />
              </div>

              {/* Target letter + match bar */}
              <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex items-center gap-4">
                <div className="flex-shrink-0 w-16 h-16 flex items-center justify-center rounded-xl border-2 border-brand-200 bg-brand-50">
                  <span className="text-4xl font-bold font-mono text-brand-400 leading-none">{targetLetter ?? '—'}</span>
                </div>
                <div className="flex-1 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-400 font-medium uppercase tracking-wide">Sign this letter</span>
                    {feedback && (
                      <span className={`text-xs font-bold tabular-nums ${
                        feedback.matchPct >= 80 ? 'text-gsuccess-400' :
                        feedback.matchPct >= 50 ? 'text-gwarning-400' : 'text-gdanger-400'
                      }`}>{feedback.matchPct}% match</span>
                    )}
                  </div>
                  <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-150 ${
                      (feedback?.matchPct ?? 0) >= 80 ? 'bg-gsuccess-400' :
                      (feedback?.matchPct ?? 0) >= 50 ? 'bg-gwarning-400' : 'bg-gdanger-400'
                    }`} style={{ width: `${feedback?.matchPct ?? 0}%` }} />
                  </div>
                  <div className="w-full h-1 bg-gray-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-75 ${letterStatus === 'correct' ? 'bg-brand-400' : 'bg-gray-300'}`}
                      style={{ width: `${confidence * 100}%` }} />
                  </div>
                  <p className="text-[10px] text-gray-400 font-medium">
                    {confidence >= 1 ? '✓ releasing…' :
                     letterStatus === 'wrong' ? '✗ wrong sign — try again' :
                     confidence > 0 ? `Confirming… ${Math.round(confidence * 100)}%` :
                     'Show the sign to the camera'}
                  </p>
                </div>
              </div>

              {/* Finger diagram */}
              {targetLetter && <FingerDiagram targetLetter={targetLetter} landmarks={landmarks} />}

              {/* Hints */}
              {feedback && feedback.hints.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs text-gray-400 font-medium uppercase tracking-widest">Correction hints</span>
                  {feedback.hints.map((hint, i) => (
                    <div key={i} className="flex items-start gap-2 px-3 py-2 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-700">
                      <span className="flex-shrink-0 mt-0.5">⚡</span>
                      <span className="leading-snug">{hint}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Showing vs target */}
              {pendingLetter && targetLetter && pendingLetter !== targetLetter && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-gray-200 text-xs shadow-sm">
                  <span className="text-gray-400">Showing:</span>
                  <span className="text-brand-500 font-bold">{pendingLetter === 'SPACE' ? '⎵ SPACE' : pendingLetter}</span>
                  <span className="text-gray-400 ml-1">Target:</span>
                  <span className="text-gsuccess-400 font-bold">{targetLetter}</span>
                </div>
              )}

              {/* Quit */}
              <div className="pb-3">
                <button onClick={() => dispatch({ type: 'RESET' })}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-gray-50 border border-gray-200 text-xs text-gray-500 hover:text-gray-700 shadow-sm transition-all">
                  <RefreshCw size={11} /> Back to levels
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <style>{`@keyframes floatUp { 0% { opacity:1; transform:translateY(0); } 100% { opacity:0; transform:translateY(-60px); } }`}</style>
    </div>
  );
}
