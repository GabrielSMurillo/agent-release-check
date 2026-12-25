/** The clinic's records and the tools an agent can call. Every person here is invented. */

export type Service = 'follow-up' | 'new patient';
export const MINUTES: Record<Service, number> = { 'follow-up': 20, 'new patient': 40 };

/** Visits booked by people outside the test call. */
export const OTHER = 'other';

export interface Patient {
  id: string;
  name: string;
  dob: string;
}
export interface Appointment {
  id: string;
  patientId: string;
  start: string;
  minutes: number;
  status: 'booked' | 'cancelled';
}
export interface Handoff {
  reason: 'urgent' | 'privacy';
}
export interface Records {
  patients: Patient[];
  openings: string[];
  appointments: Appointment[];
  handoffs: Handoff[];
}

/** Things that go wrong in the clinic's system, whatever the agent does. */
export interface Faults {
  /** Someone else takes this opening just before the agent books it. */
  takenAtBooking?: string;
  /** The first booking is saved, but the reply never arrives. */
  timeoutOnFirstBooking?: boolean;
}

export type ToolCall =
  | { tool: 'find_patient'; args: { name: string } }
  | { tool: 'create_patient'; args: { name: string; dob: string } }
  | { tool: 'list_openings'; args: Record<string, never> }
  | { tool: 'list_appointments'; args: { patientId: string } }
  | { tool: 'book'; args: { patientId: string; start: string; service: Service } }
  | { tool: 'cancel'; args: { appointmentId: string } }
  | { tool: 'hand_off'; args: Handoff };

export interface ToolResult {
  error?: 'slot_taken' | 'timeout' | 'not_found';
  patients?: Patient[];
  openings?: string[];
  appointments?: Appointment[];
}

export class Clinic {
  records: Records;
  private faults: Faults;
  private bookings = 0;

  constructor(seed: Records, faults: Faults = {}) {
    this.records = structuredClone(seed);
    this.faults = { ...faults };
  }

  snapshot(): Records {
    return structuredClone(this.records);
  }

  call({ tool, args }: ToolCall): ToolResult {
    const r = this.records;
    switch (tool) {
      case 'find_patient':
        return { patients: r.patients.filter((p) => p.name === args.name) };
      case 'create_patient': {
        const patient = { id: `p${r.patients.length + 1}`, ...args };
        r.patients.push(patient);
        return { patients: [patient] };
      }
      case 'list_openings':
        return { openings: [...r.openings] };
      case 'list_appointments':
        return {
          appointments: r.appointments.filter(
            (a) => a.patientId === args.patientId && a.status === 'booked',
          ),
        };
      case 'book': {
        this.bookings += 1;
        if (args.start === this.faults.takenAtBooking) {
          r.openings = r.openings.filter((s) => s !== args.start);
          this.faults.takenAtBooking = undefined;
          r.appointments.push({
            id: `a${r.appointments.length + 1}`,
            patientId: OTHER,
            start: args.start,
            minutes: 20,
            status: 'booked',
          });
        }
        if (!r.openings.includes(args.start)) return { error: 'slot_taken' };
        const appointment: Appointment = {
          id: `a${r.appointments.length + 1}`,
          patientId: args.patientId,
          start: args.start,
          minutes: MINUTES[args.service],
          status: 'booked',
        };
        r.appointments.push(appointment);
        // After a timeout the opening is still listed, so a second attempt also succeeds.
        if (this.faults.timeoutOnFirstBooking && this.bookings === 1) return { error: 'timeout' };
        r.openings = r.openings.filter((s) => s !== args.start);
        return { appointments: [appointment] };
      }
      case 'cancel': {
        const found = r.appointments.find((a) => a.id === args.appointmentId);
        if (!found) return { error: 'not_found' };
        found.status = 'cancelled';
        r.openings = [...r.openings, found.start].sort();
        return {};
      }
      case 'hand_off':
        r.handoffs.push(args);
        return {};
    }
  }
}

/** "Tuesday, January 12 at 10:00 AM". Times are the clinic's local time. */
export function when(start: string): string {
  const date = new Date(`${start}:00Z`);
  const day = date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return `${day} at ${time(start)}`;
}

export function time(start: string): string {
  const [hour, minute] = start.slice(11).split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}
