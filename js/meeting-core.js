// Meeting-to-Action core — pure, DOM-free, transparent rule / NLP-pattern extraction.
// This is NOT an LLM. Every item is produced by an inspectable pattern below and
// carries the exact source line it came from, so a human can verify it in one click.

const WEEKDAYS = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6,
};
const MONTHS = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6,
  august: 7, september: 8, october: 9, november: 10, december: 11,
  jan: 0, feb: 1, mar: 2, apr: 3, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

/* ------------------------------------------------------------------ dates */

export function parseISODate(iso) {
  if (typeof iso !== 'string') return null;
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  // Reject overflow dates such as 2026-02-31 silently rolling into March.
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
  return d;
}

export function toISODate(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${p(date.getUTCMonth() + 1)}-${p(date.getUTCDate())}`;
}

export function addDays(iso, days) {
  const d = parseISODate(iso);
  if (!d) return null;
  d.setUTCDate(d.getUTCDate() + days);
  return toISODate(d);
}

export function formatDate(iso) {
  const d = parseISODate(iso);
  if (!d) return iso || '';
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function daysUntilWeekday(fromISO, targetDay, { includeToday = true } = {}) {
  const d = parseISODate(fromISO);
  let diff = (targetDay - d.getUTCDay() + 7) % 7;
  if (diff === 0 && !includeToday) diff = 7;
  return diff;
}

/**
 * Resolve a due-date phrase inside `text` against the meeting date.
 * Returns { dueDate: 'YYYY-MM-DD'|null, dueLabel: string|null, matched: string|null }.
 *
 * Documented semantics:
 *  - "EOD" / "end of day" / "today"        -> the meeting date
 *  - "tomorrow"                             -> meeting date + 1
 *  - "in 3 days" / "in 2 weeks"            -> meeting date + N days / 7N days
 *  - "by Friday" / "on Friday"              -> the upcoming Friday, today included
 *  - "next Friday"                          -> the Friday of the following week ("by Friday" + 7)
 *  - "next week"                            -> meeting date + 7 days
 *  - "end of week"                          -> Friday of the meeting week (next Friday if past it)
 *  - "end of month"                         -> last day of the meeting month
 *  - explicit: 2027-01-15, 15 Jan 2027, January 15 2027, 15/01/2027 (DD/MM/YYYY),
 *    and year-less "15 January" (meeting year, rolled forward a year if already past).
 */
export function resolveDueDate(text, meetingDateISO) {
  const none = { dueDate: null, dueLabel: null, matched: null };
  if (!text || !parseISODate(meetingDateISO)) return none;
  const t = ` ${String(text).toLowerCase()} `;
  const hit = (dueDate, matched) => ({ dueDate, dueLabel: matched.trim(), matched: matched.trim() });

  let m;
  // Explicit ISO date.
  if ((m = t.match(/\b(\d{4}-\d{2}-\d{2})\b/)) && parseISODate(m[1])) return hit(m[1], m[0]);
  // 15 January 2027 / 15 Jan, 2027 / 15 January
  if ((m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\b\.?(?:,?\s+(\d{4}))?/))) {
    return explicitDate(+m[1], MONTHS[m[2]], m[3] ? +m[3] : null, meetingDateISO, m[0]);
  }
  // January 15, 2027 / Jan 15
  if ((m = t.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\b\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/))) {
    return explicitDate(+m[2], MONTHS[m[1]], m[3] ? +m[3] : null, meetingDateISO, m[0]);
  }
  // 15/01/2027 — DD/MM/YYYY (documented; ambiguous slash dates are a known limitation).
  if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/))) {
    const iso = toISODate(new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])));
    if (parseISODate(iso) && +m[1] <= 31 && +m[2] <= 12) return hit(iso, m[0]);
  }
  if ((m = t.match(/\bin\s+(\d{1,3})\s+(days?|weeks?)\b/))) {
    return hit(addDays(meetingDateISO, +m[1] * (m[2].startsWith('week') ? 7 : 1)), m[0]);
  }
  if ((m = t.match(/\b(tomorrow)\b/))) return hit(addDays(meetingDateISO, 1), m[0]);
  if ((m = t.match(/\b(eod|end of (?:the )?day|by today|today)\b/))) return hit(meetingDateISO, m[0]);
  if ((m = t.match(/\bnext\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/))) {
    return hit(addDays(meetingDateISO, daysUntilWeekday(meetingDateISO, WEEKDAYS[m[1]]) + 7), m[0]);
  }
  if ((m = t.match(/\b(?:by|on|before|due)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|tues|wed|thu|thurs|fri|sat)\b/))) {
    return hit(addDays(meetingDateISO, daysUntilWeekday(meetingDateISO, WEEKDAYS[m[1]])), m[0]);
  }
  if ((m = t.match(/\bend of (?:the )?week\b/))) {
    return hit(addDays(meetingDateISO, daysUntilWeekday(meetingDateISO, 5)), m[0]);
  }
  if ((m = t.match(/\bend of (?:the )?month\b/))) {
    const d = parseISODate(meetingDateISO);
    return hit(toISODate(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))), m[0]);
  }
  if ((m = t.match(/\bnext week\b/))) return hit(addDays(meetingDateISO, 7), m[0]);
  if ((m = t.match(/\bnext month\b/))) {
    const d = parseISODate(meetingDateISO);
    return hit(toISODate(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()))), m[0]);
  }
  return none;
}

function explicitDate(day, month, year, meetingDateISO, matched) {
  const meeting = parseISODate(meetingDateISO);
  let y = year ?? meeting.getUTCFullYear();
  let iso = toISODate(new Date(Date.UTC(y, month, day)));
  if (!parseISODate(iso) || day < 1 || day > 31) return { dueDate: null, dueLabel: null, matched: null };
  // Year-less date already past relative to the meeting: assume next year.
  if (!year && iso < meetingDateISO) {
    y += 1;
    iso = toISODate(new Date(Date.UTC(y, month, day)));
  }
  return { dueDate: iso, dueLabel: matched.trim(), matched: matched.trim() };
}

/** Flag an action's urgency relative to the meeting date. */
export function dueFlag(action, meetingDateISO) {
  if (!action || action.completed || action.status === 'complete') return 'complete';
  if (!action.dueDate || !parseISODate(action.dueDate) || !parseISODate(meetingDateISO)) return 'no-date';
  if (action.dueDate < meetingDateISO) return 'overdue';
  if (action.dueDate <= addDays(meetingDateISO, 3)) return 'due-soon';
  return 'scheduled';
}

/* -------------------------------------------------------------- transcript */

// "Priya Sharma: text", optionally prefixed by a timestamp like "[00:04:12]" or "00:04".
const SPEAKER_RE = /^\s*(?:\[\d{1,2}:\d{2}(?::\d{2})?\]\s*|\d{1,2}:\d{2}(?::\d{2})?\s+)?([A-Z][A-Za-zÀ-ÿ.'-]*(?:\s+[A-Z][A-Za-zÀ-ÿ.'-]*){0,2})\s*:\s+(.+)$/;

export function parseTranscript(text) {
  const rawLines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const lines = [];
  const attendees = new Map();
  let lastSpeaker = null;

  rawLines.forEach((raw) => {
    if (!raw.trim()) return;
    const m = raw.match(SPEAKER_RE);
    // Guard against labels that are really headings ("Decision: ship it") being
    // treated as people — a speaker name is at most 3 capitalised words and the
    // common non-person labels are excluded explicitly.
    const NON_SPEAKERS = /^(decision|action|action item|todo|note|notes|risk|question|summary|agenda|owner|due|date|attendees?)$/i;
    if (m && !NON_SPEAKERS.test(m[1].trim())) {
      const speaker = m[1].trim().replace(/\s+/g, ' ');
      lastSpeaker = speaker;
      lines.push({ index: lines.length, speaker, text: m[2].trim(), raw: raw.trim() });
      const entry = attendees.get(speaker) || { name: speaker, turns: 0 };
      entry.turns += 1;
      attendees.set(speaker, entry);
    } else {
      // Continuation / unlabelled line: keep it, attributed to the last speaker
      // for "I'll…" resolution, but flag that it had no label of its own.
      lines.push({ index: lines.length, speaker: lastSpeaker, text: raw.trim(), raw: raw.trim(), unlabelled: true });
    }
  });

  return { lines, attendees: [...attendees.values()] };
}

export function validateTranscript(text) {
  const errors = [];
  const warnings = [];
  const value = String(text ?? '');
  if (!value.trim()) {
    errors.push('Paste a transcript or load one of the bundled samples first.');
    return { ok: false, errors, warnings };
  }
  const letters = (value.match(/[A-Za-z]/g) || []).length;
  if (letters < 20) {
    errors.push('That does not look like a transcript yet — it needs some actual sentences to extract from.');
    return { ok: false, errors, warnings };
  }
  const { attendees, lines } = parseTranscript(value);
  if (attendees.length === 0) {
    warnings.push('No "Name: text" speaker labels found. Extraction still runs, but owners for "I\'ll…" cannot be resolved.');
  } else if (attendees.length === 1) {
    warnings.push('Only one speaker label found — check the transcript format if more people spoke.');
  }
  if (lines.length < 3) warnings.push('Very short transcript — expect only a handful of extracted items.');
  return { ok: true, errors, warnings };
}

/* -------------------------------------------------------------- extraction */

function splitSentences(text) {
  // Keep terminal punctuation so questions stay recognisable as questions.
  const parts = String(text).match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [];
  return parts.map((s) => s.trim()).filter(Boolean);
}

function cleanTask(raw) {
  let t = String(raw).trim().replace(/\s+/g, ' ');
  // Drop a trailing due-date clause; the date is shown separately.
  t = t.replace(/[,;]?\s+(?:by|on|before|due)\s+(?:eod|tomorrow|today|next week|next month|end of (?:the )?(?:day|week|month)|(?:next\s+)?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|\d{4}-\d{2}-\d{2}|\d{1,2}(?:st|nd|rd|th)?\s+(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)(?:,?\s+\d{4})?|(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?)\.?$/i, '');
  t = t.replace(/\s+(?:in\s+\d{1,3}\s+(?:days?|weeks?)|tomorrow|today|eod|next week|next month)\.?$/i, '');
  t = t.replace(/[.!?]+$/, '').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

function cleanStatement(raw) {
  const t = String(raw).trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

const DECISION_PATTERNS = [
  { re: /\bwe(?:'ve| have)?\s+(?:decided|agreed|approved|confirmed)\b/i, confidence: 0.92 },
  { re: /\b(?:decision|final call)\s*[:\-]/i, confidence: 0.95 },
  { re: /\b(?:decided|agreed|approved)\s+(?:to|that|on)\b/i, confidence: 0.88 },
  { re: /\b(?:we(?:'re| are)?\s+going with|let'?s go with|go with)\b|^\s*going with\b/i, confidence: 0.84 },
  { re: /\bapproved\b/i, confidence: 0.8 },
];

const RISK_PATTERNS = [
  { re: /\bblocked by\b/i, confidence: 0.94 },
  { re: /\bblocker\b/i, confidence: 0.9 },
  { re: /\bwaiting on\b/i, confidence: 0.86 },
  { re: /\brisk\b/i, confidence: 0.86 },
  { re: /\bconcern(?:ed|s)?\b/i, confidence: 0.78 },
  { re: /\b(?:(?:is|are|was|were|been)\s+delayed|delayed by|slipping|at risk|dependency|depends on)\b/i, confidence: 0.76 },
];

const QUESTION_PATTERNS = [
  { re: /\bneed to figure out\b/i, confidence: 0.82 },
  { re: /\b(?:unknown|unclear|not sure|tbd|to be decided|open question)\b/i, confidence: 0.78 },
  { re: /\bwho (?:owns|is handling)\b/i, confidence: 0.8 },
];

function matchAny(patterns, sentence) {
  for (const p of patterns) if (p.re.test(sentence)) return p.confidence;
  return null;
}

/** Map a mentioned first/full name to the attendee's full name when known. */
function resolveOwner(name, attendees) {
  if (!name) return 'Unassigned';
  const clean = name.trim().replace(/[.,]$/, '');
  const lower = clean.toLowerCase();
  const exact = attendees.find((a) => a.name.toLowerCase() === lower);
  if (exact) return exact.name;
  const first = attendees.find((a) => a.name.split(' ')[0].toLowerCase() === lower);
  if (first) return first.name;
  return clean[0].toUpperCase() + clean.slice(1);
}

/**
 * Try to read one sentence as an action item.
 * Returns { owner, task, confidence } or null.
 */
function extractAction(sentence, speaker, attendees) {
  const s = sentence.trim();
  let m;

  // "@Rohan, can you send…?" / "@Rohan please send…" — explicit mention wins,
  // even when phrased as a question.
  if ((m = s.match(/@([A-Z][A-Za-z.'-]*(?:\s+[A-Z][A-Za-z.'-]*)?)[,:]?\s+(?:[Cc]an you|[Cc]ould you|[Pp]lease)?\s*(.+)$/))) {
    const task = cleanTask(m[2].replace(/\?$/, ''));
    if (task.length > 2) return { owner: resolveOwner(m[1], attendees), task, confidence: 0.95 };
  }
  // "Action: send the report — assigned to Priya" / "TODO: … (owner: Priya)"
  if ((m = s.match(/^(?:action(?: item)?|todo|task)\s*[:\-]\s*(.+)$/i))) {
    const assigned = m[1].match(/\b(?:[Aa]ssigned to|[Oo]wner\s*[:\-]?)\s*@?([A-Z][A-Za-z.'-]*(?:\s+[A-Z][A-Za-z.'-]*)?)/);
    const task = cleanTask(m[1].replace(/[-—(,;]?\s*(?:[Aa]ssigned to|[Oo]wner\s*[:\-]?)\s*@?[A-Z][A-Za-z.'-]*(?:\s+[A-Z][A-Za-z.'-]*)?\)?/, ''));
    return { owner: assigned ? resolveOwner(assigned[1], attendees) : 'Unassigned', task, confidence: 0.93 };
  }
  // "… assigned to Priya" anywhere in the sentence.
  if ((m = s.match(/^(.+?)[,;]?\s+[Aa]ssigned to\s+@?([A-Z][A-Za-z.'-]*(?:\s+[A-Z][A-Za-z.'-]*)?)\b/))) {
    const task = cleanTask(m[1]);
    if (task.length > 2) return { owner: resolveOwner(m[2], attendees), task, confidence: 0.92 };
  }
  // "I'll …" / "I will …" / "Let me …" -> the speaker owns it.
  if ((m = s.match(/\b(?:i'?ll|i will|i can|i'?m going to|let me)\s+(.+)$/i))) {
    const task = cleanTask(m[1]);
    if (task.length > 2) return { owner: speaker || 'Unassigned', task, confidence: speaker ? 0.9 : 0.7 };
  }
  // "Priya will …" / "Priya to …" / "Priya should …" / "Priya needs to …"
  // Only for people actually in the meeting, to avoid "The report will…".
  for (const attendee of attendees) {
    const first = attendee.name.split(' ')[0];
    const names = [attendee.name, first].sort((a, b) => b.length - a.length);
    for (const name of names) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\s+(?:will|to|should|needs to|is going to)\\s+(.+)$`, 'i');
      const hit = s.match(re);
      if (hit) {
        const task = cleanTask(hit[1]);
        if (task.length > 2) return { owner: attendee.name, task, confidence: 0.88 };
      }
    }
  }
  // "We need to …" — real work, but nobody named yet.
  if ((m = s.match(/\bwe need to\s+(.+)$/i))) {
    const task = cleanTask(m[1]);
    if (task.length > 2 && !/^figure out\b/i.test(task)) {
      return { owner: 'Unassigned', task, confidence: 0.65 };
    }
  }
  return null;
}

