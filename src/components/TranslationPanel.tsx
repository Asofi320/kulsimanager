import React from 'react';
import { AlertCircle, Check, Copy, Languages } from 'lucide-react';
import type { TranslationResult } from '../types';

interface TranslationPanelProps {
  translation: TranslationResult | null;
  targetLanguage: string;
  translateAnchors: boolean;
  onTranslateAnchorsChange: (val: boolean) => void;
  onTranslateFull: () => void;
  onTranslateSelection: () => void;
  onApplyTranslation: (result: TranslationResult) => void;
  onCopyText: (text: string, label: string) => void;
  aiConfigured: boolean;
  isBusy: boolean;
}

export const TranslationPanel: React.FC<TranslationPanelProps> = ({
  translation,
  targetLanguage,
  translateAnchors,
  onTranslateAnchorsChange,
  onTranslateFull,
  onTranslateSelection,
  onApplyTranslation,
  onCopyText,
  aiConfigured,
  isBusy,
}) => {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Translation Comparison
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Preserves HTML tags, URLs, attributes, and shortcodes verbatim. Anchor texts stay unchanged unless explicitly enabled.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-300 select-none">
            <input
              type="checkbox"
              checked={translateAnchors}
              onChange={(e) => onTranslateAnchorsChange(e.target.checked)}
              className="rounded border-[#2d3d56] bg-[#0e1526] accent-[#2563eb]"
            />
            <span>Translate anchor text</span>
          </label>

          <button
            type="button"
            disabled={isBusy || targetLanguage === "Don't Translate"}
            onClick={onTranslateSelection}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] disabled:opacity-50 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Translate Selection</span>
          </button>

          <button
            type="button"
            disabled={isBusy || targetLanguage === "Don't Translate"}
            onClick={onTranslateFull}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] disabled:opacity-50 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Languages className="w-3.5 h-3.5" />
            <span>
              {isBusy ? 'Translating...' : `Translate to ${targetLanguage === "Don't Translate" ? '...' : targetLanguage}`}
            </span>
          </button>
        </div>
      </div>

      {!aiConfigured && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-amber-950/30 border border-amber-700/50 text-xs text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <div>
            <strong>Translation service not configured.</strong> Add a server-side{' '}
            <code className="font-mono text-amber-300">GEMINI_API_KEY</code> in{' '}
            <strong>Settings &gt; Secrets</strong> to enable real article, title, and paragraph translation. No simulated output will be returned.
          </div>
        </div>
      )}

      {!translation ? (
        <div className="p-6 text-center bg-[#0e1526] border border-dashed border-[#2d3d56] rounded-xl text-xs text-slate-400">
          Select a target language in the toolbar above and click <strong>Translate</strong> (or <strong>Translate Selection</strong>) to compare the original and translated content side by side.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-300">
              Translated to <strong className="text-white">{translation.targetLanguage}</strong>
              {translation.isSelection ? ' (selected snippet)' : ''} ·{' '}
              {translation.translatedAnchors ? 'Anchors translated' : 'Anchors preserved'}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onApplyTranslation(translation)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#2563eb] hover:bg-[#3b82f6] text-xs font-medium text-white transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply to Preview</span>
              </button>
              <button
                type="button"
                onClick={() => onCopyText(translation.translatedHtml, 'Translated HTML')}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-xs text-slate-200 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Translated HTML</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-[#0e1526] border border-[#1e293b] rounded-lg overflow-hidden">
              <div className="px-3 py-1.5 bg-[#131c2e] border-b border-[#1e293b] text-[11px] font-semibold text-slate-400">
                Original Content
              </div>
              <div className="p-2.5 border-b border-[#1e293b] text-xs text-slate-200">
                {translation.originalTitle || '(No title)'}
              </div>
              <pre className="p-2.5 text-[11px] font-mono text-slate-300 overflow-auto max-h-[260px] whitespace-pre-wrap break-words m-0">
                {translation.originalHtml}
              </pre>
            </div>

            <div className="bg-[#0e1526] border border-[#243c6b] rounded-lg overflow-hidden">
              <div className="px-3 py-1.5 bg-[#162442] border-b border-[#243c6b] text-[11px] font-semibold text-blue-300">
                Translated ({translation.targetLanguage})
              </div>
              <div className="p-2.5 border-b border-[#1e293b] text-xs text-white font-medium">
                {translation.translatedTitle || '(No title)'}
              </div>
              <pre className="p-2.5 text-[11px] font-mono text-slate-200 overflow-auto max-h-[260px] whitespace-pre-wrap break-words m-0">
                {translation.translatedHtml}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
