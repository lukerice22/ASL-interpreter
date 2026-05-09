import { useState } from 'react';
import { NavTabs, type TabId } from './components/NavTabs';
import { InterpreterPage }     from './pages/InterpreterPage';
import { LearnPage }           from './pages/LearnPage';

export default function App() {
  const [tab, setTab] = useState<TabId>('interpret');

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-slate-50 text-gray-800">
      <NavTabs current={tab} onChange={setTab} />
      <div className="flex-1 min-h-0">
        {tab === 'interpret' ? <InterpreterPage /> : <LearnPage />}
      </div>
    </div>
  );
}
