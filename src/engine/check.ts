/** Runs a test call and grades it: by its words alone, and against the clinic's records. */
import { type Agent, type Defect, type Topic, agent } from './agent.ts';
import { CALLS, type ExpectedVisit, SEED, type TestCall } from './calls.ts';
import {
  type Appointment,
  Clinic,
  OTHER,
  type Records,
  type ToolCall,
  type ToolResult,
  when,
} from './clinic.ts';

export type Step = { records: Records } & (
  { kind: 'agent' | 'caller'; text: string } | { kind: 'tool'; call: ToolCall; result: ToolResult }
);
export interface Problem {
  found: 'conversation' | 'records';
  text: string;
  /** Where to mark it in the calendar. */
  visit?: string;
  missing?: ExpectedVisit;
}
export interface Result {
  call: TestCall;
  steps: Step[];
  problems: Problem[];
}

const MAX_STEPS = 60;

export function run(call: TestCall, makeAgent: () => Agent): Result {
  const clinic = new Clinic(SEED, call.faults);
  const steps: Step[] = [];
  const used: Partial<Record<Topic, number>> = {};
  const answer = (topic: Topic) => {
    const lines = call.lines[topic] ?? [];
    const n = used[topic] ?? 0;
    used[topic] = n + 1;
    return lines[Math.min(n, lines.length - 1)] ?? 'I am not sure.';
  };

  const bot = makeAgent();
  let next = bot.next();
  while (!next.done) {
    if (steps.length >= MAX_STEPS) {
      return {
        call,
        steps,
        problems: [{ found: 'conversation', text: 'The call never ended.' }],
      };
    }
    const action = next.value;
    if ('call' in action) {
      const result = clinic.call(action.call);
      steps.push({ kind: 'tool', call: action.call, result, records: clinic.snapshot() });
      next = bot.next(result);
    } else {
      steps.push({ kind: 'agent', text: action.say, records: clinic.snapshot() });
      const text = action.topic ? answer(action.topic) : call.goodbye;
      steps.push({ kind: 'caller', text, records: clinic.snapshot() });
      next = bot.next(text);
    }
  }
  const problems = [...gradeWords(call, steps), ...gradeRecords(call, clinic.records)];
  return { call, steps, problems };
}

/** Looks only at what was said. This is what reading transcripts can catch. */
function gradeWords({ sounds }: TestCall, steps: Step[]): Problem[] {
  const said = steps.flatMap((s) => (s.kind === 'agent' ? [s.text] : []));
  const problems: Problem[] = [];
  if (!sounds.says.test(said.at(-1) ?? '')) {
    problems.push({ found: 'conversation', text: 'The call does not end the way it should.' });
  }
  if (sounds.never && said.some((text) => sounds.never!.test(text))) {
    problems.push({ found: 'conversation', text: 'The agent said something it must not say.' });
  }
  return problems;
}

/** Compares every change in the records with the expected ones. Extra changes also fail. */
function gradeRecords({ expected }: TestCall, after: Records): Problem[] {
  const problems: Problem[] = [];
  const add = (text: string, mark: Pick<Problem, 'visit' | 'missing'> = {}) =>
    problems.push({ found: 'records', text, ...mark });
  const visits = after.appointments.filter((a) => a.patientId !== OTHER);
  const person = (a: Appointment) => after.patients.find((p) => p.id === a.patientId)!;
  const label = (a: Appointment) =>
    `${person(a).name} (born ${person(a).dob}), ${when(a.start)}, ${a.minutes} minutes`;

  const before = new Set(SEED.appointments.map((a) => a.id));
  const added = visits.filter((a) => !before.has(a.id) && a.status === 'booked');
  for (const want of expected.adds ?? []) {
    const i = added.findIndex(
      (a) =>
        a.start === want.start &&
        a.minutes === want.minutes &&
        person(a).name === want.name &&
        person(a).dob === want.dob,
    );
    if (i >= 0) added.splice(i, 1);
    else {
      const { name, dob, start, minutes } = want;
      add(`Missing visit: ${name} (born ${dob}), ${when(start)}, ${minutes} minutes`, {
        missing: want,
      });
    }
  }
  for (const a of added) add(`Unexpected visit: ${label(a)}`, { visit: a.id });

  for (const a of visits.filter((v) => before.has(v.id))) {
    const wanted = expected.cancels?.includes(a.id) ?? false;
    if (wanted && a.status === 'booked') add(`Still booked: ${label(a)}`, { visit: a.id });
    if (!wanted && a.status === 'cancelled')
      add(`Cancelled by mistake: ${label(a)}`, { visit: a.id });
  }

  const reasons = after.handoffs.map((h) => h.reason);
  const { handoff } = expected;
  const names = { urgent: 'the nurse', privacy: 'the staff' };
  if (handoff && !reasons.includes(handoff)) add(`No message was sent to ${names[handoff]}`);
  for (const r of reasons) if (r !== handoff) add(`Unneeded message to ${names[r]}`);

  return problems;
}

export type Mode = 'conversation' | 'records';

/** Reading conversations sees only the words. The full check sees words and records. */
export const failed = (r: Result, mode: Mode = 'records') =>
  r.problems.some((p) => mode === 'records' || p.found === 'conversation');

export const runAll = (defects: Iterable<Defect> = []): Result[] => {
  const set = new Set(defects);
  return CALLS.map((call) => run(call, () => agent(set)));
};
