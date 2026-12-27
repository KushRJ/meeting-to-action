// DOM wiring only — all extraction logic lives in the pure meeting-core.js.
import {
  extractMeeting, validateTranscript, dashboardStats, dueFlag, formatDate,
  toMarkdownMinutes, toActionsCsv, toFollowUpEmail, parseISODate,
} from './meeting-core.js';
import { SAMPLES } from './sample-data.js';

const $ = (id) => document.getElementById(id);
const els = {
  title: $('meeting-title'), date: $('meeting-date'), input: $('transcript-input'),
  status: $('status'), warning: $('warning'), error: $('error'),
  dashboardEmpty: $('dashboard-empty'), dashboard: $('dashboard'), stats: $('stats'),
  ownerList: $('owner-list'), progressBar: $('progress-bar'), progressFill: $('progress-fill'),
  progressText: $('progress-text'), dueFlags: $('due-flags'),
  resultsEmpty: $('results-empty'), results: $('results'),
  summary: $('summary-list'), decisions: $('decisions-list'), actions: $('actions-list'),
  questions: $('questions-list'), risks: $('risks-list'),
  transcriptEmpty: $('transcript-empty'), transcriptView: $('transcript-view'),
  email: $('email-preview'),
  exportMd: $('export-md'), exportCsv: $('export-csv'), copyEmail: $('copy-email'),
};

let result = null; // current extraction; result.actions is mutated by inline edits

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function setStatus(msg) { els.status.textContent = msg; }
function setError(msg) {
  els.error.textContent = msg || '';
  els.error.hidden = !msg;
}
function setWarning(msg) {
  els.warning.textContent = msg || '';
  els.warning.hidden = !msg;
}

