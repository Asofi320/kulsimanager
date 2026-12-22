import React, { useState } from 'react';
import { RotateCcw, Settings2 } from 'lucide-react';
import type { ShortcodeConfig, ShortcodeKey } from '../types';
import { DEFAULT_SHORTCODES } from '../utils/defaults';

interface ShortcodeBarProps {
  shortcodes: ShortcodeConfig[];
  onInsert: (token: string) => void;
  onUpdateToken: (key: ShortcodeKey, token: string) => void;
  onResetTokens: () => void;
}

export const ShortcodeBar: React.FC<ShortcodeBarProps> = ({
  shortcodes,
  onInsert,
  onUpdateToken,
  onResetTokens,
}) => {
  const [customizeOpen, setCustomizeOpen] = useState(false);

  return (
    <section className="bg-[#111827] border border-[#1e293b] rounded-xl p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="font-semibold text-slate-200">Shortcodes</span>
          <span aria-hidden="true">·</span>
          <span>Click to insert at cursor position</span>
        </div>

        <button
          type="button"
          onClick={() => setCustomizeOpen((prev) => !prev)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
            customizeOpen
              ? 'bg-[#2563eb]/15 border-[#3b82f6] text-blue-300'
              : 'bg-[#0e1526] border-[#1e293b] text-slate-300 hover:border-[#2d3d56] hover:text-white'
          }`}
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>Customize Syntax</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {shortcodes.map((sc) => (
          <button
            key={sc.key}
            type="button"
            onClick={() => onInsert(sc.token)}
            title={`${sc.description} — inserts ${sc.token}`}
            className="px-2.5 py-1.5 rounded-lg bg-[#162138] hover:bg-[#1f3154] active:bg-[#2563eb] border border-[#24344f] hover:border-[#3b82f6] text-xs font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <span>{sc.label}</span>
            <span className="font-mono text-[10px] text-blue-300/90 hidden sm:inline">{sc.token}</span>
          </button>
        ))}
      </div>

      {customizeOpen && (
        <div className="mt-3 pt-3 border-t border-[#1e293b]">
          <div className="flex items-center justify-between mb-2.5">
            <p className="text-xs text-slate-400">
              Edit shortcode tokens below. Changes automatically apply during preview and link replacement.
            </p>
            <button
              type="button"
              onClick={onResetTokens}
              className="flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-300 hover:text-white hover:bg-[#1e293b] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset defaults</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5">
            {shortcodes.map((sc) => {
              const fallback = DEFAULT_SHORTCODES.find((d) => d.key === sc.key)?.token ?? sc.token;
              return (
                <label key={sc.key} className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-slate-400 truncate">{sc.label}</span>
                  <input
                    type="text"
                    value={sc.token}
                    placeholder={fallback}
                    onChange={(e) => onUpdateToken(sc.key, e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none font-mono text-xs text-slate-100"
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
