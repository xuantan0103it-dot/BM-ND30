export interface ExtractedDocument {
  docType: string;
  symbol: string;
  date: string;
  summary: string;
  authority: string;
  startPage: string;
  pageRange?: string;
  index?: number;
  original?: string;
  sourceFileName?: string;
}

export interface ExcelExportConfig {
  fontName: string;
  fontSize: number;
  wrapText: boolean;
  allBorders: boolean;
}

export type FileStatus = 'pending' | 'processing' | 'done' | 'error';

export interface SourceFile {
  path: string;
  name: string;
  folder: string;
  url: string;
  size: number;
}

export interface QueueItem extends SourceFile {
  status: FileStatus;
  docs: ExtractedDocument[];
  error?: string;
  chunk?: { done: number; total: number };
}

export interface HistoryRun {
  id: string;
  timestamp: number;
  items: QueueItem[];
}

export type FieldId =
  | 'stt' | 'symbol' | 'date' | 'docType' | 'summary' | 'fullSummary'
  | 'authority' | 'startPage' | 'pageRange' | 'sourceFileName';

export interface TemplateSheet {
  name: string;
  headerRow: number;
  columns: { col: number; title: string }[];
  block: boolean; // mỗi file một khối tiêu đề riêng (mục lục văn bản của từng hồ sơ)
}

export interface TemplateInfo {
  path: string;
  name: string;
  sheets: TemplateSheet[];
}

export interface TemplateChoice {
  path: string;
  name: string;
  sheet: string;
  headerRow: number;
  mapping: Record<number, FieldId>;
  titles: { col: number; title: string }[];
  block: boolean;
}

export interface TemplateGroup {
  name: string;
  rows: Record<FieldId, string>[];
}
