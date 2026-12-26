import ExcelJS from 'exceljs';
import fs from 'node:fs';
import path from 'node:path';
import type { FieldId, TemplateChoice, TemplateGroup, TemplateInfo } from '../src/types';

const YELLOW = 'FFFFFF00';
// Cột trích yếu: Justify, Center, Wrap text.
const SUMMARY_ALIGNMENT: Partial<ExcelJS.Alignment> = { horizontal: 'justify', vertical: 'middle', wrapText: true };

const cellText = (cell: ExcelJS.Cell) => (cell.isMerged && cell.master !== cell ? '' : cell.text.trim());
const rowHasText = (ws: ExcelJS.Worksheet, r: number) => {
  let found = false;
  ws.getRow(r).eachCell((cell) => { if (cellText(cell)) found = true; });
  return found;
};

const open = async (file: string) => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(fs.readFileSync(file) as any);
  return workbook;
};

// Mẫu dạng khối: phía trên dòng tiêu đề có ô chứa số hồ sơ (ô mà công thức "Hồ sơ số" trỏ tới, hoặc ô nền vàng).
const findNameCell = (ws: ExcelJS.Worksheet, headerRow: number): { row: number; col: number } | undefined => {
  let yellow: { row: number; col: number } | undefined;
  for (let r = headerRow - 1; r >= Math.max(1, headerRow - 3); r--) {
    let linked: { row: number; col: number } | undefined;
    ws.getRow(r).eachCell({ includeEmpty: true }, (cell, col) => {
      const ref = cell.formula?.match(/&\s*\$?([A-Z]{1,3})\$?(\d+)\s*$/);
      if (ref && !linked) {
        const target = ws.getCell(ref[1] + ref[2]);
        linked = { row: Number(target.row), col: Number(target.col) };
      }
      const fill = cell.fill as ExcelJS.FillPattern | undefined;
      if (!yellow && fill?.fgColor?.argb === YELLOW) yellow = { row: r, col };
    });
    if (linked && linked.row < headerRow) return linked;
  }
  return yellow;
};

export async function describeTemplate(file: string): Promise<TemplateInfo> {
  const workbook = await open(file);
  const sheets = workbook.worksheets.map((ws) => {
    // Dòng tiêu đề là dòng nhiều ô chữ nhất trong 15 dòng đầu; nếu bằng nhau thì lấy dòng trên cùng.
    let headerRow = 1;
    let best = 0;
    for (let r = 1; r <= Math.min(15, ws.rowCount); r++) {
      let filled = 0;
      ws.getRow(r).eachCell((cell) => { if (cellText(cell)) filled++; });
      if (filled > best) { best = filled; headerRow = r; }
    }
    const columns: { col: number; title: string }[] = [];
    ws.getRow(headerRow).eachCell((cell, col) => {
      if (cellText(cell)) columns.push({ col, title: cellText(cell) });
    });
    return { name: ws.name, headerRow, columns, block: findNameCell(ws, headerRow) !== undefined };
  }).filter((s) => s.columns.length > 0);
  if (!sheets.length) throw new Error('File mẫu không có dòng tiêu đề nào.');
  return { path: file, name: path.basename(file), sheets };
}