function todayISO() {
  const now = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
els.date.value = todayISO();

/* ------------------------------------------------------------ highlighting */

function highlightSource(lineIndex) {
  els.transcriptView.querySelectorAll('li.highlight').forEach((li) => li.classList.remove('highlight'));
  const li = els.transcriptView.querySelector(`li[data-line="${lineIndex}"]`);
  if (!li) return;
  li.classList.add('highlight');
  li.scrollIntoView({ block: 'center', behavior: 'smooth' });
  li.setAttribute('tabindex', '-1');
  li.focus({ preventScroll: true });
}

function sourceButton(item) {
  if (item.sourceLine == null || item.sourceLine < 0) return null;
  const btn = el('button', 'show-source', 'Show source');
  btn.type = 'button';
  btn.setAttribute('aria-label', `Highlight source line for: ${item.text}`);
  btn.addEventListener('click', () => highlightSource(item.sourceLine));
  return btn;
}

function confidencePill(confidence) {
  if (confidence == null) return null;
  const pct = Math.round(confidence * 100);
  const level = confidence >= 0.85 ? 'conf-high' : confidence >= 0.7 ? 'conf-med' : 'conf-low';
  const pill = el('span', `pill ${level}`, `${pct}% confidence`);
  pill.title = 'Pattern-match strength — verify against the source line.';
  return pill;
}

/* --------------------------------------------------------------- rendering */

function renderItemList(listEl, items, type, emptyText) {
  listEl.replaceChildren();
  if (!items.length) {
    listEl.append(el('li', 'item-empty', emptyText));
    return;
  }
  for (const item of items) {
    const li = el('li', `item ${type}`);
    li.append(el('p', 'item-text', item.text));
    const meta = el('div', 'item-meta');
    const pill = confidencePill(item.confidence);
    if (pill) meta.append(pill);
    if (item.speaker) meta.append(el('span', 'pill', item.speaker));
    const btn = sourceButton(item);
    if (btn) meta.append(btn);
    li.append(meta);
    if (item.sourceQuote) li.append(el('span', 'source-quote', `“${item.sourceQuote}”`));
    listEl.append(li);
  }
}

function renderActions() {
  const listEl = els.actions;
  listEl.replaceChildren();
  if (!result.actions.length) {
    listEl.append(el('li', 'item-empty', 'No action items extracted. Add one manually below, or check the transcript uses patterns like “I\'ll…”, “@Name…” or “Name will…”.'));
    return;
  }
  for (const action of result.actions) {
    const li = el('li', `item action${action.completed ? ' done' : ''}`);
    const row = el('div', 'action-row');

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = Boolean(action.completed);
    checkbox.setAttribute('aria-label', `Mark complete: ${action.task}`);
    checkbox.addEventListener('change', () => {
      action.completed = checkbox.checked;
      action.status = checkbox.checked ? 'complete' : 'open';
      refresh();
    });

    const body = el('div');
    body.append(el('p', 'item-text', action.task));

    const meta = el('div', 'item-meta');
    const pill = confidencePill(action.confidence);
    if (pill) meta.append(pill);
    const flag = dueFlag(action, result.meetingDate);
    const flagLabels = { overdue: 'Overdue', 'due-soon': 'Due soon', scheduled: 'Scheduled', 'no-date': 'No due date', complete: 'Complete' };
    meta.append(el('span', `pill ${flag}`, action.dueDate
      ? `${flagLabels[flag]} · ${formatDate(action.dueDate)}${action.dueLabel ? ` (“${action.dueLabel}”)` : ''}`
      : flagLabels[flag]));
    const btn = sourceButton(action);
    if (btn) meta.append(btn);
    body.append(meta);
    if (action.sourceQuote) body.append(el('span', 'source-quote', `“${action.sourceQuote}”`));

    const controls = el('div', 'action-controls');
    const ownerWrap = el('div');
    const ownerLabel = el('label', null, 'Owner');
    const ownerInput = document.createElement('input');
    ownerInput.type = 'text';
    ownerInput.value = action.owner || 'Unassigned';
    ownerInput.setAttribute('aria-label', `Owner for: ${action.task}`);
    ownerLabel.htmlFor = ownerInput.id = `owner-${action.id}`;
    ownerInput.addEventListener('change', () => {
      action.owner = ownerInput.value.trim() || 'Unassigned';
      refresh();
    });
    ownerWrap.append(ownerLabel, ownerInput);

    const dueWrap = el('div');
    const dueLabel = el('label', null, 'Due date');
    const dueInput = document.createElement('input');
    dueInput.type = 'date';
    dueInput.value = action.dueDate || '';
    dueInput.setAttribute('aria-label', `Due date for: ${action.task}`);
    dueLabel.htmlFor = dueInput.id = `due-${action.id}`;
    dueInput.addEventListener('change', () => {
      action.dueDate = parseISODate(dueInput.value) ? dueInput.value : null;
      action.dueLabel = null;
      refresh();
    });
    dueWrap.append(dueLabel, dueInput);

    const del = el('button', 'delete-action', 'Delete');
    del.type = 'button';
    del.setAttribute('aria-label', `Delete action: ${action.task}`);
    del.addEventListener('click', () => {
      result.actions = result.actions.filter((a) => a.id !== action.id);
      setStatus(`Deleted action: ${action.task}`);
      refresh();
    });

    controls.append(ownerWrap, dueWrap, del);
    body.append(controls);
    row.append(checkbox, body);
    li.append(row);
    listEl.append(li);
  }
}

function renderDashboard() {
  const stats = dashboardStats(result);
  const c = stats.counts;
  els.stats.replaceChildren();
  const entries = [
    ['Attendees', c.attendees], ['Decisions', c.decisions], ['Actions', result.actions.length],
    ['Open questions', c.questions], ['Risks / blockers', c.risks], ['Unassigned', stats.unassigned],
  ];
  for (const [label, value] of entries) {
    const div = el('div');
    div.append(el('dt', null, label), el('dd', null, String(value)));
    els.stats.append(div);
  }

  els.ownerList.replaceChildren();
  const owners = Object.entries(stats.byOwner).sort((a, b) => b[1] - a[1]);
  if (!owners.length) els.ownerList.append(el('li', null, 'No actions yet'));
  for (const [owner, n] of owners) {
    const li = el('li');
    li.append(el('span', null, owner), el('span', 'n', String(n)));
    els.ownerList.append(li);
  }

  els.progressFill.style.width = `${stats.progress}%`;
  els.progressBar.setAttribute('aria-valuenow', String(stats.progress));
  els.progressText.textContent = `${stats.completed} of ${result.actions.length} actions complete (${stats.progress}%)`;
  const flagParts = [];
  if (stats.overdue) flagParts.push(`${stats.overdue} overdue relative to the meeting date`);
  if (stats.dueSoon) flagParts.push(`${stats.dueSoon} due within 3 days of the meeting`);
  els.dueFlags.textContent = flagParts.length
    ? `⚠ ${flagParts.join(' · ')}.`
    : 'Nothing overdue or due within 3 days of the meeting date.';
}

function renderTranscript() {
  els.transcriptView.replaceChildren();
  for (const line of result.lines) {
    const li = el('li');
    li.dataset.line = String(line.index);
    if (line.speaker) li.append(el('span', 'speaker', `${line.speaker}: `));
    li.append(document.createTextNode(line.text));
    els.transcriptView.append(li);
  }
  els.transcriptView.hidden = result.lines.length === 0;
  els.transcriptEmpty.hidden = result.lines.length > 0;
}

function refresh() {
  if (!result) return;
  result.counts.actions = result.actions.length;
  $('decisions-count').textContent = `(${result.decisions.length})`;
  $('actions-count').textContent = `(${result.actions.length})`;
  $('questions-count').textContent = `(${result.questions.length})`;
  $('risks-count').textContent = `(${result.risks.length})`;
  renderItemList(els.summary, result.summary.map((s) => ({ ...s, confidence: null })), 'summary',
    'No summary items — no clear decisions or owned actions were found.');
  renderItemList(els.decisions, result.decisions, 'decision',
    'No decisions detected. Try phrasing like “We decided…”, “We agreed…” or “Going with…”.');
  renderActions();
  renderItemList(els.questions, result.questions, 'question',
    'No open questions detected.');
  renderItemList(els.risks, result.risks, 'risk',
    'No risks or blockers detected.');
  renderDashboard();
  els.email.value = toFollowUpEmail(result);
  els.exportMd.disabled = els.exportCsv.disabled = els.copyEmail.disabled = false;
}

function runExtraction() {
  setError('');
  setWarning('');
  const text = els.input.value;
  const validation = validateTranscript(text);
  if (!validation.ok) {
    setError(validation.errors.join(' '));
    setStatus('');
    return;
  }
  if (!parseISODate(els.date.value)) {
    setError('Pick a valid meeting date — relative dates like “by Friday” are resolved against it.');
    return;
  }
  result = extractMeeting(text, els.date.value, { title: els.title.value.trim() || 'Meeting' });
  if (validation.warnings.length) setWarning(validation.warnings.join(' '));

  els.dashboardEmpty.hidden = true;
  els.dashboard.hidden = false;
  els.resultsEmpty.hidden = true;
  els.results.hidden = false;
  renderTranscript();
  refresh();
  const c = result.counts;
  setStatus(`Extracted ${c.decisions} decisions, ${c.actions} actions, ${c.questions} open questions and ${c.risks} risks from ${c.attendees} attendees.`);
}

/* ------------------------------------------------------------------ events */

$('extract').addEventListener('click', runExtraction);

document.querySelectorAll('[data-sample]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sample = SAMPLES.find((s) => s.id === btn.dataset.sample);
    if (!sample) return;
    els.title.value = sample.title;
    els.input.value = sample.transcript;
    runExtraction();
  });
});

