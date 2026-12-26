import React from 'react';
import { FieldId } from '../types';
import { FIELD_LABELS } from '../utils/templateFields';

const SHOWN: FieldId[] = ['symbol', 'date', 'docType', 'summary', 'authority', 'startPage', 'pageRange'];

export const DocumentFields: React.FC<{ rows: Record<FieldId, string>[] }> = ({ rows }) => (
  <div className="space-y-4 p-3">
    {rows.map((row, i) => (
      <table key={i} data-doc className="w-full table-fixed border-collapse border border-slate-400">
        <colgroup><col className="w-36" /><col /></colgroup>
        <thead>
          <tr className="bg-slate-200">
            <th className="border border-slate-400 px-3 py-2 text-left font-semibold tabular-nums">STT {row.stt.replace(/^'/, '')}</th>
            <th className="border border-slate-400 px-3 py-2 text-left font-semibold break-words">{row.docType || 'Văn bản'} {row.symbol}</th>
          </tr>
        </thead>
        <tbody>
          {SHOWN.map(id => (
            <tr key={id} className="align-top">
              <th scope="row" className="border border-slate-300 bg-slate-50 px-3 py-2 text-left font-normal text-slate-600">{FIELD_LABELS[id]}</th>
              <td data-field={id} className="border border-slate-300 px-3 py-2 break-words select-text">
                {row[id].replace(/^'/, '') || <span className="text-slate-400">Không có</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    ))}
  </div>
);
