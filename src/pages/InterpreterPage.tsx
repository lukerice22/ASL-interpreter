import { useCallback, useRef, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

import { useHandTracking }  from '../hooks/useHandTracking';
import { CameraView }       from '../components/CameraView';
import { TranscriptPanel }  from '../components/TranscriptPanel';
import { ControlBar }       from '../components/ControlBar';
import { LegendPanel }      from '../components/LegendPanel';
import { QuickWordsPanel }  from '../components/QuickWordsPanel';
import { ASL_HINTS }        from '../lib/aslClassifier';
import { Delete }           from 'lucide-react';

export function InterpreterPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [transcript, setTranscript] = useState('');

  const handleLetterConfirmed = useCallback((letter: string) => {
    setTranscript(prev => letter === 'SPACE' ? prev + ' ' : prev + letter);
  }, []);

  const { landmarks, pendingLetter, confidence, loading, error } = useHandTracking({
    videoRef: videoRef as React.RefObject<HTMLVideoElement>,
    onLetterConfirmed: handleLetterConfirmed,
  });

  const handleSpace     = useCallback(() => setTranscript(p => p + ' '), []);
  const handleClear     = useCallback(() => setTranscript(''), []);
  const handleBackspace = useCallback(() => setTranscript(p => p.slice(0, -1)), []);
  const handleWord      = useCallback((w: string) => setTranscript(p => p + w), []);

  const hint = pendingLetter ? ASL_HINTS[pendingLetter] : null;

  return (
    <div className="h-full flex flex-col bg-slate-50">

      {/* Status bar */}
      <div className="flex-shrink-0 flex items-center justify-between px-5 py-2 bg-white border-b border-gray-200">
        <span className="text-xs text-gray-400 font-medium uppercase tracking-widest">
          Live Finger-Spelling Interpreter
        </span>
        <div className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full ${
          loading ? 'bg-yellow-50 text-yellow-700 border border-yellow-200'
          : error  ? 'bg-gdanger-50 text-gdanger-500 border border-red-200'
          :          'bg-gsuccess-50 text-gsuccess-500 border border-green-200'
        }`}>
          {loading
            ? <><div className="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-pulse" /> Loading</>
            : error
            ? <><WifiOff size={10} /> Error</>
            : <><Wifi size={10} /> Live</>}
        </div>
      </div>

      {/* Main grid */}
      <main className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[3fr_2fr] gap-4 p-4">

        {/* Left: camera + detection bar + hint */}
        <div className="min-h-0 flex flex-col gap-0">
          <div className="flex-1 min-h-0">
            <CameraView
              videoRef={videoRef as React.RefObject<HTMLVideoElement>}
              landmarks={landmarks}
              pendingLetter={pendingLetter}
              confidence={confidence}
              loading={loading}
              error={error}
            />
          </div>

          {/* Detection bar — directly below camera */}
          <div className="flex-shrink-0 flex items-center gap-3 px-3 py-2.5 bg-white border border-t-0 border-gray-200 rounded-b-xl shadow-sm">
            <div className={`flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-lg border-2 transition-colors duration-100 ${
              confidence >= 1 ? 'border-gsuccess-400 bg-gsuccess-50' : 'border-gray-200 bg-slate-50'
            }`}>
              {pendingLetter
                ? <span className={`text-2xl font-bold font-mono leading-none ${confidence >= 1 ? 'text-gsuccess-400' : 'text-brand-400'}`}>
                    {pendingLetter === 'SPACE' ? '⎵' : pendingLetter}
                  </span>
                : <span className="text-base text-gray-300">—</span>}
            </div>

            <div className="flex-1 flex flex-col gap-1 min-w-0">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-400 font-medium uppercase tracking-wide">
                  {pendingLetter ? 'Detecting' : 'Waiting for sign'}
                </span>
                <span className={`text-xs font-semibold tabular-nums ${confidence >= 1 ? 'text-gsuccess-400' : 'text-brand-400'}`}>
                  {Math.round(confidence * 100)}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-75 ${confidence >= 1 ? 'bg-gsuccess-400' : 'bg-brand-400'}`}
                  style={{ width: `${confidence * 100}%` }}
                />
              </div>
            </div>

            <p className="flex-shrink-0 text-xs text-gray-400 font-medium">
              {confidence >= 1
                ? '✓ Confirmed!'
                : pendingLetter
                ? `Hold ${Math.ceil((1 - confidence) * 8)} more…`
                : 'Show a sign'}
            </p>
          </div>

          {/* Hint */}
          <div className="flex-shrink-0 h-5 flex items-center justify-center mt-1.5">
            {hint && (
              <p className="text-xs text-gray-400 text-center animate-fade-in truncate max-w-full px-2">
                {hint}
              </p>
            )}
          </div>
        </div>

        {/* Right: transcript always visible, controls, scrollable section */}
        <div className="min-h-0 flex flex-col gap-3">

          {/* Transcript — always visible */}
          <div className="flex-shrink-0">
            <TranscriptPanel transcript={transcript} />
          </div>

          {/* Controls */}
          <div className="flex-shrink-0 flex items-center gap-2">
            <button
              onClick={handleBackspace}
              disabled={loading || transcript.length === 0}
              title="Backspace"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-gray-50 border border-gray-200 text-gray-500 hover:text-gray-700 text-xs font-medium shadow-sm transition-all disabled:opacity-40"
            >
              <Delete size={13} /><span>⌫</span>
            </button>
            <ControlBar onSpace={handleSpace} onClear={handleClear} disabled={loading} />
          </div>

          {/* Scrollable: quick words + legend */}
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-4 pr-0.5">
            <QuickWordsPanel onWord={handleWord} />
            <div className="pb-2"><LegendPanel pendingLetter={pendingLetter} /></div>
          </div>
        </div>
      </main>
    </div>
  );
}
