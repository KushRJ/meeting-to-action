import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseTranscript, validateTranscript, extractMeeting, resolveDueDate, dueFlag,
  dashboardStats, toMarkdownMinutes, toActionsCsv, toFollowUpEmail, csvEscape,
  parseISODate, addDays, formatDate,
} from '../js/meeting-core.js';
import { SAMPLES } from '../js/sample-data.js';

// 2026-12-28 is a Monday; the Friday of that week is 2027-01-01.
const MONDAY = '2026-12-28';

test('speaker parsing: attendees, turns and line text', () => {
  const { lines, attendees } = parseTranscript(
    'Priya Sharma: Morning all.\nRohan Mehta: Hi Priya.\nPriya Sharma: Let us start.',
  );
  assert.equal(lines.length, 3);
  assert.equal(lines[0].speaker, 'Priya Sharma');
  assert.equal(lines[1].text, 'Hi Priya.');
  assert.deepEqual(attendees, [
    { name: 'Priya Sharma', turns: 2 },
    { name: 'Rohan Mehta', turns: 1 },
  ]);
});

test('speaker parsing: timestamps tolerated, headings are not people', () => {
  const { lines, attendees } = parseTranscript(
    '[00:04:12] Priya Sharma: Hello.\nDecision: ship it.\ncontinuation without a label',
  );
  assert.equal(attendees.length, 1);
  assert.equal(attendees[0].name, 'Priya Sharma');
  assert.equal(lines.length, 3);
  assert.equal(lines[2].unlabelled, true);
});

test('empty and garbage input are rejected with friendly errors', () => {
  assert.equal(validateTranscript('').ok, false);
  assert.equal(validateTranscript('   \n  ').ok, false);
  assert.equal(validateTranscript('!!! ??? 12345 ###').ok, false);
  assert.match(validateTranscript('').errors[0], /Paste a transcript/);
});

test('unlabelled prose validates with a warning, not an error', () => {
  const v = validateTranscript('We discussed the launch plan at length and agreed the timeline was tight for everyone involved in the project.');
  assert.equal(v.ok, true);
  assert.ok(v.warnings.some((w) => /speaker labels/.test(w)));
});

test("action extraction: I'll resolves to the speaker", () => {
  const r = extractMeeting('Priya Sharma: I\'ll send the report by Friday.', MONDAY);
  assert.equal(r.actions.length, 1);
  assert.equal(r.actions[0].owner, 'Priya Sharma');
  assert.equal(r.actions[0].task, 'Send the report');
  assert.equal(r.actions[0].dueDate, '2027-01-01');
  assert.ok(r.actions[0].confidence >= 0.85);
  assert.match(r.actions[0].sourceQuote, /Priya Sharma/);
});

test('action extraction: "Name will" maps first name to full attendee', () => {
  const r = extractMeeting(
    'Priya Sharma: Kabir will draft the release notes tomorrow.\nKabir Singh: Sounds good, thanks for that.',
    MONDAY,
  );
  assert.equal(r.actions.length, 1);
  assert.equal(r.actions[0].owner, 'Kabir Singh');
  assert.equal(r.actions[0].dueDate, '2026-12-29');
});

test('action extraction: @mention, even phrased as a question', () => {
  const r = extractMeeting(
    'Ananya Iyer: @Rohan can you add funnel events by tomorrow?\nRohan Mehta: Yes, will do that today.',
    MONDAY,
  );
  const action = r.actions.find((a) => a.owner === 'Rohan Mehta');
  assert.ok(action, 'expected an action owned by Rohan Mehta');
  assert.match(action.task, /Add funnel events/);
  assert.equal(r.questions.length, 0);
});

test('action extraction: assigned-to and Action: prefix', () => {
  const r = extractMeeting(
    'Priya Sharma: Action: book the review room, assigned to Ananya, by tomorrow.\nAnanya Iyer: Noted, thanks.',
    MONDAY,
  );
  assert.equal(r.actions.length, 1);
  assert.equal(r.actions[0].owner, 'Ananya Iyer');
  assert.match(r.actions[0].task, /Book the review room/);
});

test('action extraction: "we need to" is unassigned, "figure out" is a question', () => {
  const r = extractMeeting(
    'Priya Sharma: We need to assign an owner for the listing. We need to figure out the pricing.',
    MONDAY,
  );
  assert.equal(r.actions.length, 1);
  assert.equal(r.actions[0].owner, 'Unassigned');
  assert.equal(r.questions.length, 1);
  assert.match(r.questions[0].text, /figure out/);
});

