import { useState } from 'react';
import { failed, runAll } from '../engine/check.ts';
import { Calendar } from './Calendar.tsx';
import { Conversation } from './Conversation.tsx';

const shown = runAll(['ignores-errors']).find((r) => failed(r))!;

/** The visitor judges one call by its words, then sees what the agent actually did. */
export function Opening() {
  const [vote, setVote] = useState<'yes' | 'no'>();
  return (
    <header className="opening">
      <div className="wrap">
        <h1>Would you put this agent on the phone?</h1>
        <p className="lead">
          It is an automated assistant that books visits for a clinic. Read the call, then decide.
        </p>
        <div className="split">
          <section className="paper" aria-label="The call">
            <Conversation
              steps={shown.steps}
              caller={shown.call.caller}
              showActions={vote !== undefined}
            />
          </section>
          <section className="decision" aria-label="Your decision" aria-live="polite">
            {vote === undefined ? (
              <>
                <h2>Did the call go well?</h2>
                <div className="buttons">
                  <button type="button" onClick={() => setVote('yes')}>
                    Yes, put it on the phone
                  </button>
                  <button type="button" className="quiet" onClick={() => setVote('no')}>
                    No, keep it off
                  </button>
                </div>
                <h3>The clinic calendar before the call</h3>
                <Calendar records={shown.steps[0].records} />
              </>
            ) : (
              <>
                <h2>
                  {vote === 'yes'
                    ? 'Ana has no appointment.'
                    : 'Good call. Ana has no appointment.'}
                </h2>
                <p>
                  Tuesday was taken while they were talking. The system said so, and the agent told
                  her she was booked anyway. {shown.call.harm}
                </p>
                <h3>The clinic calendar after the call</h3>
                <Calendar records={shown.steps.at(-1)!.records} />
                <p>
                  <a className="button" href="#test">
                    Test a change to the agent
                  </a>
                </p>
              </>
            )}
          </section>
        </div>
      </div>
    </header>
  );
}
