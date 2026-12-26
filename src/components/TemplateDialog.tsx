import React, { useState } from 'react';
import { FieldId, TemplateChoice, TemplateInfo } from '../types';
import { FIELD_LABELS, guessMapping } from '../utils/templateFields';
import { Modal, plainButton, primaryButton } from './Modal';

interface Props {
  info: TemplateInfo;
  onClose: () => void;
  onChosen: (choice: TemplateChoice) => void;
}

export const TemplateDialog: React.FC<Props> = ({ info, onClose, onChosen }) => {
  const [index, setIndex] = useState(0);
  const [mapping, setMapping] = useState(() => guessMapping(info.sheets[0]));
  const sheet = info.sheets[index];
  const count = Object.keys(mapping).length;

  const changeSheet = (next: number) => {
    setIndex(next);
    setMapping(guessMapping(info.sheets[next]));
  };
  const changeColumn = (col: number, field: string) => {
    const next = { ...mapping };
    if (field) next[col] = field as FieldId;
    else delete next[col];
    setMapping(next);
  };

  return (
    <Modal title="File biên mục mẫu" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <p className="break-words font-medium">{info.name}</p>
        <div className="flex items-center gap-3">
          <label htmlFor="sheet" className="shrink-0">Ghi vào sheet</label>
          <select id="sheet" value={index} onChange={(e) => changeSheet(Number(e.target.value))} className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2">
            {info.sheets.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}
          </select>
        </div>
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-200 text-left text-slate-500">
              <th className="py-2 pr-3 font-medium">Cột trong mẫu (dòng {sheet.headerRow})</th>
              <th className="py-2 font-medium">Dữ liệu ghi vào</th>
            </tr>
          </thead>
          <tbody>
            {sheet.columns.map(c => (
              <tr key={c.col} className="border-b border-slate-100">
                <td className="py-1.5 pr-3">{c.title}</td>
                <td className="py-1.5">
                  <select aria-label={c.title} value={mapping[c.col] || ''} onChange={(e) => changeColumn(c.col, e.target.value)} className={`w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 ${mapping[c.col] ? '' : 'text-slate-400'}`}>
                    <option value="">Để trống</option>
                    {Object.entries(FIELD_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-slate-500">
          {sheet.block
            ? 'Mỗi file là một khối mục lục riêng, xếp nối tiếp trong cùng sheet; ô số hồ sơ lấy tên file.'
            : 'Mỗi văn bản là một dòng, nối tiếp dưới dữ liệu có sẵn.'}{' '}
          Kết quả của mọi file nằm chung trong một file mới cạnh file mẫu; file mẫu không bị sửa.
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className={plainButton}>Hủy</button>
          <button onClick={() => onChosen({ path: info.path, name: info.name, sheet: sheet.name, headerRow: sheet.headerRow, titles: sheet.columns, block: sheet.block, mapping })} disabled={count === 0} className={primaryButton}>
            Dùng mẫu này
          </button>
        </div>
      </div>
    </Modal>
  );
};
