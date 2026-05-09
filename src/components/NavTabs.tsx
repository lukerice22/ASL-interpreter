import { Camera, GraduationCap } from 'lucide-react';

export type TabId = 'interpret' | 'learn';

interface Props {
  current: TabId;
  onChange: (tab: TabId) => void;
}

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'interpret', label: 'Interpreter', icon: <Camera size={15} /> },
  { id: 'learn',     label: 'Learn ASL',   icon: <GraduationCap size={15} /> },
];

export function NavTabs({ current, onChange }: Props) {
  return (
    <div className="flex-shrink-0 flex items-center bg-white border-b border-gray-200 shadow-sm px-4">
      {/* Brand */}
      <div className="flex items-center gap-2 mr-6 py-3">
        <div className="flex gap-0.5">
          <span className="w-2.5 h-2.5 rounded-full bg-brand-400" />
          <span className="w-2.5 h-2.5 rounded-full bg-gdanger-400" />
          <span className="w-2.5 h-2.5 rounded-full bg-gwarning-400" />
          <span className="w-2.5 h-2.5 rounded-full bg-gsuccess-400" />
        </div>
        <span className="text-sm font-semibold text-gray-700 tracking-tight">
          ASL Interpreter
        </span>
      </div>

      {/* Tabs */}
      <div className="flex h-full">
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            className={`
              relative flex items-center gap-2 px-4 py-3 text-sm font-medium
              transition-colors duration-150 border-b-2 -mb-px
              ${current === tab.id
                ? 'text-brand-500 border-brand-500'
                : 'text-gray-500 border-transparent hover:text-gray-700 hover:bg-gray-50'}
            `}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  );
}
