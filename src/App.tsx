import React, { useState } from 'react';
import { FileText } from 'lucide-react';
import { DocumentTool } from './DocumentTool';
import { loadTheme, ThemeBanner, ThemePicker } from './themes/Theme';

const TITLE = 'BIÊN MỤC 7 TRƯỜNG NGHỊ ĐỊNH 30';

const App: React.FC = () => {
  const [theme, setTheme] = useState(loadTheme);
  return (
    <div className={`theme-${theme.id} flex h-screen flex-col bg-white text-sm text-slate-900 select-none`}>
      <ThemeBanner key={theme.id} theme={theme} />
      <div role="tablist" aria-label="Công cụ" className="flex shrink-0 gap-1 border-b border-slate-300 bg-slate-200 px-2 pt-1.5">
        <button role="tab" aria-selected className="-mb-px flex items-center gap-1.5 whitespace-nowrap rounded-t-md border border-slate-300 border-b-white bg-white px-2.5 py-2 text-[13px] font-medium text-blue-700 xl:gap-2 xl:px-4 xl:text-sm">
          <FileText size={16} /> {TITLE}
        </button>
        <ThemePicker value={theme} onChange={(t) => { localStorage.setItem('theme', t.id); setTheme(t); }} />
      </div>
      <div role="tabpanel" aria-label={TITLE} className="min-h-0 flex-1"><DocumentTool /></div>
    </div>
  );
};

export default App;
