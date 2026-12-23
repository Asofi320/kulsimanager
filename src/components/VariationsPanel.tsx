import React, { useState } from 'react';
import { Archive, Check, Copy, Download, Shuffle } from 'lucide-react';
import type { SpinVariation, SpintaxOrder } from '../types';
import { analyzeSpintax } from '../utils/spintax';

interface VariationsPanelProps {
  originalTitle: string;
  originalHtml: string;
  variations: SpinVariation[];
  variationCount: number;
  spintaxOrder: SpintaxOrder;
  onSpintaxOrderChange: (order: SpintaxOrder) => void;
  onVariationCountChange: (count: number) => void;
  onGenerateSpintaxVariations: () => void;
  onGenerateAiVariations: () => void;
  onDownloadAllZip: () => void;
  onApplyVariation: (variation: SpinVariation) => void;
  onCopyText: (text: string, label: string) => void;
  onDownloadHtml: (filename: string, title: string, html: string) => void;
  isBusy: boolean;
  aiConfigured: boolean;
}

export const VariationsPanel: React.FC<VariationsPanelProps> = ({
  originalTitle,
  originalHtml,
  variations,
  variationCount,
  spintaxOrder,
  onSpintaxOrderChange,
  onVariationCountChange,
  onGenerateSpintaxVariations,
  onGenerateAiVariations,
  onDownloadAllZip,
  onApplyVariation,
  onCopyText,
  onDownloadHtml,
  isBusy,
  aiConfigured,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(variations[0]?.id ?? null);
  const titleAnalysis = analyzeSpintax(originalTitle);
  const bodyAnalysis = analyzeSpintax(originalHtml);
  const totalGroups = titleAnalysis.groupCount + bodyAnalysis.groupCount;
  const activeVariation = variations.find((v) => v.id === selectedId) ?? variations[0] ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Spintax &amp; Article Variations
          </h3>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {totalGroups > 0
              ? `${totalGroups} spintax group(s) detected · Up to ${Math.min(
                  titleAnalysis.estimatedVariations * bodyAnalysis.estimatedVariations,
                  1_000_000
                ).toLocaleString()} possible combinations (HTML tags & attributes preserved)`
              : 'No {option1|option2} spintax detected yet. Add spintax or use server-side AI spinning.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <span>Order:</span>
            <select
              value={spintaxOrder}
              onChange={(e) => onSpintaxOrderChange(e.target.value as SpintaxOrder)}
              className="px-2 py-1.5 rounded-lg bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
            >
              <option value="sequence">In Sequence</option>
              <option value="random">Random</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <span>Count:</span>
            <input
              type="number"
              min={1}
              max={50}
              value={variationCount}
              onChange={(e) => onVariationCountChange(Math.min(Math.max(Number(e.target.value) || 1, 1), 50))}
              className="w-16 px-2 py-1.5 rounded-lg bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100 tabular-nums"
            />
          </label>

          <button
            type="button"
            disabled={isBusy}
            onClick={onGenerateSpintaxVariations}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] disabled:opacity-50 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>
              {spintaxOrder === 'sequence'
                ? 'Generate in Sequence'
                : 'Generate Spintax Variations'}
            </span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={onGenerateAiVariations}
            title={
              aiConfigured
                ? 'Rewrite variations using server-side Gemini API'
                : 'Requires GEMINI_API_KEY in Settings > Secrets'
            }
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] disabled:opacity-50 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <span>AI Variations</span>
          </button>

          {variations.length > 0 && (
            <button
              type="button"
              onClick={onDownloadAllZip}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Download All ZIP</span>
            </button>
          )}
        </div>
      </div>

      {variations.length === 0 ? (
        <div className="p-6 text-center bg-[#0e1526] border border-dashed border-[#2d3d56] rounded-xl text-xs text-slate-400">
          Generate one or more variations to compare original and spun HTML side by side, copy individual drafts, or download all variations as a ZIP archive.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Variation list */}
          <div className="lg:col-span-4 space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
            {variations.map((v) => {
              const isSelected = activeVariation?.id === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedId(v.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                    isSelected
                      ? 'bg-[#2563eb]/15 border-[#3b82f6] text-slate-100'
                      : 'bg-[#0e1526] border-[#1e293b] text-slate-300 hover:border-[#2d3d56]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span className="truncate">Variation #{v.index}</span>
                    <span className="text-[11px] font-normal text-slate-400 uppercase">
                      {v.source}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">
                    {v.title || '(No title)'}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Side-by-side comparison */}
          {activeVariation && (
            <div className="lg:col-span-8 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-200">
                  Variation #{activeVariation.index} vs Original
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onApplyVariation(activeVariation)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#2563eb] hover:bg-[#3b82f6] text-xs font-medium text-white transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Load into Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onCopyText(activeVariation.html, `Variation #${activeVariation.index} HTML`)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-xs text-slate-200 transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy HTML</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onDownloadHtml(
                        `variation-${activeVariation.index}.html`,
                        activeVariation.title,
                        activeVariation.html
                      )
                    }
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-xs text-slate-200 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="flex flex-col bg-[#0e1526] border border-[#1e293b] rounded-lg overflow-hidden">
                  <div className="px-3 py-1.5 bg-[#131c2e] border-b border-[#1e293b] text-[11px] font-semibold text-slate-400">
                    Original Source
                  </div>
                  <div className="p-2.5 border-b border-[#1e293b] text-xs text-slate-200">
                    {originalTitle || '(No title)'}
                  </div>
                  <pre className="p-2.5 text-[11px] font-mono text-slate-300 overflow-auto max-h-[240px] whitespace-pre-wrap break-words m-0">
                    {originalHtml}
                  </pre>
                </div>

                <div className="flex flex-col bg-[#0e1526] border border-[#243c6b] rounded-lg overflow-hidden">
                  <div className="px-3 py-1.5 bg-[#162442] border-b border-[#243c6b] text-[11px] font-semibold text-blue-300">
                    Spun Variation #{activeVariation.index}
                  </div>
                  <div className="p-2.5 border-b border-[#1e293b] text-xs text-white font-medium">
                    {activeVariation.title || '(No title)'}
                  </div>
                  <pre className="p-2.5 text-[11px] font-mono text-slate-200 overflow-auto max-h-[240px] whitespace-pre-wrap break-words m-0">
                    {activeVariation.html}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
