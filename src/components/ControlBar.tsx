import { Trash2, Space } from 'lucide-react';

interface Props {
  onSpace: () => void;
  onClear: () => void;
  disabled?: boolean;
}

export function ControlBar({ onSpace, onClear, disabled }: Props) {
  return (
    <div className="flex gap-2">
      <button
        onClick={onSpace}
        disabled={disabled}
        className="
          flex items-center gap-2 px-4 py-2 rounded-lg
          bg-brand-50 hover:bg-brand-100 active:bg-brand-200
          border border-brand-200 hover:border-brand-300
          text-brand-600 hover:text-brand-700
          text-sm font-medium shadow-sm transition-all duration-100
          disabled:opacity-40 disabled:cursor-not-allowed
        "
      >
        <Space size={14} />
        <span>Space</span>
        <kbd className="ml-1 px-1.5 py-0.5 text-xs bg-white rounded border border-brand-200 text-brand-400">⎵</kbd>
      </button>

      <button
        onClick={onClear}
        disabled={disabled}
        className="
          flex items-center gap-2 px-4 py-2 rounded-lg
          bg-gdanger-50 hover:bg-red-100 active:bg-red-200
          border border-red-200 hover:border-gdanger-400/60
          text-gdanger-500 hover:text-gdanger-600
          text-sm font-medium shadow-sm transition-all duration-100
          disabled:opacity-40 disabled:cursor-not-allowed
        "
      >
        <Trash2 size={14} />
        <span>Clear</span>
      </button>
    </div>
  );
}
