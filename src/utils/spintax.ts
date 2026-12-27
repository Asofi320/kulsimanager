/**
 * HTML-aware nested spintax engine.
 * Supports spintax groups containing HTML elements (e.g. {<h1>A</h1>|<h1>B</h1>})
 * as well as text-level and nested spintax ({a|{b|c}}), while ignoring braces and
 * pipes inside HTML tag attributes, comments, <script>, and <style> blocks.
 */

import type { SpintaxOrder } from '../types';

export interface SpintaxAnalysis {
  groupCount: number;
  hasSpintax: boolean;
  estimatedVariations: number;
  unbalancedLines: number[];
  maxOptions: number;
}

/**
 * If input[start] begins an HTML comment, <script>...</script>, <style>...</style>,
 * or an opening/closing HTML tag, returns the index immediately after that construct.
 * Otherwise returns null.
 */
function matchHtmlConstructEnd(input: string, start: number): number | null {
  if (input[start] !== '<') return null;

  // HTML comment
  if (input.startsWith('<!--', start)) {
    const end = input.indexOf('-->', start + 4);
    return end === -1 ? input.length : end + 3;
  }

  // Must start with <a-z or </a-z
  if (!/^<\/?[a-zA-Z]/.test(input.slice(start, start + 3))) {
    return null;
  }

  let i = start + 1;
  let quote: '"' | "'" | null = null;

  while (i < input.length) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      const tagEnd = i + 1;
      const tagText = input.slice(start, tagEnd);
      // Skip raw content of <script> and <style> blocks so JS/CSS braces are never spun
      const rawMatch = tagText.match(/^<(script|style)(?:\s|>)/i);
      if (rawMatch) {
        const name = rawMatch[1];
        const closeRe = new RegExp(`<\\/${name}\\s*>`, 'gi');
        closeRe.lastIndex = tagEnd;
        const closeMatch = closeRe.exec(input);
        return closeMatch ? closeRe.lastIndex : input.length;
      }
      return tagEnd;
    }
    i += 1;
  }

  return null;
}

/**
 * Given input[openIdx] === '{', finds the matching '}' index (exclusive end = idx + 1)
 * while respecting nested braces and skipping HTML tags, comments, script, and style.
 * Returns -1 if unbalanced.
 */
function findMatchingBraceEnd(input: string, openIdx: number): number {
  let depth = 1;
  let i = openIdx + 1;

  while (i < input.length && depth > 0) {
    if (input[i] === '<') {
      const skipEnd = matchHtmlConstructEnd(input, i);
      if (skipEnd !== null) {
        i = skipEnd;
        continue;
      }
    }
    if (input[i] === '{') depth += 1;
    else if (input[i] === '}') depth -= 1;
    i += 1;
  }

  return depth === 0 ? i : -1;
}

/**
 * Splits a spintax group's inner content on top-level '|' separators,
 * ignoring '|' inside nested braces or inside HTML tags/comments/script/style.
 */
function splitTopLevelOptions(body: string): string[] {
  const options: string[] = [];
  let depth = 0;
  let start = 0;
  let i = 0;

  while (i < body.length) {
    if (body[i] === '<') {
      const skipEnd = matchHtmlConstructEnd(body, i);
      if (skipEnd !== null) {
        i = skipEnd;
        continue;
      }
    }
    const ch = body[i];
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      if (depth > 0) depth -= 1;
    } else if (ch === '|' && depth === 0) {
      options.push(body.slice(start, i));
      start = i + 1;
    }
    i += 1;
  }

  options.push(body.slice(start));
  return options;
}

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function spinHtmlAwareRandom(input: string, rng: () => number, depthGuard = 0): string {
  if (!input || depthGuard > 32) return input;
  let output = '';
  let i = 0;

  while (i < input.length) {
    if (input[i] === '<') {
      const skipEnd = matchHtmlConstructEnd(input, i);
      if (skipEnd !== null) {
        output += input.slice(i, skipEnd);
        i = skipEnd;
        continue;
      }
    }

    if (input[i] === '{') {
      const end = findMatchingBraceEnd(input, i);
      if (end !== -1) {
        const inner = input.slice(i + 1, end - 1);
        const options = splitTopLevelOptions(inner);
        if (options.length > 1) {
          const picked = options[Math.floor(rng() * options.length)] ?? '';
          output += spinHtmlAwareRandom(picked, rng, depthGuard + 1);
        } else {
          output += `{${spinHtmlAwareRandom(inner, rng, depthGuard + 1)}}`;
        }
        i = end;
        continue;
      }
    }

    output += input[i];
    i += 1;
  }

  return output;
}

