import { Zap } from 'lucide-react';

const WORD_GROUPS: { label: string; color: string; words: string[] }[] = [
  { label: 'Greetings', color: 'bg-brand-50 border-brand-200 text-brand-700 hover:bg-brand-100',
    words: ['HELLO', 'HI', 'GOODBYE', 'GOOD MORNING', 'GOOD NIGHT'] },
  { label: 'Polite', color: 'bg-gsuccess-50 border-green-200 text-green-700 hover:bg-green-100',
    words: ['PLEASE', 'THANK YOU', 'SORRY', "YOU'RE WELCOME"] },
  { label: 'Basic', color: 'bg-gwarning-50 border-yellow-200 text-yellow-700 hover:bg-yellow-100',
    words: ['YES', 'NO', 'HELP', 'STOP', 'MORE', 'WAIT'] },
  { label: 'Questions', color: 'bg-purple-50 border-purple-200 text-purple-700 hover:bg-purple-100',
    words: ['WHAT', 'WHO', 'WHERE', 'WHEN', 'WHY', 'HOW'] },
  { label: 'People', color: 'bg-gdanger-50 border-red-200 text-red-700 hover:bg-red-100',
    words: ['I', 'YOU', 'WE', 'THEY', 'MY', 'YOUR'] },
];

interface Props {
  onWord: (word: string) => void;
}

export function QuickWordsPanel({ onWord }: Props) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-gray-500">
        <Zap size={14} />
        <span className="text-xs font-medium uppercase tracking-widest">Quick Words</span>
      </div>

      {WORD_GROUPS.map(group => (
        <div key={group.label} className="flex flex-col gap-1.5">
          <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest pl-0.5">
            {group.label}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {group.words.map(word => (
              <button
                key={word}
                onClick={() => onWord(word + ' ')}
                className={`
                  px-2.5 py-1 rounded-full text-xs font-medium
                  border shadow-sm transition-all duration-100
                  ${group.color}
                `}
              >
                {word}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
