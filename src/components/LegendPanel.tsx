import { BookOpen } from 'lucide-react';
import { ASL_HINTS } from '../lib/aslClassifier';

const MOTION_ONLY = new Set(['J', 'Z']);

interface Props {
  pendingLetter: string | null;
}

export function LegendPanel({ pendingLetter }: Props) {
  const entries = Object.entries(ASL_HINTS);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-gray-500">
        <BookOpen size={14} />
        <span className="text-xs font-medium uppercase tracking-widest">Gesture Reference</span>
      </div>

      <div className="grid grid-cols-1 gap-1">
        {entries.map(([letter, hint]) => {
          const isActive  = pendingLetter === letter;
          const isMotion  = MOTION_ONLY.has(letter);
          const isSpecial = letter === 'SPACE' || letter === 'ILY';

          return (
            <div
              key={letter}
              className={`
                flex items-start gap-2 px-2.5 py-1.5 rounded-lg text-xs
                transition-colors duration-75
                ${isActive
                  ? 'bg-brand-50 border border-brand-200 shadow-sm'
                  : isMotion
                    ? 'opacity-35'
                    : 'hover:bg-gray-100 border border-transparent'}
              `}
            >
              <span className={`
                font-bold font-mono text-sm w-7 text-center flex-shrink-0 leading-tight
                ${isActive ? 'text-brand-500' : isSpecial ? 'text-purple-500' : 'text-gray-500'}
              `}>
                {letter === 'SPACE' ? '⎵' : letter}
                {isMotion && <span className="text-[8px] text-gdanger-400 block leading-none">✗</span>}
              </span>
              <span className={`leading-snug ${isActive ? 'text-gray-700 font-medium' : 'text-gray-500'}`}>
                {hint}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
