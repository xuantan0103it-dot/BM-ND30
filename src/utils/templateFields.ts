import type { ExtractedDocument, FieldId, TemplateSheet } from '../types';
import { formatDisplayDate, formatDisplayPageRange } from '../services/geminiService';
import { calculateSttList } from './excelExport';

export const FIELD_LABELS: Record<FieldId, string> = {
  stt: 'STT',
  symbol: 'Số ký hiệu',
  date: 'Ngày tháng',
  docType: 'Loại văn bản',
  summary: 'Trích yếu nội dung',
  fullSummary: 'Loại văn bản + Trích yếu',
  authority: 'Cơ quan ban hành',
  startPage: 'Trang bắt đầu',
  pageRange: 'Số trang',
  sourceFileName: 'Tên file',
};

const normalize = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Cột không chắc chắn (Số lưu trữ, Số hồ sơ, Số tờ, THBQ...) để trống cho người dùng tự chọn.
export const guessMapping = (sheet: TemplateSheet): Record<number, FieldId> => {
  const titles = sheet.columns.map(c => ({ col: c.col, text: normalize(c.title) }));
  const isType = (t: string) => /\b(ten loai|loai van ban|the loai|loai vb)\b/.test(t);
  const isSummary = (t: string) => /trich yeu|noi dung/.test(t);
  const hasTypeColumn = titles.some(t => isType(t.text) && !isSummary(t.text));
  const mapping: Record<number, FieldId> = {};
  for (const { col, text } of titles) {
    let field: FieldId | undefined;
    if (/^(stt|so tt|so thu tu)\b/.test(text)) field = 'stt';
    else if (isSummary(text)) field = hasTypeColumn ? 'summary' : 'fullSummary';
    else if (isType(text)) field = 'docType';
    else if (/ky hieu|^so van ban$|^so vb$/.test(text)) field = 'symbol';
    else if (/\bngay\b/.test(text)) field = 'date';
    else if (/co quan|tac gia|noi ban hanh/.test(text)) field = 'authority';
    else if (/so trang|trang so|to so|^trang$/.test(text)) field = 'pageRange';
    else if (/ten (file|tep)/.test(text)) field = 'sourceFileName';
    if (field && !Object.values(mapping).includes(field)) mapping[col] = field;
  }
  return mapping;
};

export const toFieldRows = (docs: ExtractedDocument[]): Record<FieldId, string>[] => {
  const stt = calculateSttList(docs);
  return docs.map((d, i) => ({
    stt: stt[i],
    symbol: d.symbol || '',
    date: formatDisplayDate(d.date),
    docType: d.docType || '',
    summary: d.summary || '',
    fullSummary: `${d.docType || ''} ${d.summary || ''}`.trim(),
    authority: d.authority || '',
    startPage: d.startPage || '',
    pageRange: formatDisplayPageRange(d.pageRange, d.startPage),
    sourceFileName: d.sourceFileName || '',
  }));
};
