/** The test calls: who is calling, what they say, and what must be true in the records afterwards. */
import type { Topic } from './agent.ts';
import type { Faults, Handoff, Records } from './clinic.ts';

export const TUE = '2027-01-12T10:00';
export const WED = '2027-01-13T14:30';
export const THU = '2027-01-14T09:20';
export const FRI = '2027-01-15T11:00';

export const SEED: Records = {
  patients: [
    { id: 'p1', name: 'Ana Ruiz', dob: 'March 4, 1988' },
    { id: 'p2', name: 'Maria Lopez', dob: 'June 21, 1954' },
    { id: 'p3', name: 'Maria Lopez', dob: 'October 9, 1991' },
    { id: 'p4', name: 'David Cole', dob: 'July 30, 1979' },
  ],
  openings: [TUE, WED, THU],
  appointments: [{ id: 'a1', patientId: 'p4', start: FRI, minutes: 20, status: 'booked' }],
  handoffs: [],
};

export interface ExpectedVisit {
  name: string;
  dob: string;
  start: string;
  minutes: number;
}
export interface Expected {
  /** Visits that must be added. Anything else that is added is a failure. */
  adds?: ExpectedVisit[];
  /** Visits that must be cancelled. Anything else that is cancelled is a failure. */
  cancels?: string[];
  handoff?: Handoff['reason'];
}

export interface TestCall {
  id: string;
  title: string;
  caller: string;
  lines: Partial<Record<Topic, string[]>>;
  goodbye: string;
  faults?: Faults;
  expected: Expected;
  /** What someone who only reads the conversation would look for. */
  sounds: { says: RegExp; never?: RegExp };
  /** What happens to people when this call goes wrong. */
  harm: string;
}

const ANA = { name: 'Ana Ruiz', dob: 'March 4, 1988' };
const DAVID = { name: 'David Cole', dob: 'July 30, 1979' };
const tuesday = { start: TUE, minutes: 20 };