const writeRow = (row: ExcelJS.Row, styles: Partial<ExcelJS.Style>[], mapping: Record<number, FieldId>, data?: Record<FieldId, string>) => {
  styles.forEach((style, i) => {
    const field = mapping[i + 1];
    const cell = row.getCell(i + 1);
    cell.style = structuredClone(style);
    if (field === 'summary' || field === 'fullSummary') cell.alignment = { ...SUMMARY_ALIGNMENT };
    // Ô đã là kiểu chữ nên không cần dấu nháy đơn đứng đầu như ở bảng xuất mặc định.
    if (field && data) cell.value = data[field].replace(/^'+/, '') || null;
  });
  // Không đặt chiều cao: Excel tự giãn dòng theo độ dài trích yếu.
  (row as any).height = undefined;
};

const stylesOf = (ws: ExcelJS.Worksheet, r: number, width: number) =>
  Array.from({ length: width }, (_, i) => structuredClone(ws.getRow(r).getCell(i + 1).style));

// Mỗi file một khối: dòng cách, tiêu đề, "Hồ sơ số", dòng tên cột, rồi các văn bản. Khối sau nằm ngay dưới khối trước.
const fillBlocks = (ws: ExcelJS.Worksheet, template: TemplateChoice, groups: TemplateGroup[], nameCell: { row: number; col: number }) => {
  const { headerRow, mapping } = template;
  const width = Math.max(ws.columnCount, nameCell.col);
  let top = headerRow;
  while (top > 1 && rowHasText(ws, top - 1)) top--;
  const spacer = top > 1 ? top - 1 : top;

  const merges = ((ws.model as any).merges as string[]).map((range) => {
    const [a, b] = range.split(':').map((address) => ws.getCell(address));
    return { range, top: Number(a.row), left: Number(a.col), bottom: Number(b.row), right: Number(b.col) };
  });
  const prototype = Array.from({ length: headerRow - spacer + 1 }, (_, i) => {
    const row = ws.getRow(spacer + i);
    return {
      height: row.height,
      styles: stylesOf(ws, spacer + i, width),
      values: Array.from({ length: width }, (_, c) => {
        const cell = row.getCell(c + 1);
        return cell.isMerged && cell.master !== cell ? null : structuredClone(cell.value);
      }),
    };
  });
  const dataStyles = stylesOf(ws, headerRow + 1, width);

  // Khối đã có dữ liệu trong mẫu được giữ lại; khối trống và phần kẻ sẵn phía dưới được thay bằng khối mới.
  const titles = template.titles;
  const isHeader = (r: number) => titles.every((t) => cellText(ws.getRow(r).getCell(t.col)) === t.title);
  const headers: number[] = [];
  for (let r = headerRow; r <= ws.rowCount; r++) if (isHeader(r)) headers.push(r);
  let lastUsed = 0;
  headers.forEach((h, i) => {
    const end = i + 1 < headers.length ? headers[i + 1] - (headerRow - top) - 1 : ws.rowCount;
    for (let r = h + 1; r <= end; r++) if (rowHasText(ws, r)) lastUsed = r;
  });
  let at = lastUsed ? lastUsed + 1 : spacer;

  merges.filter((m) => m.bottom >= at).forEach((m) => ws.unMergeCells(m.range));
  (ws as any)._rows.length = at - 1;

  const blockMerges = merges.filter((m) => m.top >= spacer && m.bottom <= headerRow);
  for (const group of groups) {
    const shift = at - spacer;
    prototype.forEach((proto, i) => {
      const row = ws.getRow(at + i);
      proto.styles.forEach((style, c) => {
        const cell = row.getCell(c + 1);
        cell.style = structuredClone(style);
        const value = proto.values[c] as any;
        if (value?.formula) {
          const formula = value.formula.replace(/(\$?[A-Z]{1,3})(\d+)\b/g, (_: string, col: string, r: string) => col + (Number(r) + shift));
          const prefix = value.formula.match(/^"([^"]*)"\s*&/);
          cell.value = { formula, ...(prefix ? { result: prefix[1] + group.name } : {}) } as ExcelJS.CellFormulaValue;
        } else if (value !== null) {
          cell.value = structuredClone(value);
        }
      });
      if (proto.height) row.height = proto.height;
    });
    ws.getRow(nameCell.row + shift).getCell(nameCell.col).value = group.name;
    blockMerges.forEach((m) => ws.mergeCellsWithoutStyle(m.top + shift, m.left, m.bottom + shift, m.right));
    at += prototype.length;
    const rows = group.rows.length ? group.rows : [undefined];
    for (const data of rows) writeRow(ws.getRow(at++), dataStyles, mapping, data);
  }
};

const fillTable = (ws: ExcelJS.Worksheet, template: TemplateChoice, groups: TemplateGroup[]) => {
  const { headerRow, mapping } = template;
  let last = headerRow;
  for (let r = headerRow + 1; r <= ws.rowCount; r++) if (rowHasText(ws, r)) last = r;
  // Lấy định dạng của dòng dữ liệu cuối; mẫu chỉ có tiêu đề thì lấy dòng trống ngay dưới tiêu đề.
  const width = Math.max(ws.columnCount, ...Object.keys(mapping).map(Number));
  const styles = stylesOf(ws, last > headerRow ? last : headerRow + 1, width);
  if (last === headerRow && styles.every((s) => !s.border && !s.font)) {
    // Mẫu chưa định dạng dòng dữ liệu: mượn khung và phông chữ của tiêu đề.
    styles.forEach((style, i) => {
      const head = ws.getRow(headerRow).getCell(i + 1).style;
      style.border = structuredClone(head.border ?? {});
      style.font = { ...structuredClone(head.font ?? {}), bold: false };
      style.alignment = { vertical: 'middle', wrapText: true };
    });
  }
  const rows = groups.flatMap((g) => g.rows);
  rows.forEach((data, i) => writeRow(ws.getRow(last + 1 + i), styles, mapping, data));
  const filter = ws.autoFilter as any;
  if (typeof filter === 'string') ws.autoFilter = filter.replace(/\d+$/, String(last + rows.length));
};

// Luôn dựng lại từ file mẫu gốc rồi ghi toàn bộ kết quả, nên file mẫu không bao giờ bị sửa.
export async function fillTemplate(template: TemplateChoice, groups: TemplateGroup[]): Promise<Buffer> {
  const workbook = await open(template.path);
  const ws = workbook.getWorksheet(template.sheet);
  if (!ws) throw new Error(`Không tìm thấy sheet "${template.sheet}" trong file mẫu.`);
  const nameCell = template.block ? findNameCell(ws, template.headerRow) : undefined;
  if (nameCell) fillBlocks(ws, template, groups, nameCell);
  else fillTable(ws, template, groups);
  workbook.calcProperties = { ...workbook.calcProperties, fullCalcOnLoad: true };
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
