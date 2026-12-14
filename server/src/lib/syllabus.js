/**
 * Turn a pasted syllabus into stages and substages.
 *
 *   S1: HTTP basics                     <- a stage; "S1" becomes its code
 *   - Request and response anatomy      <- indented or bulleted lines become substages
 *   - Status codes https://mdn.io/...   <- a URL on the line becomes a resource
 *   2. Node without a framework         <- "2." also reads as a code
 *
 * A completely flat paste (no indentation anywhere) becomes one stage of substages rather
 * than a pile of empty stages.
 */

const URL_RE = /https?:\/\/[^\s)]+/i;

export function guessResourceType(url) {
  const u = url.toLowerCase();
  if (/youtube\.com|youtu\.be/.test(u)) return 'video';
  if (/leetcode\.com/.test(u)) return 'leetcode';
  if (/\.pdf(\?|#|$)/.test(u)) return 'pdf';
  if (/docs\.|documentation|developer\.mozilla|readthedocs/.test(u)) return 'doc';
  return 'link';
}

function lineToSubstage(line) {
  const m = line.match(URL_RE);
  if (!m) return { title: line, resources: [] };
  const url = m[0].replace(/[.,;]+$/, '');
  const title = line.replace(m[0], '').replace(/\s*[-—–:|]\s*$/, '').trim() || url;
  return { title, resources: [{ type: guessResourceType(url), title: 'Open', url }] };
}

export function parseSyllabus(text) {
  const lines = String(text || '').split(/\r?\n/);
  const stages = [];
  let current = null;

  for (const raw of lines) {
    if (!raw.trim()) continue;
    const bulleted = /^\s*[-*•·]\s+/.test(raw);
    const indented = /^\s+\S/.test(raw);
    const line = raw.replace(/^\s*[-*•·]\s+/, '').trim();

    if ((bulleted || indented) && current) {
      current.substages.push(lineToSubstage(line));
      continue;
    }

    const m = line.match(/^([A-Za-z]{0,3}\d{1,3})\s*[:.\-—–)]\s*(.+)$/);
    current = m
      ? { code: m[1].toUpperCase(), title: m[2].trim(), substages: [] }
      : { code: '', title: line, substages: [] };
    stages.push(current);
  }

  if (stages.length > 1 && stages.every((s) => s.substages.length === 0)) {
    return [
      {
        code: '',
        title: 'Imported',
        substages: stages.map((s) => lineToSubstage(s.code ? `${s.code} ${s.title}` : s.title)),
      },
    ];
  }
  return stages;
}