test('relative dates: by Friday from a Monday, and from Friday itself', () => {
  assert.equal(resolveDueDate('send it by Friday', MONDAY).dueDate, '2027-01-01');
  assert.equal(resolveDueDate('send it by Friday', '2027-01-01').dueDate, '2027-01-01');
  assert.equal(resolveDueDate('send it by Monday', MONDAY).dueDate, MONDAY);
  assert.equal(resolveDueDate('send it next Friday', MONDAY).dueDate, '2027-01-08');
});

test('relative dates: tomorrow, EOD, today, in N days/weeks, next week', () => {
  assert.equal(resolveDueDate('by tomorrow', MONDAY).dueDate, '2026-12-29');
  assert.equal(resolveDueDate('by EOD', MONDAY).dueDate, MONDAY);
  assert.equal(resolveDueDate('end of day please', MONDAY).dueDate, MONDAY);
  assert.equal(resolveDueDate('in 3 days', MONDAY).dueDate, '2026-12-31');
  assert.equal(resolveDueDate('in 2 weeks', MONDAY).dueDate, '2027-01-11');
  assert.equal(resolveDueDate('sometime next week', MONDAY).dueDate, '2027-01-04');
  assert.equal(resolveDueDate('no date here', MONDAY).dueDate, null);
});

test('explicit dates: ISO, month names, DD/MM/YYYY, year-less rollover', () => {
  assert.equal(resolveDueDate('due 2027-02-15', MONDAY).dueDate, '2027-02-15');
  assert.equal(resolveDueDate('by 15 January 2027', MONDAY).dueDate, '2027-01-15');
  assert.equal(resolveDueDate('by January 15, 2027', MONDAY).dueDate, '2027-01-15');
  assert.equal(resolveDueDate('by 15/01/2027', MONDAY).dueDate, '2027-01-15');
  // Year-less date already past in the meeting year rolls to next year.
  assert.equal(resolveDueDate('by 15 January', MONDAY).dueDate, '2027-01-15');
});

test('date helpers reject impossible dates and format readably', () => {
  assert.equal(parseISODate('2026-02-31'), null);
  assert.equal(parseISODate('28-12-2026'), null);
  assert.equal(addDays(MONDAY, 4), '2027-01-01');
  assert.equal(formatDate('2027-01-01'), 'Fri 1 Jan 2027');
});

test('decisions vs questions: a question about going with X is not a decision', () => {
  const r = extractMeeting(
    'Priya Sharma: Should we go with the single-page checkout?\nRohan Mehta: We decided to go with the single-page checkout.',
    MONDAY,
  );
  assert.equal(r.decisions.length, 1);
  assert.match(r.decisions[0].text, /We decided/);
  assert.equal(r.questions.length, 1);
  assert.match(r.questions[0].text, /\?$/);
  assert.ok(!r.questions[0].text.endsWith('??'));
});

test('decisions: agreed / approved / going with / Decision:', () => {
  const r = extractMeeting([
    'Priya Sharma: We agreed to freeze features after Thursday.',
    'Rohan Mehta: We approved the migration budget for this quarter.',
    'Ananya Iyer: Going with the extra Saturday shift for two weekends.',
    'Kabir Singh: Decision: dark mode moves to the next release.',
  ].join('\n'), MONDAY);
  assert.equal(r.decisions.length, 4);
});

test('open questions: question marks, unknown, need to figure out', () => {
  const r = extractMeeting([
    'Priya Sharma: Who owns the store listing update?',
    'Rohan Mehta: That is still unknown at this point.',
    'Ananya Iyer: We need to figure out the pricing tiers.',
  ].join('\n'), MONDAY);
  assert.equal(r.questions.length, 3);
});

test('risks: blocked by, waiting on, risk, concern — not mere "delayed orders"', () => {
  const r = extractMeeting([
    'Rohan Mehta: I am blocked by the sandbox being down.',
    'Priya Sharma: We are waiting on legal for the signature.',
    'Ananya Iyer: There is a risk translations arrive late.',
    'Kabir Singh: I am concerned about overtime fatigue.',
    'Priya Sharma: Neha will audit the delayed orders tomorrow.',
    'Neha Gupta: Happy to pick that up for the team.',
  ].join('\n'), MONDAY);
  assert.equal(r.risks.length, 4);
});

test('every extracted item carries confidence and a source line', () => {
  const r = extractMeeting(SAMPLES[0].transcript, MONDAY, { title: SAMPLES[0].title });
  for (const item of [...r.decisions, ...r.actions, ...r.questions, ...r.risks]) {
    assert.ok(item.confidence > 0 && item.confidence <= 1, item.text);
    assert.ok(item.sourceLine >= 0 && item.sourceLine < r.lines.length, item.text);
    assert.ok(item.sourceQuote.length > 0, item.text);
  }
  assert.ok(r.summary.length > 0 && r.summary.length <= 5);
});

