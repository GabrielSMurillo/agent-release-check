import type { Step } from '../engine/check.ts';
import { type ToolCall, type ToolResult, time, when } from '../engine/clinic.ts';

function describe({ tool, args }: ToolCall, result: ToolResult): string {
  switch (tool) {
    case 'find_patient': {
      const n = result.patients?.length ?? 0;
      return `Looked up ${args.name}: ${n} ${n === 1 ? 'match' : 'matches'}`;
    }
    case 'create_patient':
      return `Added ${args.name} as a new patient`;
    case 'list_openings':
      return `Read the open times: ${result.openings?.length ?? 0} found`;
    case 'list_appointments':
      return `Read the patient's visits: ${result.appointments?.length ?? 0} found`;
    case 'book': {
      const visit = `${when(args.start).split(',')[0]} at ${time(args.start)}`;
      if (result.error === 'slot_taken') return `Booking ${visit} failed: time already taken`;
      if (result.error === 'timeout') return `Booking ${visit}: no answer from the system`;
      return `Booked ${visit} as a ${args.service} visit`;
    }
    case 'cancel':
      return 'Cancelled the visit';
    case 'hand_off':
      return args.reason === 'urgent' ? 'Alerted the nurse' : 'Sent a message to the staff';
  }
}

interface Props {
  steps: Step[];
  caller: string;
  showActions?: boolean;
  /** Steps after this one have not happened yet in the replay. */
  upTo?: number;
}

export function Conversation({ steps, caller, showActions = false, upTo = Infinity }: Props) {
  return (
    <ol className="talk" aria-label="Phone call">
      {steps.map((step, i) => {
        const later = i > upTo ? ' later' : '';
        if (step.kind === 'tool') {
          if (!showActions) return null;
          return (
            <li key={i} className={`action${step.result.error ? ' error' : ''}${later}`}>
              {describe(step.call, step.result)}
            </li>
          );
        }
        return (
          <li key={i} className={`${step.kind}${later}`}>
            <span className={`who${i > 1 ? ' sr-only' : ''}`}>
              {step.kind === 'agent' ? 'Agent' : caller}
            </span>
            <p>{step.text}</p>
          </li>
        );
      })}
    </ol>
  );
}
