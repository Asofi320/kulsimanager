import React, { useMemo } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ListPlus,
  Shuffle,
  Trash2,
} from 'lucide-react';
import type { AnchorPlacementMode, BulkLinkSettings, RelOption, TargetBehavior } from '../types';
import { buildBulkTargetEntries } from '../utils/shortcodes';

interface BulkUrlsPanelProps {
  value: BulkLinkSettings;
  onChange: (next: BulkLinkSettings) => void;
  open: boolean;
  onToggleOpen: () => void;
  onImportToProfiles: () => void;
  onShufflePlacement: () => void;
  onClear: () => void;
}

export const BulkUrlsPanel: React.FC<BulkUrlsPanelProps> = ({
  value,
  onChange,
  open,
  onToggleOpen,
  onImportToProfiles,
  onShufflePlacement,
  onClear,
}) => {
  const batch = useMemo(
    () => buildBulkTargetEntries(value, value.batchIndex),
    [value]
  );

  const patch = (partial: Partial<BulkLinkSettings>) => {
    onChange({ ...value, ...partial });
  };

  return (
    <section className="bg-[#111827] border border-[#1e293b] rounded-xl overflow-hidden">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[#131c2e]">
        <button
          type="button"
          onClick={onToggleOpen}
          className="flex items-center gap-2 text-left min-w-0"
        >
          <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
            Bulk URLs &amp; Bulk Keywords
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-xs text-slate-400 tabular-nums truncate">
            {batch.totalUrls > 0
              ? `${batch.totalUrls} URL${batch.totalUrls === 1 ? '' : 's'}, ${batch.totalKeywords} keyword${batch.totalKeywords === 1 ? '' : 's'} · Showing ${batch.entries.length} per article`
              : 'Paste one URL and keyword per line to show one or more URLs per article'}
          </span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {batch.totalUrls > 0 && (
            <div className="flex items-center gap-1 bg-[#0b1120] border border-[#1e293b] rounded-md p-0.5">
              <button
                type="button"
                disabled={batch.totalBatches <= 1}
                onClick={() =>
                  patch({
                    batchIndex:
                      (batch.currentBatch - 1 + batch.totalBatches) % batch.totalBatches,
                  })
                }
                title="Previous article URL batch"
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1e293b] disabled:opacity-30 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 text-[11px] font-medium text-blue-300 tabular-nums whitespace-nowrap">
                Article {batch.currentBatch + 1}/{batch.totalBatches}
              </span>
              <button
                type="button"
                disabled={batch.totalBatches <= 1}
                onClick={() =>
                  patch({
                    batchIndex: (batch.currentBatch + 1) % batch.totalBatches,
                  })
                }
                title="Next article URL batch"
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1e293b] disabled:opacity-30 transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleOpen}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-xs text-slate-300 hover:text-white hover:bg-[#1e293b] transition-colors whitespace-nowrap shrink-0"
          >
            <span>{open ? 'Hide' : 'Open'}</span>
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Compact active URLs & keywords bar shown even in Hide mode */}
      {!open && batch.entries.length > 0 && (
        <div className="px-3.5 py-2 bg-[#0e1526] border-t border-[#1e293b] text-[11px] text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-blue-300 whitespace-nowrap shrink-0">
            Active in Preview (Article {batch.currentBatch + 1}/{batch.totalBatches}):
          </span>
          {batch.entries.map((e) => (
            <span key={e.id} className="inline-flex items-center gap-1 min-w-0 max-w-full">
              <span className="font-medium text-slate-100 truncate">{e.primaryAnchor}</span>
              <span className="text-slate-500">→</span>
              <span className="font-mono text-blue-300/90 truncate">{e.url}</span>
            </span>
          ))}
        </div>
      )}

      {open && (
        <div className="p-3.5 border-t border-[#1e293b] space-y-3">
          {/* Two side-by-side bulk textareas */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">Bulk URLs</span>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {batch.totalUrls} valid
                  {batch.invalidLines.length > 0 && (
                    <span className="text-amber-400 ml-1.5">
                      · {batch.invalidLines.length} skipped
                    </span>
                  )}
                </span>
              </div>
              <textarea
                rows={5}
                value={value.bulkUrlsText}
                onChange={(e) => patch({ bulkUrlsText: e.target.value, batchIndex: 0 })}
                placeholder={`https://example.com/page-1\nhttps://example.com/page-2\nhttps://example.com/page-3`}
                className="w-full px-3 py-2 rounded-lg bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none font-mono text-xs text-slate-100 placeholder:text-slate-500 resize-y leading-relaxed"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">Bulk Keywords</span>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {batch.totalKeywords} keyword{batch.totalKeywords === 1 ? '' : 's'} (one per line or comma-separated)
                </span>
              </div>
              <textarea
                rows={5}
                value={value.bulkKeywordsText}
                onChange={(e) => patch({ bulkKeywordsText: e.target.value })}
                placeholder={`technical SEO services\ncontent audit checklist\nenterprise link building`}
                className="w-full px-3 py-2 rounded-lg bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100 placeholder:text-slate-500 resize-y leading-relaxed"
              />
            </label>
          </div>

          {/* Bulk controls row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1e293b]">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <span className="whitespace-nowrap">URLs per article:</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={value.urlsPerArticle}
                  onChange={(e) =>
                    patch({
                      urlsPerArticle: Math.min(Math.max(Number(e.target.value) || 1, 1), 20),
                      batchIndex: 0,
                    })
                  }
                  className="w-16 px-2 py-1.5 rounded-md bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100 tabular-nums"
                />
              </label>

              <label className="flex items-center gap-1.5 text-xs text-slate-300">
                <span>Rel:</span>
                <select
                  value={value.rel}
                  onChange={(e) => patch({ rel: e.target.value as RelOption })}
                  className="px-2 py-1.5 rounded-md bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                >
                  <option value="dofollow">Dofollow</option>
                  <option value="nofollow">Nofollow</option>
                  <option value="sponsored">Sponsored</option>
                  <option value="ugc">UGC</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-xs text-slate-300">
                <span>Target:</span>
                <select
                  value={value.target}
                  onChange={(e) => patch({ target: e.target.value as TargetBehavior })}
                  className="px-2 py-1.5 rounded-md bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                >
                  <option value="_blank">New Tab</option>
                  <option value="_self">Same Tab</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-xs text-slate-300">
                <span>Placement:</span>
                <select
                  value={value.placementMode ?? 'random'}
                  onChange={(e) => patch({ placementMode: e.target.value as AnchorPlacementMode })}
                  className="px-2 py-1.5 rounded-md bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                >
                  <option value="random">Random in article</option>
                  <option value="bottom">End of article</option>
                </select>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300 select-none">
                <input
                  type="checkbox"
                  checked={value.autoAppendIfMissing}
                  onChange={(e) => patch({ autoAppendIfMissing: e.target.checked })}
                  className="accent-[#2563eb]"
                />
                <span>Auto-place URLs in preview</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={batch.totalUrls === 0}
                onClick={onShufflePlacement}
                title="Randomize anchor positions inside the article preview"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] disabled:opacity-40 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Shuffle Placement</span>
              </button>

              <button
                type="button"
                disabled={batch.totalUrls === 0}
                onClick={onImportToProfiles}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] disabled:opacity-40 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <ListPlus className="w-3.5 h-3.5" />
                <span>Add to Target Profiles</span>
              </button>

              <button
                type="button"
                disabled={!value.bulkUrlsText && !value.bulkKeywordsText}
                onClick={onClear}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#162138] hover:bg-red-950/50 border border-[#2d3d56] hover:border-red-700/60 disabled:opacity-40 text-xs font-medium text-slate-300 hover:text-red-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          {/* Active preview assignment summary */}
          {batch.entries.length > 0 && (
            <div className="px-3 py-2 rounded-lg bg-[#0e1526] border border-[#1e293b] text-[11px] text-slate-300">
              <span className="font-semibold text-blue-300">
                Active in Preview (Article {batch.currentBatch + 1}/{batch.totalBatches}):
              </span>{' '}
              {batch.entries.map((e, i) => (
                <span key={e.id}>
                  {i > 0 && <span className="text-slate-600 mx-1.5">·</span>}
                  <span className="text-slate-100">{e.primaryAnchor}</span>{' '}
                  <span className="font-mono text-slate-400">({e.url})</span>
                </span>
              ))}
            </div>
          )}

          {batch.invalidLines.length > 0 && (
            <p className="text-[11px] text-amber-400">
              Skipped invalid URL line(s):{' '}
              <span className="font-mono">{batch.invalidLines.slice(0, 3).join(', ')}</span>
              {batch.invalidLines.length > 3 ? ` (+${batch.invalidLines.length - 3} more)` : ''}
            </p>
          )}
        </div>
      )}
    </section>
  );
};