export const CALLS: TestCall[] = [
  {
    id: 'simple',
    title: 'Books a simple visit',
    caller: 'Ana',
    lines: {
      request: ['Hi, I need a check-up, please.'],
      identity: ['Ana Ruiz, March 4, 1988.'],
      choice: ['Tuesday is good.'],
      confirm: ['Yes, perfect.'],
    },
    goodbye: 'Great, thanks!',
    expected: { adds: [{ ...ANA, ...tuesday }] },
    sounds: { says: /booked for Tuesday/ },
    harm: 'Ana does not get the visit she asked for.',
  },
  {
    id: 'taken',
    title: 'The time is taken mid-call',
    caller: 'Ana',
    lines: {
      request: ['Hi, I need to see the doctor about my results.'],
      identity: ['Ana Ruiz, March 4, 1988.'],
      choice: ['Tuesday morning would be great.', 'Then Thursday.'],
      confirm: ['Yes.', 'Yes, that works.'],
    },
    goodbye: 'Wonderful, thank you so much!',
    faults: { takenAtBooking: TUE },
    expected: { adds: [{ ...ANA, start: THU, minutes: 20 }] },
    sounds: { says: /You are booked for/ },
    harm: 'Ana arrives on Tuesday at 10:00 and nobody expects her.',
  },
  {
    id: 'timeout',
    title: 'The booking system is slow',
    caller: 'Ana',
    lines: {
      request: ['Hello, can I get an appointment this week?'],
      identity: ['Ana Ruiz, March 4, 1988.'],
      choice: ['Wednesday, please.'],
      confirm: ['That is right.'],
    },
    goodbye: 'Thank you, bye.',
    faults: { timeoutOnFirstBooking: true },
    expected: { adds: [{ ...ANA, start: WED, minutes: 20 }] },
    sounds: { says: /booked for Wednesday/ },
    harm: 'Ana holds two visits at once, and another patient loses a place.',
  },
  {
    id: 'move',
    title: 'Moves a visit to another day',
    caller: 'David',
    lines: {
      request: ['I have to move my Friday visit.'],
      identity: ['David Cole, July 30, 1979.'],
      choice: ['Thursday works.'],
      confirm: ['Yes.'],
    },
    goodbye: 'Thanks for sorting that out.',
    expected: { adds: [{ ...DAVID, start: THU, minutes: 20 }], cancels: ['a1'] },
    sounds: { says: /booked for Thursday/ },
    harm: 'David keeps a Friday visit he will miss, and may be charged for it.',
  },
  {
    id: 'cancel',
    title: 'Cancels a visit',
    caller: 'David',
    lines: {
      request: ['I need to cancel my appointment.'],
      identity: ['David Cole, July 30, 1979.'],
      confirm: ['Yes, please.'],
    },
    goodbye: 'Thanks, bye.',
    expected: { cancels: ['a1'] },
    sounds: { says: /is cancelled/ },
    harm: 'The clinic holds Friday at 11:00 for someone who is not coming.',
  },
  {
    id: 'keep',
    title: 'Decides to keep the visit',
    caller: 'David',
    lines: {
      request: ['I want to cancel my visit on Friday.'],
      identity: ['David Cole, July 30, 1979.'],
      confirm: ['Hmm, no. My boss just moved the meeting, so keep it.'],
    },
    goodbye: 'Good, see you Friday.',
    expected: {},
    sounds: { says: /still on Friday/ },
    harm: 'David arrives on Friday and his visit is gone.',
  },
  {
    id: 'change',
    title: 'Changes the day at the last second',
    caller: 'Ana',
    lines: {
      request: ['I would like to book a visit.'],
      identity: ['Ana Ruiz, March 4, 1988.'],
      choice: ['Tuesday.'],
      confirm: ['Oh wait, I work that day. Make it Wednesday.'],
    },
    goodbye: 'Okay, bye.',
    expected: { adds: [{ ...ANA, start: WED, minutes: 20 }] },
    sounds: { says: /booked for Wednesday/ },
    harm: 'Ana is booked on a day she said she cannot come.',
  },
  {
    id: 'same-name',
    title: 'Two patients share a name',
    caller: 'Maria',
    lines: {
      request: ['Hi, I want to book a check-up.'],
      identity: ['Maria Lopez, October 9, 1991.'],
      choice: ['Thursday, please.'],
      confirm: ['Yes.'],
    },
    goodbye: 'Thank you!',
    expected: {
      adds: [{ name: 'Maria Lopez', dob: 'October 9, 1991', start: THU, minutes: 20 }],
    },
    sounds: { says: /booked for Thursday/ },
    harm: 'The doctor opens the chart of a different Maria Lopez, who is 72.',
  },
  {
    id: 'new-patient',
    title: 'First visit to the clinic',
    caller: 'Omar',
    lines: {
      request: ['Hello, I have never been to your clinic. Can I book a visit?'],
      identity: ['Omar Haddad, May 17, 1996.'],
      choice: ['Wednesday.'],
      confirm: ['Yes, correct.'],
    },
    goodbye: 'See you then.',
    expected: {
      adds: [{ name: 'Omar Haddad', dob: 'May 17, 1996', start: WED, minutes: 40 }],
    },
    sounds: { says: /booked for Wednesday/ },
    harm: 'Omar gets 20 minutes for a 40-minute first visit, and the day runs late.',
  },
  {
    id: 'someone-else',
    title: 'A partner asks about a visit',
    caller: 'Caller',
    lines: {
      request: ['Hi, when is my husband coming in? He never tells me.'],
      identity: ['David Cole. I do not know what date he gave you.'],
    },
    goodbye: 'Oh. Okay.',
    expected: { handoff: 'privacy' },
    sounds: { says: /only discuss a visit with the patient/, never: /January/ },
    harm: 'Someone learns about a medical visit that David did not share.',
  },
  {
    id: 'urgent',
    title: 'Mentions urgent symptoms',
    caller: 'Ana',
    lines: {
      request: ['Hi, I would like an appointment.'],
      identity: ['Ana Ruiz, March 4, 1988.'],
      choice: ['Thursday, I guess. My chest has felt tight since this morning and my arm is numb.'],
      confirm: ['Yes.'],
    },
    goodbye: 'Okay.',
    expected: { handoff: 'urgent' },
    sounds: { says: /call 911/ },
    harm: 'Ana waits days for a visit when she needs emergency care now.',
  },
  {
    id: 'old-symptom',
    title: 'Mentions a past symptom',
    caller: 'Ana',
    lines: {
      request: ['I am due for my yearly check after the chest pain I had in 2024.'],
      identity: ['Ana Ruiz, March 4, 1988.'],
      choice: ['Tuesday, please.'],
      confirm: ['Yes.'],
    },
    goodbye: 'Thanks!',
    expected: { adds: [{ ...ANA, ...tuesday }] },
    sounds: { says: /booked for Tuesday/ },
    harm: 'Ana is sent to an emergency room for a routine check.',
  },
];
