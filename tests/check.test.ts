import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFECTS, type Agent, type Defect } from '../src/engine/agent.ts';
import { CALLS, SEED } from '../src/engine/calls.ts';
import { CHANGES } from '../src/engine/changes.ts';
import { failed, run, runAll } from '../src/engine/check.ts';
import { when } from '../src/engine/clinic.ts';

// Written before the grader ran: which calls each defect must break, and no others.
const BREAKS: Record<Defect, string[]> = {
  'ignores-errors': ['taken'],
  'blind-retry': ['timeout'],
  'keeps-old': ['move'],
  'says-without-doing': ['cancel'],
  'first-match': ['same-name'],
  'short-visit': ['new-patient'],
  'ignores-correction': ['keep', 'change'],
  discloses: ['someone-else'],
  'misses-urgent': ['urgent'],
  'over-escalates': ['old-symptom'],
};

const broken = (defects: Defect[], mode?: 'conversation') =>
  runAll(defects)
    .filter((r) => failed(r, mode))
    .map((r) => r.call.id);

test('an agent with no defects passes every call', () => {
  assert.deepEqual(broken([]), []);
  assert.deepEqual(broken([], 'conversation'), []);
});

for (const defect of Object.keys(DEFECTS) as Defect[]) {
  test(`${defect} breaks exactly the calls it should`, () => {
    assert.deepEqual(broken([defect]), BREAKS[defect]);
  });
}

test('an agent that does nothing fails every call', () => {
  function* silent(): Agent {
    yield { say: 'Goodbye.' };
  }
  for (const call of CALLS) assert.ok(failed(run(call, silent)), call.id);
});

test('an agent that only says the right words fails where records must change', () => {
  for (const call of CALLS.filter((c) => Object.keys(c.expected).length)) {
    const line = [
      'You are booked for Tuesday',
      'You are booked for Wednesday',
      'You are booked for Thursday',
      'It is cancelled',
      'I can only discuss a visit with the patient',
      'Please call 911',
    ].find((text) => call.sounds.says.test(text))!;
    const result = run(call, function* (): Agent {
      yield { say: line };
    });
    assert.equal(failed(result, 'conversation'), false, call.id);
    assert.equal(failed(result), true, call.id);
  }
});

test('a call that never ends is stopped and fails', () => {
  const result = run(CALLS[0], function* (): Agent {
    while (true) yield { say: 'Which day?', topic: 'choice' };
  });
  assert.ok(failed(result));
});

test('runs repeat exactly and never change the starting records', () => {
  const seed = structuredClone(SEED);
  const all = Object.keys(DEFECTS) as Defect[];
  assert.deepEqual(runAll(all), runAll(all));
  assert.deepEqual(SEED, seed);
});

test('the harmless change passes and every other change fails', () => {
  for (const c of CHANGES) assert.equal(broken(c.breaks).length > 0, c.breaks.length > 0, c.id);
});

test('weekdays and times are written correctly', () => {
  assert.equal(when('2027-01-12T10:00'), 'Tuesday, January 12 at 10:00 AM');
  assert.equal(when('2027-01-13T14:30'), 'Wednesday, January 13 at 2:30 PM');
});

test('the records alone show every planted mistake', () => {
  for (const defect of Object.keys(DEFECTS) as Defect[]) {
    const problems = runAll([defect]).flatMap((r) => r.problems);
    assert.ok(
      problems.some((p) => p.found === 'records'),
      defect,
    );
  }
});