test('bundled samples all extract a realistic spread of items', () => {
  assert.equal(SAMPLES.length, 3);
  for (const sample of SAMPLES) {
    const r = extractMeeting(sample.transcript, MONDAY, { title: sample.title });
    assert.equal(r.counts.attendees, 4, sample.id);
    assert.ok(r.counts.decisions >= 2, sample.id);
    assert.ok(r.counts.actions >= 5, sample.id);
    assert.ok(r.counts.questions >= 2, sample.id);
    assert.ok(r.counts.risks >= 2, sample.id);
    assert.ok(r.actions.every((a) => a.owner && a.task), sample.id);
  }
});

test('due flags: overdue, due-soon, scheduled, no-date, complete', () => {
  assert.equal(dueFlag({ dueDate: '2026-12-20' }, MONDAY), 'overdue');
  assert.equal(dueFlag({ dueDate: '2026-12-30' }, MONDAY), 'due-soon');
  assert.equal(dueFlag({ dueDate: '2027-01-20' }, MONDAY), 'scheduled');
  assert.equal(dueFlag({ dueDate: null }, MONDAY), 'no-date');
  assert.equal(dueFlag({ dueDate: '2026-12-20', completed: true }, MONDAY), 'complete');
});

test('dashboard stats: by-owner counts, progress, overdue-soon', () => {
  const r = extractMeeting(SAMPLES[0].transcript, MONDAY);
  r.actions[0].completed = true;
  const stats = dashboardStats(r);
  assert.equal(Object.values(stats.byOwner).reduce((a, b) => a + b, 0), r.actions.length);
  assert.equal(stats.completed, 1);
  assert.equal(stats.progress, Math.round(100 / r.actions.length));
  assert.ok(stats.dueSoon >= 1); // EOD / tomorrow actions
  assert.equal(stats.counts.attendees, 4);
});

test('markdown minutes export contains all sections', () => {
  const r = extractMeeting(SAMPLES[1].transcript, MONDAY, { title: SAMPLES[1].title });
  const md = toMarkdownMinutes(r);
  assert.match(md, /^# Client onboarding call/);
  for (const heading of ['## Summary', '## Decisions', '## Action items', '## Open questions', '## Risks & blockers']) {
    assert.ok(md.includes(heading), heading);
  }
  assert.match(md, /not an LLM/);
  assert.match(md, /- \[ \] \*\*/);
});

test('actions CSV export: header, rows, quoting of commas and quotes', () => {
  const csv = toActionsCsv([
    { task: 'Send "final", signed copy', owner: 'Priya Sharma', dueDate: '2027-01-01', dueLabel: 'by Friday', confidence: 0.9, sourceQuote: 'Priya: I\'ll send it' },
    { task: 'Book room', owner: 'Unassigned', dueDate: null, confidence: 0.65, completed: true },
  ]);
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], 'task,owner,due_date,due_label,status,confidence,source_quote');
  assert.match(lines[1], /"Send ""final"", signed copy",Priya Sharma,2027-01-01,by Friday,open,0\.90/);
  assert.match(lines[2], /Book room,Unassigned,,,complete,0\.65,/);
  assert.equal(csvEscape('plain'), 'plain');
  assert.equal(toActionsCsv([]).trim().split('\n').length, 1);
});

test('follow-up email export: subject, decisions, actions, open items', () => {
  const r = extractMeeting(SAMPLES[2].transcript, MONDAY, { title: SAMPLES[2].title });
  const email = toFollowUpEmail(r);
  assert.match(email, /^Subject: Ops review/);
  assert.match(email, /Hi Arjun, Neha, Imran, Lucy,/);
  assert.match(email, /Decisions:/);
  assert.match(email, /Action items:/);
  assert.match(email, /Still open:/);
  assert.match(email, /\(due /);
});

test('garbage transcript extracts nothing instead of crashing', () => {
  const r = extractMeeting('!!! ??? ### 12345', MONDAY);
  assert.deepEqual(r.counts, { attendees: 0, decisions: 0, actions: 0, questions: 0, risks: 0 });
  const empty = extractMeeting('', MONDAY);
  assert.equal(empty.actions.length, 0);
  assert.equal(empty.summary.length, 0);
  // Exports still render their empty-state lines.
  assert.match(toMarkdownMinutes(empty), /None recorded/);
});

test('invalid meeting date falls back instead of producing NaN dates', () => {
  const r = extractMeeting('Priya Sharma: I\'ll send it tomorrow.', 'not-a-date');
  assert.match(r.meetingDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(r.actions[0].dueDate, /^\d{4}-\d{2}-\d{2}$/);
});
