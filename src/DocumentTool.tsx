import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, FileSpreadsheet, FileText, FolderOpen, History, Play, Plus, Settings, Square, Trash2, X } from 'lucide-react';
import { extractDataFromFiles } from './services/geminiService';
import { exportToExcel } from './utils/excelExport';
import { toFieldRows } from './utils/templateFields';
import { DocumentFields } from './components/DocumentFields';
import { FileList } from './components/FileList';
import { Modal, primaryButton } from './components/Modal';
import { SettingsDialog } from './components/SettingsDialog';
import { TemplateDialog } from './components/TemplateDialog';
import { ExcelExportConfig, HistoryRun, QueueItem, SourceFile, TemplateChoice, TemplateGroup, TemplateInfo } from './types';
import { celebrate } from './themes/fireworks';

const EXCEL_CONFIG: ExcelExportConfig = { fontName: 'Times New Roman', fontSize: 14, wrapText: true, allBorders: true };
const MIME: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', bmp: 'image/bmp', tiff: 'image/tiff',
};
const extensionOf = (name: string) => name.split('.').pop()!.toLowerCase();
const toolButton = 'inline-flex shrink-0 items-center gap-2 rounded-md px-3 py-2 hover:bg-slate-100 disabled:opacity-40';

type Notice = { text: string; kind: 'info' | 'error'; path?: string };


