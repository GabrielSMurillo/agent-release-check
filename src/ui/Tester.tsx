import { useMemo, useState } from 'react';
import { DEFECTS, type Defect } from '../engine/agent.ts';
import { CHANGES } from '../engine/changes.ts';
import { type Mode, type Result, failed, runAll } from '../engine/check.ts';
import { Calendar } from './Calendar.tsx';
import { Conversation } from './Conversation.tsx';

const CUSTOM = 'custom';
const ALL = Object.keys(DEFECTS) as Defect[];

/** The address keeps the change and the call, so a link opens the same view. */
function fromAddress() {
  const params = new URLSearchParams(location.search);
  const id = params.get('change');
  const breaks = (params.get('breaks') ?? '').split(',').filter((d): d is Defect => d in DEFECTS);
  return {
    change: id === CUSTOM || CHANGES.some((c) => c.id === id) ? id! : CHANGES[0].id,
    custom: breaks,
    call: params.get('call'),
  };
}

export function Tester() {
  const [initial] = useState(fromAddress);
  const [change, setChange] = useState(initial.change);
  const [custom, setCustom] = useState<Defect[]>(initial.custom);
  const [mode, setMode] = useState<Mode>('records');
  const [picked, setPicked] = useState(initial.call);

  const breaks = change === CUSTOM ? custom : CHANGES.find((c) => c.id === change)!.breaks;
  const results = useMemo(() => runAll(breaks), [breaks]);
  const bad = results.filter((r) => failed(r, mode));
  const hidden = results.filter((r) => failed(r) && !failed(r, mode)).length;
  const open =
    results.find((r) => r.call.id === picked) ?? results.find((r) => failed(r)) ?? results[0];

  function remember(next: { change: string; custom: Defect[]; call: string | null }) {
    setChange(next.change);
    setCustom(next.custom);
    setPicked(next.call);
    const params = new URLSearchParams({ change: next.change });
    if (next.change === CUSTOM) params.set('breaks', next.custom.join(','));
    if (next.call) params.set('call', next.call);
    history.replaceState(null, '', `?${params}${location.hash}`);
  }

  const calls = (n: number) => `${n} ${n === 1 ? 'call' : 'calls'}`;

  return (
    <section id="test" className="tester" aria-labelledby="test-title">
      <div className="wrap">
        <h2 id="test-title">Test a change before patients meet it</h2>
        <p className="lead">
          Each change sounds reasonable. Pick one and the agent takes {results.length} test calls.
        </p>

        <fieldset className="changes">
          <legend>Change to test</legend>
          {[
            ...CHANGES,
            { id: CUSTOM, title: 'Break it yourself', why: 'Choose the mistakes the agent makes.' },
          ].map((c) => (
            <label key={c.id}>
              <input
                type="radio"
                name="change"
                checked={change === c.id}
                onChange={() => remember({ change: c.id, custom, call: null })}
              />
              <strong>{c.title}</strong>
              <span>{c.why}</span>
            </label>
          ))}
        </fieldset>

        {change === CUSTOM && (
          <fieldset className="defects">
            <legend>Mistakes the agent makes</legend>
            {ALL.map((d) => (
              <label key={d}>
                <input
                  type="checkbox"
                  checked={custom.includes(d)}
                  onChange={() =>
                    remember({
                      change: CUSTOM,
                      custom: custom.includes(d) ? custom.filter((x) => x !== d) : [...custom, d],
                      call: null,
                    })
                  }
                />
                {DEFECTS[d]}
              </label>
            ))}
          </fieldset>
        )}

        <div className={`verdict ${bad.length ? 'stop' : hidden ? 'unsafe' : 'go'}`}>
          <div role="status">
            <h3>{bad.length ? 'Do not release' : 'Ready to release'}</h3>
            <p>
              {bad.length
                ? `${bad.length} of ${results.length} calls went wrong.`
                : `All ${results.length} calls passed.`}
              {hidden > 0 && ` But ${calls(hidden)} went wrong and this check did not see it.`}
            </p>
          </div>
          <fieldset className="mode">
            <legend>What to check</legend>
            {(
              [
                ['records', 'Conversation and records'],
                ['conversation', 'Conversation only'],
              ] as const
            ).map(([id, label]) => (
              <label key={id}>
                <input
                  type="radio"
                  name="mode"
                  checked={mode === id}
                  onChange={() => setMode(id)}
                />
                {label}
              </label>
            ))}
          </fieldset>
        </div>

        <div className="bench">
          <ul className="calls" aria-label="Test calls">
            {results.map((r) => {
              const status = failed(r, mode) ? 'Failed' : failed(r) ? 'Not seen' : 'Passed';
              return (
                <li key={r.call.id}>
                  <button
                    type="button"
                    aria-pressed={r === open}
                    onClick={() => remember({ change, custom, call: r.call.id })}
                  >
                    <span>{r.call.title}</span>
                    <span className={`status ${status.toLowerCase().replace(' ', '-')}`}>
                      {status}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <Inspector key={`${breaks.join()}-${open.call.id}`} result={open} />
        </div>
      </div>
    </section>
  );
}

function Inspector({ result }: { result: Result }) {
  const { call, steps, problems } = result;
  const last = steps.length - 1;
  const [at, setAt] = useState(last);
  return (
    <article className="inspector" aria-labelledby="call-title">
      <h3 id="call-title">{call.title}</h3>
      {problems.length > 0 ? (
        <>
          <p className="harm">{call.harm}</p>
          <ul className="problems">
            {problems.map((p) => (
              <li key={p.text}>{p.text}</li>
            ))}
          </ul>
        </>
      ) : (
        <p>The agent said the right thing, and the records match.</p>
      )}
      <div className="replay">
        <label htmlFor="moment">Replay the call</label>
        <input
          id="moment"
          type="range"
          min={0}
          max={last}
          value={at}
          aria-valuetext={at === last ? 'End of the call' : `Step ${at + 1} of ${steps.length}`}
          onChange={(e) => setAt(Number(e.target.value))}
        />
        <output htmlFor="moment">
          {at === last ? 'End of the call' : `Step ${at + 1} of ${steps.length}`}
        </output>
      </div>
      <div className="evidence">
        <section aria-label="What was said and done">
          <h4>What was said and done</h4>
          <Conversation steps={steps} caller={call.caller} showActions upTo={at} />
        </section>
        <section aria-label="What the clinic has on record">
          <h4>What the clinic has on record</h4>
          <Calendar records={steps[at].records} problems={at === last ? problems : []} />
        </section>
      </div>
    </article>
  );
}