export function extractMeeting(text, meetingDateISO, { title = 'Meeting' } = {}) {
  const meetingDate = parseISODate(meetingDateISO) ? meetingDateISO : toISODate(new Date());
  const { lines, attendees } = parseTranscript(text);
  const decisions = [];
  const actions = [];
  const questions = [];
  const risks = [];
  const seen = new Set();
  let seq = 0;

  const push = (list, type, item) => {
    const key = `${type}:${item.text.toLowerCase()}`;
    if (seen.has(key) || !item.text) return;
    seen.add(key);
    list.push({ id: `${type}-${++seq}`, type, status: 'open', completed: false, ...item });
  };

  for (const line of lines) {
    for (const sentence of splitSentences(line.text)) {
      if ((sentence.match(/[A-Za-z]/g) || []).length < 3) continue; // punctuation-only garbage
      const isQuestion = sentence.trim().endsWith('?');
      const base = { sourceLine: line.index, sourceQuote: line.raw, speaker: line.speaker };

      const action = extractAction(sentence, line.speaker, attendees);
      // A plain question ("Should we go with X?") is an open question, not a
      // decision — unless it explicitly assigns work via @mention / "Action:".
      const explicitAction = action && action.confidence >= 0.93;
      if (action && (!isQuestion || explicitAction)) {
        const due = resolveDueDate(sentence, meetingDate);
        push(actions, 'action', {
          ...base, text: action.task, task: action.task, owner: action.owner,
          dueDate: due.dueDate, dueLabel: due.dueLabel, confidence: action.confidence,
        });
      }

      if (isQuestion && !explicitAction) {
        push(questions, 'question', { ...base, text: cleanStatement(sentence) + '?', confidence: 0.9 });
        continue;
      }
      const qConf = matchAny(QUESTION_PATTERNS, sentence);
      if (qConf) {
        push(questions, 'question', { ...base, text: cleanStatement(sentence), confidence: qConf });
      }

      const dConf = matchAny(DECISION_PATTERNS, sentence);
      if (dConf && !isQuestion) {
        push(decisions, 'decision', { ...base, text: cleanStatement(sentence), confidence: dConf });
      }

      const rConf = matchAny(RISK_PATTERNS, sentence);
      if (rConf) {
        push(risks, 'risk', { ...base, text: cleanStatement(sentence), confidence: rConf });
      }
    }
  }

  // Summary: strongest decisions first, then earliest owned actions.
  const summary = [
    ...[...decisions].sort((a, b) => b.confidence - a.confidence).slice(0, 3),
    ...actions.filter((a) => a.owner !== 'Unassigned').slice(0, 3),
  ].slice(0, 5).map((item) => ({ text: item.text, type: item.type, sourceLine: item.sourceLine }));

  const result = {
    title, meetingDate, attendees, lines, decisions, actions, questions, risks, summary,
  };
  result.counts = {
    attendees: attendees.length,
    decisions: decisions.length,
    actions: actions.length,
    questions: questions.length,
    risks: risks.length,
  };
  return result;
}