function spinHtmlAwareSequence(input: string, sequenceIndex: number, depthGuard = 0): string {
  if (!input || depthGuard > 32) return input;
  const safeIndex = Math.max(Math.floor(sequenceIndex) || 0, 0);
  let output = '';
  let i = 0;

  while (i < input.length) {
    if (input[i] === '<') {
      const skipEnd = matchHtmlConstructEnd(input, i);
      if (skipEnd !== null) {
        output += input.slice(i, skipEnd);
        i = skipEnd;
        continue;
      }
    }

    if (input[i] === '{') {
      const end = findMatchingBraceEnd(input, i);
      if (end !== -1) {
        const inner = input.slice(i + 1, end - 1);
        const options = splitTopLevelOptions(inner);
        if (options.length > 1) {
          const pickedIdx = safeIndex % options.length;
          const nestedIndex = Math.floor(safeIndex / options.length);
          output += spinHtmlAwareSequence(options[pickedIdx] ?? '', nestedIndex, depthGuard + 1);
        } else {
          output += `{${spinHtmlAwareSequence(inner, safeIndex, depthGuard + 1)}}`;
        }
        i = end;
        continue;
      }
    }

    output += input[i];
    i += 1;
  }

  return output;
}

export function spinSpintaxHtmlSafe(input: string, rng: () => number = Math.random): string {
  if (!input) return '';
  return spinHtmlAwareRandom(input, rng);
}

export function spinSpintaxInSequence(input: string, sequenceIndex: number): string {
  if (!input) return '';
  return spinHtmlAwareSequence(input, sequenceIndex);
}

function getMaxOptionsRecursive(input: string, depthGuard = 0): number {
  if (!input || depthGuard > 32) return 1;
  let max = 1;
  let i = 0;

  while (i < input.length) {
    if (input[i] === '<') {
      const skipEnd = matchHtmlConstructEnd(input, i);
      if (skipEnd !== null) {
        i = skipEnd;
        continue;
      }
    }

    if (input[i] === '{') {
      const end = findMatchingBraceEnd(input, i);
      if (end !== -1) {
        const inner = input.slice(i + 1, end - 1);
        const options = splitTopLevelOptions(inner);
        if (options.length > 1) {
          let nestedMax = 1;
          for (const opt of options) {
            nestedMax = Math.max(nestedMax, getMaxOptionsRecursive(opt, depthGuard + 1));
          }
          max = Math.max(max, options.length * nestedMax);
        } else {
          max = Math.max(max, getMaxOptionsRecursive(inner, depthGuard + 1));
        }
        i = end;
        continue;
      }
    }

    i += 1;
  }

  return max;
}

export function getMaxGroupOptionCount(input: string): number {
  if (!input) return 1;
  return getMaxOptionsRecursive(input);
}

function getLineNumber(input: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < input.length; i += 1) {
    if (input[i] === '\n') line += 1;
  }
  return line;
}

