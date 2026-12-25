import type { Defect } from './agent.ts';

/** Reasonable-sounding edits to the agent, and the behavior each one quietly removes. */
export interface Change {
  id: string;
  title: string;
  why: string;
  breaks: Defect[];
}

export const CHANGES: Change[] = [
  {
    id: 'shorter',
    title: 'Shorter instructions',
    why: 'Cuts the prompt to lower the cost of each call.',
    breaks: ['ignores-errors', 'first-match'],
  },
  {
    id: 'faster',
    title: 'Faster replies',
    why: 'Answers before the clinic system responds.',
    breaks: ['blind-retry', 'says-without-doing'],
  },
  {
    id: 'friendlier',
    title: 'Friendlier tone',
    why: 'Tells the agent to be warm and always helpful.',
    breaks: ['discloses', 'misses-urgent'],
  },
  {
    id: 'moves',
    title: 'New way to move visits',
    why: 'Reuses the booking steps to move a visit.',
    breaks: ['keeps-old'],
  },
  {
    id: 'greeting',
    title: 'New greeting',
    why: 'Changes only the wording of the first line.',
    breaks: [],
  },
];
