'use client';

import { FORMAT_IDS, FORMATS } from '@/lib/convert/formats';
import { cn } from '@/lib/utils';

export function FormatMatrix() {
  return (
    <section className="rounded-lg border border-zinc-800 bg-[#101014]/80 p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-mono text-xs uppercase tracking-widest text-zinc-400">
            Conversion Matrix
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            8 类格式 · 56 条转换通路 · 双向互转
          </p>
        </div>
        <div className="flex items-center gap-4 font-mono text-[10px] text-zinc-500">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            可转换
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-700" />
            自身
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1">
          <thead>
            <tr>
              <th className="w-16" />
              {FORMAT_IDS.map((id) => (
                <th key={id} className="px-1 pb-2 text-center font-mono text-[10px] font-semibold tracking-wider text-zinc-500">
                  {FORMATS[id].badge}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FORMAT_IDS.map((from) => (
              <tr key={from}>
                <td className="pr-2 text-right font-mono text-[10px] font-semibold tracking-wider text-zinc-500">
                  {FORMATS[from].badge}
                </td>
                {FORMAT_IDS.map((to) => {
                  const self = from === to;
                  return (
                    <td key={to} className="text-center">
                      <div
                        title={self ? undefined : `${FORMATS[from].label} → ${FORMATS[to].label}`}
                        className={cn(
                          'mx-auto flex h-8 items-center justify-center rounded-md border text-[9px] transition-colors',
                          self
                            ? 'border-zinc-800/60 bg-zinc-900/40 text-zinc-700'
                            : 'border-zinc-800 bg-zinc-900/60 hover:border-amber-400/50 hover:bg-amber-400/10',
                        )}
                      >
                        {self ? (
                          <span className="h-1 w-1 rounded-full bg-zinc-700" />
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-400/80" />
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5 grid gap-2 border-t border-zinc-800/80 pt-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          'PDF ↔ Word：文字/表格重建，可编辑',
          'Word/Excel → PDF：LibreOffice 原生排版',
          'PDF → Excel：坐标识别页面表格',
          'Excel ↔ CSV / JSON：结构化数据互转',
        ].map((tip) => (
          <p key={tip} className="text-xs leading-relaxed text-zinc-500">
            <span className="mr-1.5 text-amber-400">▸</span>
            {tip}
          </p>
        ))}
      </div>
    </section>
  );
}
