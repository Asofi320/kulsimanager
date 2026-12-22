import React from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { ArticleStats, ValidationIssue } from '../types';

interface QualityValidationPanelProps {
  stats: ArticleStats;
  issues: ValidationIssue[];
  onJumpToLine: (line: number) => void;
}

export const QualityValidationPanel: React.FC<QualityValidationPanelProps> = ({
  stats,
  issues,
  onJumpToLine,
}) => {
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  const statItems = [
    { label: 'Words', value: stats.words },
    { label: 'Characters', value: stats.characters },
    { label: 'Paragraphs', value: stats.paragraphs },
    { label: 'Headings', value: stats.headings },
    { label: 'Hyperlinks', value: stats.hyperlinks },
    { label: 'External Links', value: stats.externalLinks },
    { label: 'Internal Links', value: stats.internalLinks },
    { label: 'Images', value: stats.images },
    { label: 'Unique URLs', value: stats.uniqueUrls },
    { label: 'Spintax Groups', value: stats.spintaxGroups },
    { label: 'Shortcodes', value: stats.shortcodesFound },
  ];

  return (
    <div className="space-y-5">
      {/* Flat stat grid with hairline dividers (no nested card sandwiches) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-px bg-[#1e293b] border border-[#1e293b] rounded-lg overflow-hidden">
        {statItems.map((item) => (
          <div key={item.label} className="bg-[#0e1526] px-3.5 py-3">
            <div className="text-[11px] text-slate-400">{item.label}</div>
            <div className="text-lg font-semibold text-slate-100 tabular-nums mt-0.5">
              {item.value.toLocaleString()}
            </div>
          </div>
        ))}
        <div className="bg-[#0e1526] px-3.5 py-3">
          <div className="text-[11px] text-slate-400">Issues Found</div>
          <div
            className={`text-lg font-semibold tabular-nums mt-0.5 ${
              errorCount > 0
                ? 'text-red-400'
                : warningCount > 0
                  ? 'text-amber-400'
                  : 'text-emerald-400'
            }`}
          >
            {issues.length}
          </div>
        </div>
      </div>

      {/* Validation issues list */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <h4 className="text-xs font-semibold text-slate-200">
            HTML &amp; Link Validation Results
          </h4>
          <div className="text-xs text-slate-400 tabular-nums">
            <span className={errorCount > 0 ? 'text-red-400 font-medium' : ''}>
              {errorCount} error{errorCount === 1 ? '' : 's'}
            </span>
            <span aria-hidden="true" className="mx-2 text-slate-600">·</span>
            <span className={warningCount > 0 ? 'text-amber-400 font-medium' : ''}>
              {warningCount} warning{warningCount === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {issues.length === 0 ? (
          <div className="flex items-center gap-2.5 px-4 py-3.5 rounded-lg bg-[#0e1526] border border-[#1e293b] text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              No broken tags, empty anchors, invalid URLs, or duplicate link conflicts detected.
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#1e293b] rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#131c2e] text-slate-400 border-b border-[#1e293b]">
                  <th className="py-2 px-3 font-medium w-24">Severity</th>
                  <th className="py-2 px-3 font-medium w-16">Line</th>
                  <th className="py-2 px-3 font-medium">Check</th>
                  <th className="py-2 px-3 font-medium">Details</th>
                  <th className="py-2 px-3 font-medium text-right w-24">Jump</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e293b]">
                {issues.map((issue) => (
                  <tr key={issue.id} className="hover:bg-[#131c2e]/70">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {issue.severity === 'error' ? (
                        <span className="inline-flex items-center gap-1 text-red-400 font-medium">
                          <XCircle className="w-3.5 h-3.5" />
                          Error
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Warning
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-300 tabular-nums">
                      L{issue.line}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                      {issue.code.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}
                    </td>
                    <td className="py-2.5 px-3 text-slate-200">
                      <div>{issue.message}</div>
                      {issue.snippet && (
                        <div className="font-mono text-[11px] text-slate-400 truncate max-w-[420px] mt-0.5">
                          {issue.snippet}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onJumpToLine(issue.line)}
                        className="text-blue-400 hover:text-blue-300 font-medium underline underline-offset-2"
                      >
                        Go to line
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
