import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Link2,
  Plus,
  Shuffle,
  Trash2,
} from 'lucide-react';
import type {
  AnchorPlacementMode,
  DetectedLink,
  KeywordMatchMode,
  RelOption,
  TargetLinkSettings,
  TargetUrlEntry,
} from '../types';
import {
  findKeywordMatchesInHtml,
  normalizeSafeUrl,
  parseBulkKeywords,
  parseBulkUrls,
  type TargetUrlBatchResult,
} from '../utils/shortcodes';

interface TargetUrlManagerProps {
  entries: TargetUrlEntry[];
  articleHtml: string;
  detectedLinks: DetectedLink[];
  siteBaseDomain: string;
  placementMode: AnchorPlacementMode;
  targetLinkSettings: TargetLinkSettings;
  targetBatch: TargetUrlBatchResult;
  onTargetLinkSettingsChange: (patch: Partial<TargetLinkSettings>) => void;
  onApplyRelToAll: (rel: RelOption) => void;
  onPlacementModeChange: (mode: AnchorPlacementMode) => void;
  onShufflePlacement: () => void;
  onSiteBaseDomainChange: (domain: string) => void;
  onChange: (entries: TargetUrlEntry[]) => void;
  onJumpToLine: (line: number) => void;
}

function createEmptyEntry(defaultRel: RelOption): TargetUrlEntry {
  return {
    id: `url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    url: '',
    primaryAnchor: '',
    genericAnchor: 'read more',
    brandedAnchor: '',
    partialAnchor: '',
    plainUrl: '',
    additionalKeywords: '',
    mediaUrl: '',
    linkType: 'contextual',
    rel: defaultRel,
    target: '_self',
  };
}

export const TargetUrlManager: React.FC<TargetUrlManagerProps> = ({
  entries,
  articleHtml,
  detectedLinks,
  siteBaseDomain,
  placementMode,
  targetLinkSettings,
  targetBatch,
  onTargetLinkSettingsChange,
  onApplyRelToAll,
  onPlacementModeChange,
  onShufflePlacement,
  onSiteBaseDomainChange,
  onChange,
  onJumpToLine,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(entries[0]?.id ?? null);
  const [showMatcherBox, setShowMatcherBox] = useState<boolean>(false);
  const [pairUrlsText, setPairUrlsText] = useState<string>('');
  const [pairKeywordsText, setPairKeywordsText] = useState<string>('');

  const keywordMatches = useMemo(
    () => findKeywordMatchesInHtml(articleHtml, entries),
    [articleHtml, entries]
  );

  const matchedCount = useMemo(
    () => entries.filter((e) => keywordMatches.has(e.id)).length,
    [entries, keywordMatches]
  );

  const hasArticleText = articleHtml.trim().length > 0;

  const handleAdd = () => {
    const fresh = createEmptyEntry(targetLinkSettings.defaultRel);
    onChange([...entries, fresh]);
    setExpandedId(fresh.id);
  };

  const handleUpdate = (id: string, patch: Partial<TargetUrlEntry>) => {
    onChange(entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  };

  const handleRemove = (id: string) => {
    onChange(entries.filter((entry) => entry.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= entries.length) return;
    const copy = [...entries];
    const [item] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, item);
    onChange(copy);
  };

  const handleAddMatchedPairs = () => {
    const rawLines = pairUrlsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const hasPipePairs = rawLines.some((l) => l.includes('|'));

    const created: TargetUrlEntry[] = [];
    const now = Date.now();

    if (hasPipePairs) {
      rawLines.forEach((line, idx) => {
        const [rawUrl, rawKw = ''] = line.split('|').map((p) => p.trim());
        const normalized = normalizeSafeUrl(rawUrl);
        if (!normalized) return;
        let domain = normalized;
        try {
          domain = new URL(normalized).hostname.replace(/^www\./i, '');
        } catch {
          // Keep raw
        }
        const kw = rawKw || domain;
        created.push({
          id: `url-${now}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          url: normalized,
          primaryAnchor: kw,
          genericAnchor: 'read more',
          brandedAnchor: domain,
          partialAnchor: kw,
          plainUrl: normalized,
          additionalKeywords: kw,
          mediaUrl: '',
          linkType: 'contextual',
          rel: targetLinkSettings.defaultRel,
          target: '_self',
        });
      });
    } else {
      const { validUrls } = parseBulkUrls(pairUrlsText);
      const keywords = parseBulkKeywords(pairKeywordsText);
      validUrls.forEach((url, idx) => {
        let domain = url;
        try {
          domain = new URL(url).hostname.replace(/^www\./i, '');
        } catch {
          // Keep raw
        }
        const kw = keywords.length > 0 ? keywords[idx % keywords.length] : domain;
        created.push({
          id: `url-${now}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          url,
          primaryAnchor: kw,
          genericAnchor: 'read more',
          brandedAnchor: domain,
          partialAnchor: kw,
          plainUrl: url,
          additionalKeywords: kw,
          mediaUrl: '',
          linkType: 'contextual',
          rel: targetLinkSettings.defaultRel,
          target: '_self',
        });
      });
    }

    if (created.length === 0) return;
    onChange([...entries, ...created]);
    setPairUrlsText('');
    setPairKeywordsText('');
    setShowMatcherBox(false);
    setExpandedId(created[0].id);
  };

  const handleImportDetected = (link: DetectedLink) => {
    if (!link.href || link.isInvalid) return;
    if (entries.some((e) => e.url.trim().toLowerCase() === link.href.toLowerCase())) return;
    const relVal: RelOption = link.rel.includes('sponsored')
      ? 'sponsored'
      : link.rel.includes('ugc')
        ? 'ugc'
        : link.rel.includes('nofollow')
          ? 'nofollow'
          : 'dofollow';
    const imported: TargetUrlEntry = {
      id: `url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      url: link.href,
      primaryAnchor: link.anchorText,
      genericAnchor: 'learn more',
      brandedAnchor: '',
      partialAnchor: link.anchorText,
      plainUrl: link.href,
      additionalKeywords: '',
      mediaUrl: '',
      linkType: 'contextual',
      rel: relVal,
      target: '_self',
    };
    onChange([...entries, imported]);
    setExpandedId(imported.id);
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Target URL &amp; Anchor Profiles ({entries.length})
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {entries.length > 0 && hasArticleText
                ? `${matchedCount}/${entries.length} matched in article · Links output rel attribute only`
                : 'Control URLs per article, match URLs to article keywords, and emit rel attribute only.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMatcherBox((prev) => !prev)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showMatcherBox
                  ? 'bg-[#2563eb]/20 border-[#3b82f6] text-blue-200'
                  : 'bg-[#162138] hover:bg-[#1f3154] border-[#2d3d56] text-slate-200'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Match URLs &amp; Keywords</span>
            </button>
            <button
              type="button"
              onClick={handleAdd}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Target URL</span>
            </button>
          </div>
        </div>

        {/* Compact Settings Row: URLs per article, Keyword Match, Rel only, Placement, Batch Stepper */}
        <div className="flex flex-wrap items-center gap-2.5 p-2.5 rounded-lg bg-[#0e1526] border border-[#1e293b]">
          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <span className="whitespace-nowrap">URLs / article:</span>
            <input
              type="number"
              min={1}
              max={20}
              value={targetLinkSettings.urlsPerArticle}
              onChange={(e) =>
                onTargetLinkSettingsChange({
                  urlsPerArticle: Math.min(Math.max(Number(e.target.value) || 1, 1), 20),
                  batchIndex: 0,
                })
              }
              className="w-14 px-2 py-1 rounded-md bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100 tabular-nums"
            />
          </label>

          {targetBatch.totalBatches > 1 && (
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#111827] border border-[#2d3d56] text-[11px]">
              <button
                type="button"
                onClick={() =>
                  onTargetLinkSettingsChange({
                    batchIndex:
                      (targetBatch.currentBatch - 1 + targetBatch.totalBatches) %
                      targetBatch.totalBatches,
                  })
                }
                title="Previous URL batch"
                className="p-0.5 rounded hover:bg-[#1e293b] text-slate-300 hover:text-white"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="tabular-nums text-blue-300 whitespace-nowrap px-1">
                Set {targetBatch.currentBatch + 1}/{targetBatch.totalBatches} ({targetBatch.rangeStart}–{targetBatch.rangeEnd})
              </span>
              <button
                type="button"
                onClick={() =>
                  onTargetLinkSettingsChange({
                    batchIndex: (targetBatch.currentBatch + 1) % targetBatch.totalBatches,
                  })
                }
                title="Next URL batch"
                className="p-0.5 rounded hover:bg-[#1e293b] text-slate-300 hover:text-white"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <span className="whitespace-nowrap">Matching:</span>
            <select
              value={targetLinkSettings.keywordMatchMode}
              onChange={(e) =>
                onTargetLinkSettingsChange({
                  keywordMatchMode: e.target.value as KeywordMatchMode,
                })
              }
              className="px-2 py-1 rounded-md bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
            >
              <option value="match-or-place">Match keyword, else place</option>
              <option value="strict-match">Strict keyword match only</option>
              <option value="always-place">Always place</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <span className="whitespace-nowrap">Rel:</span>
            <select
              value={targetLinkSettings.defaultRel}
              onChange={(e) => onApplyRelToAll(e.target.value as RelOption)}
              title="Set default rel attribute and apply to all target URL profiles"
              className="px-2 py-1 rounded-md bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
            >
              <option value="dofollow">Dofollow</option>
              <option value="nofollow">Nofollow</option>
              <option value="sponsored">Sponsored</option>
              <option value="ugc">UGC</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <span className="whitespace-nowrap">Placement:</span>
            <select
              value={placementMode}
              onChange={(e) => onPlacementModeChange(e.target.value as AnchorPlacementMode)}
              className="px-2 py-1 rounded-md bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
            >
              <option value="random">Random in article</option>
              <option value="bottom">End of article</option>
            </select>
          </label>

          <button
            type="button"
            disabled={entries.filter((e) => e.url.trim()).length === 0}
            onClick={onShufflePlacement}
            title="Shuffle random anchor positions in preview"
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] disabled:opacity-40 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Shuffle</span>
          </button>

          <label className="flex items-center gap-1.5 text-xs text-slate-400 ml-auto">
            <span className="whitespace-nowrap">Internal domain:</span>
            <input
              type="text"
              value={siteBaseDomain}
              onChange={(e) => onSiteBaseDomainChange(e.target.value)}
              placeholder="yourdomain.com"
              className="w-32 px-2 py-1 rounded-md bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
            />
          </label>
        </div>

        {/* Collapsible URL + Keyword Matching Quick-Add Box */}
        {showMatcherBox && (
          <div className="p-3.5 rounded-xl bg-[#0e1526] border border-[#243c6b] space-y-3">
            <div className="text-xs text-slate-300">
              Paste URLs and keywords line-by-line (line 1 matches line 1), or use{' '}
              <code className="font-mono text-blue-300">url | keyword</code> in the URLs box.
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-slate-400">
                  Target URLs (one per line, or url | keyword)
                </span>
                <textarea
                  rows={4}
                  value={pairUrlsText}
                  onChange={(e) => setPairUrlsText(e.target.value)}
                  placeholder={`https://example.com/page-1\nhttps://example.com/page-2`}
                  className="w-full px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none font-mono text-xs text-slate-100 placeholder:text-slate-500 resize-y"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-slate-400">
                  Matched Keywords (one per line, paired in order)
                </span>
                <textarea
                  rows={4}
                  value={pairKeywordsText}
                  onChange={(e) => setPairKeywordsText(e.target.value)}
                  placeholder={`primary keyword 1\nprimary keyword 2`}
                  className="w-full px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100 placeholder:text-slate-500 resize-y"
                />
              </label>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowMatcherBox(false)}
                className="px-3 py-1.5 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-xs text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!pairUrlsText.trim()}
                onClick={handleAddMatchedPairs}
                className="px-3 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] disabled:opacity-40 text-xs font-medium text-white"
              >
                Add Matched Profiles ({targetLinkSettings.defaultRel})
              </button>
            </div>
          </div>
        )}
      </div>

      {/* URL Entries */}
      {entries.length === 0 ? (
        <div className="p-6 text-center bg-[#0e1526] border border-dashed border-[#2d3d56] rounded-xl">
          <p className="text-sm text-slate-300 font-medium">No target URLs configured yet</p>
          <p className="text-xs text-slate-400 mt-1">
            Add target URLs individually or use <strong>Match URLs &amp; Keywords</strong> to pair lists in order.
          </p>
          <button
            type="button"
            onClick={handleAdd}
            className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] text-xs font-medium text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add First URL</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry, idx) => {
            const isExpanded = expandedId === entry.id;
            const isActiveBatch = targetBatch.activeIds.has(entry.id);
            const matchedPhrase = keywordMatches.get(entry.id);

            return (
              <div
                key={entry.id}
                className={`bg-[#0e1526] border rounded-xl overflow-hidden ${
                  isActiveBatch ? 'border-[#2d4a7c]' : 'border-[#1e293b]'
                }`}
              >
                {/* Row summary */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#131c2e]">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                    className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                  >
                    <span className="font-mono text-xs text-slate-400 tabular-nums w-5 shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-100 truncate">
                          {entry.url || 'Untitled Target URL'}
                        </span>
                        {targetBatch.totalBatches > 1 && isActiveBatch && (
                          <span className="text-[10px] font-medium text-blue-300 bg-[#2563eb]/20 px-1.5 py-0.5 rounded">
                            Active
                          </span>
                        )}
                        {hasArticleText && entry.url.trim() && (
                          <span
                            className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                              matchedPhrase
                                ? 'text-emerald-300 bg-emerald-500/15'
                                : 'text-slate-400 bg-[#1e293b]'
                            }`}
                          >
                            {matchedPhrase ? `Matched: "${matchedPhrase}"` : 'No keyword match'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        Primary: {entry.primaryAnchor || '—'} · rel: {entry.rel}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      title="Move up"
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1e293b] disabled:opacity-30 transition-colors"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === entries.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      title="Move down"
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1e293b] disabled:opacity-30 transition-colors"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(entry.id)}
                      title="Remove URL entry"
                      className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-[#1e293b] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                      title={isExpanded ? 'Collapse' : 'Edit details'}
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1e293b] transition-colors"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Full edit grid (Rel attribute only — no Target / Link Type clutter) */}
                {isExpanded && (
                  <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-[#1e293b]">
                    <label className="flex flex-col gap-1 md:col-span-2">
                      <span className="text-[11px] font-medium text-slate-400">Target URL</span>
                      <input
                        type="url"
                        value={entry.url}
                        onChange={(e) => handleUpdate(entry.id, { url: e.target.value })}
                        placeholder="https://example.com/landing-page"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100 font-mono"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-400">Rel Attribute</span>
                      <select
                        value={entry.rel}
                        onChange={(e) => handleUpdate(entry.id, { rel: e.target.value as RelOption })}
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                      >
                        <option value="dofollow">Dofollow</option>
                        <option value="nofollow">Nofollow</option>
                        <option value="sponsored">Sponsored</option>
                        <option value="ugc">UGC</option>
                      </select>
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-400">Primary Anchor</span>
                      <input
                        type="text"
                        value={entry.primaryAnchor}
                        onChange={(e) => handleUpdate(entry.id, { primaryAnchor: e.target.value })}
                        placeholder="e.g. primary keyword"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-400">Partial-Match Anchor</span>
                      <input
                        type="text"
                        value={entry.partialAnchor}
                        onChange={(e) => handleUpdate(entry.id, { partialAnchor: e.target.value })}
                        placeholder="e.g. partial keyword phrase"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-400">Branded Anchor</span>
                      <input
                        type="text"
                        value={entry.brandedAnchor}
                        onChange={(e) => handleUpdate(entry.id, { brandedAnchor: e.target.value })}
                        placeholder="e.g. Brand Name"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                      />
                    </label>

                    <label className="flex flex-col gap-1 md:col-span-2">
                      <span className="text-[11px] font-medium text-slate-400">
                        Additional Keywords (comma-separated for matching &amp; [any_keyword])
                      </span>
                      <input
                        type="text"
                        value={entry.additionalKeywords}
                        onChange={(e) => handleUpdate(entry.id, { additionalKeywords: e.target.value })}
                        placeholder="keyword one, keyword two, keyword three"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-400">Generic Anchor</span>
                      <input
                        type="text"
                        value={entry.genericAnchor}
                        onChange={(e) => handleUpdate(entry.id, { genericAnchor: e.target.value })}
                        placeholder="e.g. read more"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-400">Plain URL Display</span>
                      <input
                        type="text"
                        value={entry.plainUrl}
                        onChange={(e) => handleUpdate(entry.id, { plainUrl: e.target.value })}
                        placeholder="Defaults to Target URL"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100 font-mono"
                      />
                    </label>

                    <label className="flex flex-col gap-1 md:col-span-2">
                      <span className="text-[11px] font-medium text-slate-400">
                        Media / Embed URL (for [image], [video], [embed])
                      </span>
                      <input
                        type="url"
                        value={entry.mediaUrl}
                        onChange={(e) => handleUpdate(entry.id, { mediaUrl: e.target.value })}
                        placeholder="https://... (image, mp4, or YouTube)"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100 font-mono"
                      />
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Auto-detected existing links */}
      <div className="pt-4 border-t border-[#1e293b]">
        <h4 className="text-xs font-semibold text-slate-200 mb-2">
          Existing Links Detected in Article ({detectedLinks.length})
        </h4>
        {detectedLinks.length === 0 ? (
          <p className="text-xs text-slate-500">
            No &lt;a&gt; tags detected in the current editor content.
          </p>
        ) : (
          <div className="overflow-x-auto border border-[#1e293b] rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#131c2e] text-slate-400 border-b border-[#1e293b]">
                  <th className="py-2 px-3 font-medium">Line</th>
                  <th className="py-2 px-3 font-medium">Anchor Text</th>
                  <th className="py-2 px-3 font-medium">Destination URL</th>
                  <th className="py-2 px-3 font-medium">Type</th>
                  <th className="py-2 px-3 font-medium">Rel</th>
                  <th className="py-2 px-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e293b]">
                {detectedLinks.map((link) => {
                  const alreadyAdded = entries.some(
                    (e) => e.url.trim().toLowerCase() === link.href.toLowerCase()
                  );
                  return (
                    <tr key={link.id} className="hover:bg-[#131c2e]/60">
                      <td className="py-2 px-3 tabular-nums">
                        <button
                          type="button"
                          onClick={() => onJumpToLine(link.line)}
                          className="text-blue-400 hover:text-blue-300 underline font-mono"
                        >
                          L{link.line}
                        </button>
                      </td>
                      <td className="py-2 px-3 text-slate-200 max-w-[200px] truncate">
                        {link.isEmptyAnchor ? (
                          <span className="text-amber-400">Empty anchor</span>
                        ) : (
                          link.anchorText
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-300 max-w-[280px] truncate">
                        {link.isInvalid ? (
                          <span className="text-red-400">{link.href || '(missing href)'}</span>
                        ) : (
                          link.href
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-400">
                        {link.isExternal ? 'External' : 'Internal'}
                      </td>
                      <td className="py-2 px-3 text-slate-400 whitespace-nowrap">
                        {link.rel || 'dofollow'}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        {!link.isInvalid && !alreadyAdded ? (
                          <button
                            type="button"
                            onClick={() => handleImportDetected(link)}
                            className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 font-medium"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Import</span>
                          </button>
                        ) : (
                          <span className="text-slate-500">{alreadyAdded ? 'In manager' : '—'}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