export const DocumentTool: React.FC = () => {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [settings, setSettings] = useState({ hasKey: false, model: '' });
  const [dialog, setDialog] = useState<'settings' | 'history' | null>(null);
  const [templateInfo, setTemplateInfo] = useState<TemplateInfo | null>(null);
  const [template, setTemplate] = useState<TemplateChoice | null>(null);
  const [history, setHistory] = useState<HistoryRun[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [widths, setWidths] = useState([22, 36]);
  const [dragging, setDragging] = useState(false);

  // Vòng lặp xử lý chạy lâu nên đọc trạng thái mới nhất qua ref thay vì giá trị lúc bấm nút.
  const itemsRef = useRef<QueueItem[]>([]);
  const templateRef = useRef<TemplateChoice | null>(null);
  const outputRef = useRef('');
  const stopRef = useRef(false);
  const runIdRef = useRef('');
  const historyRef = useRef<HistoryRun[]>([]);
  const columnsRef = useRef<HTMLDivElement>(null);

  const updateItems = (fn: (prev: QueueItem[]) => QueueItem[]) => {
    itemsRef.current = fn(itemsRef.current);
    setItems(itemsRef.current);
  };
  const patchItem = (path: string, patch: Partial<QueueItem>) =>
    updateItems(prev => prev.map(i => (i.path === path ? { ...i, ...patch } : i)));

  const showError = (err: any) => setNotice({ text: err?.message || String(err), kind: 'error' });

  const refreshSettings = async () => {
    const next = await window.desktop.getSettings();
    setSettings(next);
    return next;
  };

  useEffect(() => {
    refreshSettings().then(s => { if (!s.hasKey) setDialog('settings'); });
    window.desktop.loadHistory().then(runs => { historyRef.current = runs; setHistory(runs); }).catch(showError);
  }, []);

  const storeHistory = (runs: HistoryRun[]) => {
    historyRef.current = runs;
    setHistory(runs);
    window.desktop.saveHistory(runs).catch(() => setNotice({ text: 'Không lưu được lịch sử.', kind: 'error' }));
  };
  const saveRun = () => {
    if (!runIdRef.current) runIdRef.current = String(Date.now());
    const id = runIdRef.current;
    const saved = itemsRef.current.map(i => (i.status === 'processing' ? { ...i, status: 'pending' as const, chunk: undefined } : i));
    storeHistory([{ id, timestamp: Number(id), items: saved }, ...historyRef.current.filter(r => r.id !== id)]);
  };

  const addFiles = async (load: Promise<SourceFile[] | null>) => {
    try {
      const files = await load;
      if (!files) return;
      const known = new Set(itemsRef.current.map(i => i.path));
      const fresh = files.filter(f => !known.has(f.path));
      if (!fresh.length) {
        setNotice({ text: files.length ? 'Các file này đã có trong danh sách.' : 'Không tìm thấy file PDF hoặc hình ảnh nào.', kind: 'info' });
        return;
      }
      updateItems(prev => [...prev, ...fresh.map(f => ({ ...f, status: 'pending' as const, docs: [] }))]);
      setSelected(current => current ?? fresh[0].path);
      setNotice(null);
    } catch (err) {
      showError(err);
    }
  };

  const allDocs = () => itemsRef.current.flatMap(i => i.docs);

  const templateGroups = (): TemplateGroup[] => {
    if (!templateRef.current!.block) return [{ name: '', rows: toFieldRows(allDocs()) }];
    return itemsRef.current.filter(i => i.status === 'done')
      .map(i => ({ name: i.name.replace(/\.[^.]+$/, ''), rows: toFieldRows(i.docs) }));
  };

  const writeOutput = async () => {
    const result = await window.desktop.writeTemplate(templateRef.current!, templateGroups(), outputRef.current);
    if (result.filePath) outputRef.current = result.filePath;
    if (result.error) setNotice({ text: result.error, kind: 'error' });
    return result;
  };

  const start = async () => {
    if (!(await refreshSettings()).hasKey) { setDialog('settings'); return; }
    stopRef.current = false;
    setStopping(false);
    setRunning(true);
    setNotice(null);
    updateItems(prev => prev.map(i => (i.status === 'error' ? { ...i, status: 'pending', error: undefined } : i)));

    let fatal = '';
    while (!stopRef.current && !fatal) {
      const item = itemsRef.current.find(i => i.status === 'pending');
      if (!item) break;
      patchItem(item.path, { status: 'processing', chunk: undefined });
      try {
        const bytes = await window.desktop.readFile(item.path);
        const file = new File([bytes], item.name, { type: MIME[extensionOf(item.name)] });
        const onChunk = (done: number, total: number) => patchItem(item.path, { chunk: { done, total } });
        const docs = await extractDataFromFiles([file], undefined, onChunk);
        patchItem(item.path, { status: 'done', docs, chunk: undefined });
        saveRun();
        if (templateRef.current) await writeOutput();
      } catch (err: any) {
        const message = err?.message || 'Đã xảy ra lỗi trong quá trình xử lý.';
        patchItem(item.path, { status: 'error', error: message, chunk: undefined });
        if (err?.fatal) fatal ||= message;
      }
    }

    setRunning(false);
    setStopping(false);
    const failed = itemsRef.current.filter(i => i.status === 'error').length;
    if (!fatal && !failed && !stopRef.current) celebrate();
    if (fatal) setNotice({ text: `Đã dừng. ${fatal}`, kind: 'error' });
    else if (failed) setNotice({ text: `${failed} file bị lỗi. Bấm Bắt đầu để chạy lại các file đó.`, kind: 'error' });
    else if (!stopRef.current && outputRef.current) setNotice({ text: `Đã ghi kết quả vào ${outputRef.current}`, kind: 'info', path: outputRef.current });
    else if (!stopRef.current) setNotice({ text: 'Đã bóc tách xong tất cả các file.', kind: 'info' });
    else setNotice(null);
  };

  const exportExcel = async () => {
    try {
      const result = templateRef.current
        ? await writeOutput()
        : await exportToExcel(allDocs(), `ket_qua_${itemsRef.current.find(i => i.docs.length)!.name.split('.')[0]}`, EXCEL_CONFIG);
      if (result.error) setNotice({ text: result.error, kind: 'error' });
      else if (result.saved) setNotice({ text: `Đã lưu ${result.filePath}`, kind: 'info', path: result.filePath });
    } catch (err) {
      showError(err);
    }
  };

  const chooseTemplate = async () => {
    const result = await window.desktop.pickTemplate();
    if (result?.error) setNotice({ text: result.error, kind: 'error' });
    else if (result?.info) setTemplateInfo(result.info);
  };
  const applyTemplate = (choice: TemplateChoice | null) => {
    templateRef.current = choice;
    outputRef.current = '';
    setTemplate(choice);
    setTemplateInfo(null);
  };

  const replaceList = (next: QueueItem[], runId = '') => {
    updateItems(() => next);
    runIdRef.current = runId;
    outputRef.current = '';
    setSelected(next[0]?.path ?? null);
    setNotice(null);
  };

  const moveItem = (path: string, step: -1 | 1) => updateItems(prev => {
    const next = [...prev];
    const from = next.findIndex(i => i.path === path);
    const [moved] = next.splice(from, 1);
    next.splice(from + step, 0, moved);
    return next;
  });

  const removeItem = (path: string) => {
    updateItems(prev => prev.filter(i => i.path !== path));
    if (selected === path) setSelected(null);
  };

  const resize = (index: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    const handle = e.currentTarget;
    const total = columnsRef.current!.clientWidth;
    const startX = e.clientX;
    const before = widths;
    handle.setPointerCapture(e.pointerId);
    setDragging(true);
    handle.onpointermove = (move) => {
      const next = [...before];
      next[index] = before[index] + ((move.clientX - startX) / total) * 100;
      if (next[0] >= 14 && next[1] >= 18 && next[0] + next[1] <= 82) setWidths(next);
    };
    handle.onpointerup = handle.onpointercancel = () => {
      handle.onpointermove = null;
      setDragging(false);
    };
  };

  // STT khớp với file Excel: mẫu dạng khối đánh số riêng từng file, còn lại tính trên toàn bộ danh sách.
  const rowsByFile = useMemo(() => {
    if (template?.block) return new Map(items.map(i => [i.path, toFieldRows(i.docs)]));
    const rows = toFieldRows(items.flatMap(i => i.docs));
    const map = new Map<string, typeof rows>();
    let at = 0;
    for (const i of items) { map.set(i.path, rows.slice(at, at + i.docs.length)); at += i.docs.length; }
    return map;
  }, [items, template]);


  const current = items.find(i => i.path === selected);
  const currentRows = (current && rowsByFile.get(current.path)) || [];
  const finished = items.filter(i => i.status === 'done' || i.status === 'error').length;
  const docCount = items.reduce((n, i) => n + i.docs.length, 0);
  const waiting = items.some(i => i.status === 'pending' || i.status === 'error');

  const copyRows = async () => {
    const text = currentRows.map(r => [r.stt, r.symbol, r.date, r.fullSummary, r.authority, r.pageRange].join('\t')).join('\n');
    await navigator.clipboard.writeText(text);
    setNotice({ text: `Đã sao chép ${currentRows.length} dòng.`, kind: 'info' });
  };

  const heading = 'flex h-11 shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-3 font-semibold';
  const empty = 'flex flex-1 items-center justify-center p-8 text-center text-slate-500';
  const splitter = 'w-1.5 shrink-0 cursor-col-resize bg-slate-200 hover:bg-blue-400';

  return (
    <div
      className="flex h-full flex-col"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); addFiles(window.desktop.describeDropped(Array.from(e.dataTransfer.files))); }}
    >
      <header className="flex shrink-0 items-center gap-1 border-b border-slate-300 px-3 py-2">
        <button onClick={() => addFiles(window.desktop.pickFolder())} className={toolButton}><FolderOpen size={18} /> Chọn thư mục</button>
        <button onClick={chooseTemplate} disabled={running} title={template?.path} className={toolButton + ' min-w-0 shrink'}>
          <FileSpreadsheet size={18} className="shrink-0" />
          <span className="truncate">{template ? `Mẫu: ${template.name} / ${template.sheet}` : 'Chọn file biên mục mẫu'}</span>
        </button>
        {template && !running && (
          <button onClick={() => applyTemplate(null)} aria-label="Bỏ file mẫu" title="Bỏ file mẫu" className="rounded p-1 hover:bg-slate-100"><X size={16} /></button>
        )}
        <button onClick={() => setDialog('settings')} disabled={running} className={toolButton}>
          <Settings size={18} /> Cấu hình
          <span className="text-slate-500">{!settings.hasKey ? 'Chưa có khóa API' : settings.model || 'Model tự động'}</span>
        </button>
        <button onClick={() => setDialog('history')} disabled={running} className={toolButton}><History size={18} /> Lịch sử</button>
        <div className="flex-1" />
        <button onClick={exportExcel} disabled={docCount === 0} className={toolButton}><FileSpreadsheet size={18} className="text-emerald-700" /> Xuất Excel</button>
        {running ? (
          <button onClick={() => { stopRef.current = true; setStopping(true); }} disabled={stopping} className={toolButton + ' border border-slate-300'}>
            <Square size={16} /> {stopping ? 'Đang dừng sau file này' : 'Dừng'}
          </button>
        ) : (
          <button onClick={start} disabled={!waiting} className={primaryButton + ' shrink-0'}><Play size={16} /> Bắt đầu</button>
        )}
      </header>

      {notice && (
        <div role="status" className={`flex shrink-0 items-center gap-3 px-4 py-2 ${notice.kind === 'error' ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-900'}`}>
          <span className="min-w-0 flex-1 break-words select-text">{notice.text}</span>
          {notice.path && <button onClick={() => window.desktop.showInFolder(notice.path!)} className="shrink-0 font-medium underline">Mở thư mục</button>}
          <button onClick={() => setNotice(null)} aria-label="Đóng thông báo"><X size={16} /></button>
        </div>
      )}

      <main ref={columnsRef} className="flex min-h-0 flex-1">
        <section aria-label="Danh sách file" style={{ width: `${widths[0]}%` }} className="flex min-w-0 shrink-0 flex-col">
          <div className={heading}>
            <span className="truncate">File xử lý</span>
            <span className="flex shrink-0">
              <button onClick={() => addFiles(window.desktop.pickFiles())} title="Thêm file" aria-label="Thêm file" className="rounded p-1.5 hover:bg-slate-100"><Plus size={16} /></button>
              <button onClick={() => replaceList([])} disabled={running || !items.length} title="Xóa danh sách" aria-label="Xóa danh sách" className="rounded p-1.5 hover:bg-slate-100 disabled:opacity-40"><Trash2 size={16} /></button>
            </span>
          </div>
          {items.length > 0 && (
            <div className="shrink-0 border-b border-slate-200 px-3 py-2">
              <div className="mb-1.5 flex justify-between text-xs text-slate-600 tabular-nums">
                <span>{finished}/{items.length} file</span><span>{docCount} văn bản</span>
              </div>
              <div role="progressbar" aria-label="Tiến độ" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={finished} className="h-1.5 overflow-hidden rounded bg-slate-200">
                <div className="h-full bg-blue-600 transition-[width]" style={{ width: `${(finished / items.length) * 100}%` }} />
              </div>
            </div>
          )}
          {items.length ? (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <FileList items={items.map(i => ({ ...i, result: `${i.docs.length} văn bản` }))} selected={selected} onSelect={setSelected} onMove={moveItem} onRemove={removeItem} />
            </div>
          ) : (
            <div className={empty}>Chọn thư mục trên thanh công cụ, hoặc kéo thả file PDF và hình ảnh vào đây.</div>
          )}
        </section>
        <div onPointerDown={resize(0)} className={splitter} />

        <section aria-label="Nội dung bóc tách" style={{ width: `${widths[1]}%` }} className="flex min-w-0 shrink-0 flex-col">
          <div className={heading}>
            <span className="truncate">Nội dung bóc tách{currentRows.length > 0 && ` (${currentRows.length} văn bản)`}</span>
            {currentRows.length > 0 && (
              <button onClick={copyRows} className="inline-flex shrink-0 items-center gap-1.5 rounded px-2 py-1 font-normal hover:bg-slate-100"><Copy size={15} /> Sao chép</button>
            )}
          </div>
          {currentRows.length > 0 ? (
            <div key={selected} className="min-h-0 flex-1 overflow-y-auto"><DocumentFields rows={currentRows} /></div>
          ) : (
            <div className={empty}>
              {!current ? 'Bấm vào một file ở cột bên trái để xem.'
                : current.status === 'processing' ? 'Đang bóc tách file này.'
                : current.status === 'error' ? current.error
                : current.status === 'done' ? 'Không tìm thấy văn bản nào trong file này.'
                : 'File này chưa được xử lý. Bấm Bắt đầu để bóc tách.'}
            </div>
          )}
        </section>
        <div onPointerDown={resize(1)} className={splitter} />

        <section aria-label="Xem trang" className="flex min-w-0 flex-1 flex-col">
          <div className={heading}><span className="flex min-w-0 items-center gap-2"><FileText size={16} className="shrink-0" /><span className="truncate">{current?.name || 'Trang tài liệu'}</span></span></div>
          {!current ? <div className={empty}>Trang tài liệu hiện ở đây.</div>
            : extensionOf(current.name) === 'pdf' ? (
              <iframe key={current.url} title={current.name} src={`${current.url}#navpanes=0&view=FitH`} className={`min-h-0 w-full flex-1 ${dragging ? 'pointer-events-none' : ''}`} />
            ) : extensionOf(current.name) === 'tiff' ? <div className={empty}>Không xem trước được ảnh TIFF, nhưng vẫn bóc tách được.</div>
            : <div className="min-h-0 flex-1 overflow-auto bg-slate-100 p-3"><img src={current.url} alt={current.name} className="mx-auto max-w-full" /></div>}
        </section>
      </main>

      {dialog === 'settings' && (
        <SettingsDialog
          {...settings}
          onClose={() => { setDialog(null); refreshSettings(); }}
          onSaved={() => { setDialog(null); refreshSettings(); }}
        />
      )}
      {templateInfo && <TemplateDialog info={templateInfo} onClose={() => setTemplateInfo(null)} onChosen={applyTemplate} />}
      {dialog === 'history' && (
        <Modal title="Lịch sử" onClose={() => setDialog(null)}>
          {history.length === 0 ? <p className="text-slate-500">Chưa có lần bóc tách nào.</p> : (
            <ul className="divide-y divide-slate-200">
              {history.map(run => (
                <li key={run.id} className="flex items-center">
                  <button onClick={() => { replaceList(run.items, run.id); setDialog(null); }} className="min-w-0 flex-1 px-2 py-2.5 text-left hover:bg-slate-50">
                    <span className="block truncate font-medium">{run.items[0]?.folder}</span>
                    <span className="text-slate-500">
                      {new Date(run.timestamp).toLocaleString('vi-VN')}, xong {run.items.filter(i => i.status === 'done').length}/{run.items.length} file
                    </span>
                  </button>
                  <button onClick={() => storeHistory(history.filter(r => r.id !== run.id))} aria-label="Xóa khỏi lịch sử" className="rounded p-2 text-slate-500 hover:bg-slate-100"><Trash2 size={16} /></button>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </div>
  );
};