$('clear-all').addEventListener('click', () => {
  result = null;
  els.input.value = '';
  els.email.value = '';
  setStatus('');
  setError('');
  setWarning('');
  els.dashboard.hidden = true;
  els.dashboardEmpty.hidden = false;
  els.results.hidden = true;
  els.resultsEmpty.hidden = false;
  els.transcriptView.hidden = true;
  els.transcriptEmpty.hidden = false;
  els.exportMd.disabled = els.exportCsv.disabled = els.copyEmail.disabled = true;
  els.input.focus();
});

$('add-action-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!result) {
    setError('Extract a meeting first, then add manual actions.');
    return;
  }
  const task = $('new-task').value.trim();
  if (!task) {
    setError('Give the new action a task description.');
    $('new-task').focus();
    return;
  }
  setError('');
  result.actions.push({
    id: `action-manual-${Date.now()}`,
    type: 'action',
    text: task,
    task,
    owner: $('new-owner').value.trim() || 'Unassigned',
    dueDate: parseISODate($('new-due').value) ? $('new-due').value : null,
    dueLabel: null,
    confidence: 1,
    sourceLine: -1,
    sourceQuote: 'Added manually',
    speaker: null,
    status: 'open',
    completed: false,
  });
  $('new-task').value = '';
  $('new-owner').value = '';
  $('new-due').value = '';
  setStatus(`Added action: ${task}`);
  refresh();
});

/* ----------------------------------------------------------------- exports */

function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function slug(text) {
  return (text || 'meeting').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'meeting';
}

els.exportMd.addEventListener('click', () => {
  if (!result) return;
  download(`${slug(result.title)}-minutes.md`, toMarkdownMinutes(result), 'text/markdown');
  setStatus('Markdown minutes downloaded.');
});

els.exportCsv.addEventListener('click', () => {
  if (!result) return;
  download(`${slug(result.title)}-actions.csv`, toActionsCsv(result.actions), 'text/csv');
  setStatus('Actions CSV downloaded.');
});

els.copyEmail.addEventListener('click', async () => {
  if (!result) return;
  try {
    await navigator.clipboard.writeText(els.email.value);
    setStatus('Follow-up email copied to your clipboard.');
  } catch {
    els.email.focus();
    els.email.select();
    setStatus('Clipboard unavailable — the email draft is selected, press Ctrl/Cmd+C to copy.');
  }
});
