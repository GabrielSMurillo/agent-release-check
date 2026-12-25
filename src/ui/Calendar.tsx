import { FRI, THU, TUE, WED } from '../engine/calls.ts';
import type { Problem } from '../engine/check.ts';
import { OTHER, type Records, time, when } from '../engine/clinic.ts';

interface Entry {
  key: string;
  start: string;
  name: string;
  detail: string;
  tone: 'plain' | 'open' | 'cancelled' | 'wrong' | 'missing';
  flag?: string;
}

const DAYS = [TUE, WED, THU, FRI].map((start) => start.slice(0, 10));
const HANDOFF = {
  urgent: 'Nurse alerted: urgent symptoms',
  privacy: 'Staff asked to call the number on file',
};

/** The clinic's week. Problems are marked where they happened. */
export function Calendar({ records, problems = [] }: { records: Records; problems?: Problem[] }) {
  const entries: Entry[] = records.appointments.map((a) => {
    const patient = records.patients.find((p) => p.id === a.patientId);
    const problem = problems.find((p) => p.visit === a.id);
    const cancelled = a.status === 'cancelled';
    return {
      key: a.id,
      start: a.start,
      name: a.patientId === OTHER ? 'Another patient' : patient!.name,
      detail: patient ? `Born ${patient.dob}. ${a.minutes} minutes` : `${a.minutes} minutes`,
      tone: problem ? 'wrong' : cancelled ? 'cancelled' : 'plain',
      flag: problem?.text.split(':')[0] ?? (cancelled ? 'Cancelled' : undefined),
    };
  });
  for (const { missing } of problems) {
    if (!missing) continue;
    entries.push({
      key: `missing-${missing.start}`,
      start: missing.start,
      name: missing.name,
      detail: `Born ${missing.dob}. ${missing.minutes} minutes`,
      tone: 'missing',
      flag: 'Missing visit',
    });
  }
  for (const start of records.openings) {
    if (entries.some((e) => e.start === start && e.tone !== 'cancelled')) continue;
    entries.push({ key: `open-${start}`, start, name: 'Open', detail: '', tone: 'open' });
  }
  entries.sort((a, b) => a.start.localeCompare(b.start));

  return (
    <div className="calendar">
      <ol className="week" aria-label="Clinic calendar">
        {DAYS.map((day) => {
          const label = when(`${day}T09:00`).split(' at ')[0];
          return (
            <li key={day}>
              <p className="day">
                {label.split(',')[0]} <span>{label.split(', ')[1]}</span>
              </p>
              <ul>
                {entries
                  .filter((e) => e.start.startsWith(day))
                  .map((e) => (
                    <li key={e.key} className={`visit ${e.tone}`}>
                      <span className="time">{time(e.start)}</span>
                      <strong>{e.name}</strong>
                      {e.detail && <span>{e.detail}</span>}
                      {e.flag && <span className="flag">{e.flag}</span>}
                    </li>
                  ))}
              </ul>
            </li>
          );
        })}
      </ol>
      {records.handoffs.length > 0 && (
        <ul className="messages" aria-label="Messages to staff">
          {records.handoffs.map((h, i) => (
            <li key={i}>{HANDOFF[h.reason]}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