function countGroupsAndVariations(
  input: string,
  depthGuard = 0
): { groupCount: number; estimatedVariations: number } {
  if (!input || depthGuard > 32) {
    return { groupCount: 0, estimatedVariations: 1 };
  }

  let groupCount = 0;
  let estimatedVariations = 1;
  let i = 0;

  while (i < input.length) {
    if (input[i] === '<') {
      const skipEnd = matchHtmlConstructEnd(input, i);
      if (skipEnd !== null) {
        i = skipEnd;
        continue;
      }
    }

    if (input[i] === '{') {
      const end = findMatchingBraceEnd(input, i);
      if (end !== -1) {
        const inner = input.slice(i + 1, end - 1);
        const options = splitTopLevelOptions(inner);
        if (options.length > 1) {
          groupCount += 1;
          let branchVariations = 0;
          for (const opt of options) {
            const sub = countGroupsAndVariations(opt, depthGuard + 1);
            groupCount += sub.groupCount;
            branchVariations += sub.estimatedVariations;
          }
          estimatedVariations = Math.min(
            estimatedVariations * Math.max(branchVariations, 1),
            1_000_000
          );
        } else {
          const sub = countGroupsAndVariations(inner, depthGuard + 1);
          groupCount += sub.groupCount;
          estimatedVariations = Math.min(
            estimatedVariations * Math.max(sub.estimatedVariations, 1),
            1_000_000
          );
        }
        i = end;
        continue;
      }
    }

    i += 1;
  }

  return { groupCount, estimatedVariations };
}

export function analyzeSpintax(input: string): SpintaxAnalysis {
  if (!input) {
    return {
      groupCount: 0,
      hasSpintax: false,
      estimatedVariations: 1,
      unbalancedLines: [],
      maxOptions: 1,
    };
  }

  const unbalancedLines: number[] = [];
  const openStack: number[] = [];
  let i = 0;

  while (i < input.length) {
    if (input[i] === '<') {
      const skipEnd = matchHtmlConstructEnd(input, i);
      if (skipEnd !== null) {
        i = skipEnd;
        continue;
      }
    }

    const ch = input[i];
    if (ch === '{') {
      openStack.push(i);
    } else if (ch === '}') {
      if (openStack.length === 0) {
        const line = getLineNumber(input, i);
        if (!unbalancedLines.includes(line)) unbalancedLines.push(line);
      } else {
        openStack.pop();
      }
    }
    i += 1;
  }

  for (const offset of openStack) {
    const line = getLineNumber(input, offset);
    if (!unbalancedLines.includes(line)) unbalancedLines.push(line);
  }

  const { groupCount, estimatedVariations } = countGroupsAndVariations(input);

  return {
    groupCount,
    hasSpintax: groupCount > 0,
    estimatedVariations: groupCount > 0 ? estimatedVariations : 1,
    unbalancedLines,
    maxOptions: groupCount > 0 ? getMaxGroupOptionCount(input) : 1,
  };
}

export function generateSpintaxVariations(
  title: string,
  html: string,
  count: number,
  order: SpintaxOrder = 'sequence'
): Array<{ title: string; html: string }> {
  const safeCount = Math.min(Math.max(Math.floor(count) || 1, 1), 50);

  if (order === 'sequence') {
    const results: Array<{ title: string; html: string }> = [];
    for (let i = 0; i < safeCount; i += 1) {
      results.push({
        title: spinSpintaxInSequence(title, i),
        html: spinSpintaxInSequence(html, i),
      });
    }
    return results;
  }

  const results: Array<{ title: string; html: string }> = [];
  const seen = new Set<string>();
  const maxAttempts = safeCount * 8;

  for (let attempt = 0; attempt < maxAttempts && results.length < safeCount; attempt += 1) {
    const spunTitle = spinSpintaxHtmlSafe(title);
    const spunHtml = spinSpintaxHtmlSafe(html);
    const signature = `${spunTitle}|||${spunHtml}`;
    if (!seen.has(signature) || attempt >= maxAttempts - (safeCount - results.length)) {
      seen.add(signature);
      results.push({ title: spunTitle, html: spunHtml });
    }
  }

  return results;
}
