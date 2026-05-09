import { useEffect, useRef } from 'react';
import { Type } from 'lucide-react';

interface Props {
  transcript: string;
}

export function TranscriptPanel({ transcript }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-gray-500">
        <Type size={14} />
        <span className="text-xs font-medium uppercase tracking-widest">Live Transcript</span>
      </div>

      <div className="min-h-[120px] bg-white border border-gray-200 rounded-xl p-4 shadow-card overflow-y-auto">
        {transcript ? (
          <p className="font-mono text-lg text-gray-800 whitespace-pre-wrap break-all leading-relaxed tracking-wide">
            {transcript}
            <span className="inline-block w-0.5 h-5 bg-brand-400 ml-0.5 align-middle animate-pulse" />
          </p>
        ) : (
          <p className="text-sm text-gray-400 italic select-none">
            Detected letters will appear here…
          </p>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="text-right">
        <span className="text-xs text-gray-400">
          {transcript.length} char{transcript.length !== 1 ? 's' : ''}
        </span>
      </div>
    </div>
  );
}
