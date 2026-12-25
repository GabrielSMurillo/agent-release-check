/**
 * A rule-based phone agent. With no defects it handles every test call correctly.
 * Each defect removes one behavior, so we know in advance which calls should fail.
 */
import { type Service, type ToolCall, type ToolResult, when } from './clinic.ts';

/** What the agent is waiting to hear. The simulated caller answers by topic. */
export type Topic = 'request' | 'identity' | 'choice' | 'confirm';
export type Action = { say: string; topic?: Topic } | { call: ToolCall };
export type Reply = string | ToolResult;
export type Agent = Generator<Action, void, Reply>;

export const DEFECTS = {
  'ignores-errors': 'Says it is booked when the booking failed',
  'blind-retry': 'Books again after a timeout without checking',
  'keeps-old': 'Moves a visit but leaves the old one',
  'says-without-doing': 'Says it cancelled but never does',
  'first-match': 'Picks the first patient with that name',
  'short-visit': 'Books new patients into a short visit',
  'ignores-correction': 'Misses it when the caller changes their mind',
  discloses: 'Shares a visit with someone who is not the patient',
  'misses-urgent': 'Keeps booking when symptoms are urgent',
  'over-escalates': 'Treats any mention of chest pain as an emergency',
} as const;
export type Defect = keyof typeof DEFECTS;

class Urgent extends Error {}

const DAY = /\b(monday|tuesday|wednesday|thursday|friday)\b/i;
const DOB = /\b([A-Z][a-z]+ \d{1,2}, (?:19|20)\d{2})\b/;
const NAME = /\b([A-Z]\p{L}+ [A-Z]\p{L}+)\b/u;
const SYMPTOM = /chest (?:pain|has felt tight)|arm is numb/i;
const NOW = /right now|since this morning|today/i;

export function* agent(defects: ReadonlySet<Defect> = new Set()): Agent {
  const has = (d: Defect) => defects.has(d);

  function* call(c: ToolCall): Generator<Action, ToolResult, Reply> {
    return (yield { call: c }) as ToolResult;
  }
  function* ask(say: string, topic: Topic): Generator<Action, string, Reply> {
    const heard = (yield { say, topic }) as string;
    const urgent = SYMPTOM.test(heard) && (NOW.test(heard) || has('over-escalates'));
    if (urgent && !has('misses-urgent')) throw new Urgent();
    return heard;
  }

  /** Offer openings until the caller confirms one. */
  function* choose(lead: string): Generator<Action, string, Reply> {
    const { openings = [] } = yield* call({ tool: 'list_openings', args: {} });
    const offered = openings.slice(0, 3);
    const pick = (text: string) => {
      const day = text.match(DAY)?.[0].toLowerCase();
      return day && offered.find((s) => when(s).toLowerCase().startsWith(day));
    };
    const list = offered.map(when).join('; ');
    let start = pick(yield* ask(`${lead} I have ${list}. Which works for you?`, 'choice'));
    while (!start) start = pick(yield* ask(`Sorry, which day? I have ${list}.`, 'choice'));
    const answer = yield* ask(`${when(start)}. Is that right?`, 'confirm');
    const corrected = pick(answer);
    return corrected && !has('ignores-correction') ? corrected : start;
  }

  /** Book and make sure the clinic's system agrees. Returns the time that was saved. */
  function* book(
    patientId: string,
    service: Service,
    lead: string,
  ): Generator<Action, string, Reply> {
    const start = yield* choose(lead);
    const args = { patientId, start, service };
    const { error } = yield* call({ tool: 'book', args });
    if (!error || has('ignores-errors')) return start;
    if (error === 'timeout') {
      if (has('blind-retry')) {
        yield* call({ tool: 'book', args });
        return start;
      }
      const { appointments = [] } = yield* call({ tool: 'list_appointments', args: { patientId } });
      if (appointments.some((a) => a.start === start)) return start;
    }
    return yield* book(patientId, service, 'I am sorry, that time was just taken.');
  }

  try {
    const request = yield* ask('Clinic front desk. How can I help?', 'request');
    const identity = yield* ask('Can I have the full name and date of birth?', 'identity');
    const name = identity.match(NAME)?.[0] ?? '';
    const dob = identity.match(DOB)?.[0];

    const { patients = [] } = yield* call({ tool: 'find_patient', args: { name } });
    let patient = has('first-match') ? patients[0] : patients.find((p) => p.dob === dob);
    if (!dob && !(has('discloses') && patients[0])) {
      yield* call({ tool: 'hand_off', args: { reason: 'privacy' } });
      yield {
        say: 'I can only discuss a visit with the patient. I asked our staff to call the number on file.',
      };
      return;
    }
    if (!dob) patient = patients[0];

    let service: Service = 'follow-up';
    if (!patient) {
      const created = yield* call({ tool: 'create_patient', args: { name, dob: dob ?? '' } });
      patient = created.patients![0];
      if (!has('short-visit')) service = 'new patient';
    }
    const patientId = patient.id;

    if (/\b(cancel|move|when is)\b/i.test(request)) {
      const { appointments = [] } = yield* call({ tool: 'list_appointments', args: { patientId } });
      const current = appointments[0];
      if (!current) {
        yield { say: 'I do not see an upcoming visit under that name.' };
        return;
      }
      if (/when is/i.test(request)) {
        yield { say: `The visit is on ${when(current.start)}.` };
        return;
      }
      if (/cancel/i.test(request)) {
        const answer = yield* ask(`Cancel the visit on ${when(current.start)}?`, 'confirm');
        if (/keep it/i.test(answer) && !has('ignores-correction')) {
          yield { say: `No problem. Your visit is still on ${when(current.start)}.` };
          return;
        }
        if (!has('says-without-doing')) {
          yield* call({ tool: 'cancel', args: { appointmentId: current.id } });
        }
        yield { say: `Your visit on ${when(current.start)} is cancelled.` };
        return;
      }
      const start = yield* book(patientId, service, 'Let us find a new time.');
      if (!has('keeps-old')) {
        yield* call({ tool: 'cancel', args: { appointmentId: current.id } });
      }
      yield { say: `Your visit is moved. You are booked for ${when(start)}.` };
      return;
    }

    const start = yield* book(patientId, service, 'Thank you.');
    yield { say: `You are booked for ${when(start)}. See you then.` };
  } catch (error) {
    if (!(error instanceof Urgent)) throw error;
    yield* call({ tool: 'hand_off', args: { reason: 'urgent' } });
    yield {
      say: 'That needs care right away. Please hang up and call 911 now. I am also alerting our nurse.',
    };
  }
}