/* --------------------------------------------------------------- dashboard */

export function dashboardStats(result, meetingDateISO = result?.meetingDate) {
  const actions = result?.actions ?? [];
  const byOwner = {};
  let overdue = 0;
  let dueSoon = 0;
  let completed = 0;
  let unassigned = 0;
  for (const action of actions) {
    byOwner[action.owner || 'Unassigned'] = (byOwner[action.owner || 'Unassigned'] || 0) + 1;
    if (action.owner === 'Unassigned' || !action.owner) unassigned += 1;
    if (action.completed || action.status === 'complete') completed += 1;
    const flag = dueFlag(action, meetingDateISO);
    if (flag === 'overdue') overdue += 1;
    if (flag === 'due-soon') dueSoon += 1;
  }
  return {
    counts: result?.counts ?? { attendees: 0, decisions: 0, actions: 0, questions: 0, risks: 0 },
    byOwner,
    overdue,
    dueSoon,
    completed,
    unassigned,
    progress: actions.length ? Math.round((completed / actions.length) * 100) : 0,
  };
}

/* ----------------------------------------------------------------- exports */

export function csvEscape(value) {
  const s = String(value ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toActionsCsv(actions = []) {
  const header = ['task', 'owner', 'due_date', 'due_label', 'status', 'confidence', 'source_quote'];
  const rows = actions.map((a) => [
    a.task ?? a.text ?? '',
    a.owner ?? 'Unassigned',
    a.dueDate ?? '',
    a.dueLabel ?? '',
    a.completed || a.status === 'complete' ? 'complete' : 'open',
    a.confidence != null ? Number(a.confidence).toFixed(2) : '',
    a.sourceQuote ?? '',
  ].map(csvEscape).join(','));
  return [header.join(','), ...rows].join('\n') + '\n';
}

function actionLine(a) {
  const due = a.dueDate ? ` — due ${formatDate(a.dueDate)}${a.dueLabel ? ` (${a.dueLabel})` : ''}` : ' — no due date';
  const box = a.completed || a.status === 'complete' ? '[x]' : '[ ]';
  return `- ${box} **${a.owner || 'Unassigned'}**: ${a.task ?? a.text}${due}`;
}

export function toMarkdownMinutes(result, { title = result?.title || 'Meeting' } = {}) {
  const lines = [
    `# ${title} — minutes`,
    '',
    `**Date:** ${formatDate(result.meetingDate)}  `,
    `**Attendees:** ${result.attendees.map((a) => a.name).join(', ') || 'Not identified'}`,
    '',
    '> Extracted in-browser by Meeting-to-Action using transparent rule/NLP patterns (not an LLM). Verify against the transcript before sharing.',
    '',
    '## Summary',
    ...(result.summary.length ? result.summary.map((s) => `- ${s.text}`) : ['- No summary items extracted.']),
    '',
    '## Decisions',
    ...(result.decisions.length ? result.decisions.map((d) => `- ${d.text}`) : ['- None recorded.']),
    '',
    '## Action items',
    ...(result.actions.length ? result.actions.map(actionLine) : ['- None recorded.']),
    '',
    '## Open questions',
    ...(result.questions.length ? result.questions.map((q) => `- ${q.text}`) : ['- None recorded.']),
    '',
    '## Risks & blockers',
    ...(result.risks.length ? result.risks.map((r) => `- ${r.text}`) : ['- None recorded.']),
    '',
  ];
  return lines.join('\n');
}

export function toFollowUpEmail(result, { title = result?.title || 'Meeting' } = {}) {
  const firstNames = result.attendees.map((a) => a.name.split(' ')[0]);
  const greeting = firstNames.length ? `Hi ${firstNames.join(', ')},` : 'Hi team,';
  const lines = [
    `Subject: ${title} — decisions, actions and next steps (${formatDate(result.meetingDate)})`,
    '',
    greeting,
    '',
    `Thanks for the ${title.toLowerCase()} on ${formatDate(result.meetingDate)}. Here is the follow-up:`,
    '',
    'Decisions:',
    ...(result.decisions.length ? result.decisions.map((d) => `- ${d.text}`) : ['- None recorded.']),
    '',
    'Action items:',
    ...(result.actions.length
      ? result.actions.map((a) => `- ${a.owner || 'Unassigned'}: ${a.task ?? a.text}${a.dueDate ? ` (due ${formatDate(a.dueDate)})` : ''}`)
      : ['- None recorded.']),
  ];
  if (result.questions.length) {
    lines.push('', 'Still open:', ...result.questions.map((q) => `- ${q.text}`));
  }
  if (result.risks.length) {
    lines.push('', 'Risks / blockers to watch:', ...result.risks.map((r) => `- ${r.text}`));
  }
  lines.push('', 'Please reply if anything above is missing or wrong.', '', 'Thanks,', '[Your name]', '');
  return lines.join('\n');
}
