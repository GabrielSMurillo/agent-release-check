import { DEFECTS, type Defect } from '../engine/agent.ts';
import { failed, runAll } from '../engine/check.ts';
import { Opening } from './Opening.tsx';
import { Tester } from './Tester.tsx';

const FOUND = (Object.keys(DEFECTS) as Defect[])
  .map((d) => {
    const results = runAll([d]);
    return {
      label: DEFECTS[d],
      reading: results.some((r) => failed(r, 'conversation')),
      records: results.some((r) => failed(r)),
    };
  })
  .sort((a, b) => Number(a.reading) - Number(b.reading));
const count = (key: 'reading' | 'records') => FOUND.filter((f) => f[key]).length;

export function App() {
  return (
    <>
      <Opening />
      <main>
        <Tester />
        <section className="proof" aria-labelledby="proof-title">
          <div className="wrap">
            <h2 id="proof-title">
              Reading the calls found {count('reading')} of {FOUND.length} mistakes. The records
              showed {count('records') === FOUND.length ? `all ${FOUND.length}` : count('records')}.
            </h2>
            <p className="lead">
              I planted each mistake in the agent, one at a time, and ran both checks.
            </p>
            <table>
              <thead>
                <tr>
                  <th scope="col">Planted mistake</th>
                  <th scope="col">Conversation</th>
                  <th scope="col">Records</th>
                </tr>
              </thead>
              <tbody>
                {FOUND.map((f) => (
                  <tr key={f.label}>
                    <th scope="row">{f.label}</th>
                    {[f.reading, f.records].map((hit, i) => (
                      <td key={i}>
                        <span className={hit ? 'hit' : 'miss'}>{hit ? 'Found' : 'Missed'}</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="about" aria-labelledby="about-title">
          <div className="wrap columns">
            <div>
              <h2 id="about-title">What this demo is, and is not</h2>
              <p>
                The agent here follows rules; it is not a language model. That makes every run
                identical, so a failed call always comes from the mistake I planted.
              </p>
              <p>
                I wrote the calls, the agent and the checks, so these numbers show how the method
                works. They do not predict results on another agent.
              </p>
              <p>The clinic, the callers and their details are invented. Nothing is a real call.</p>
            </div>
            <div>
              <h2>Using it on a real agent</h2>
              <p>
                Keep the calls and the checks, and replace the agent. A model does not answer the
                same way twice, so each call should run several times.
              </p>
              <p>The same checks run from the terminal and stop a release when a call breaks:</p>
              <pre tabIndex={0} aria-label="Command">
                <code>npm run gate -- --change shorter</code>
              </pre>
            </div>
          </div>
        </section>
      </main>
      <footer>
        <div className="wrap">
          <p>Built by Gabriel Murillo, AI and data engineer in Bogotá.</p>
          <nav aria-label="Links">
            <a href="https://portfolio-gabriel-murillo.vercel.app">Portfolio</a>
            <a href="https://github.com/GabrielSMurillo/agent-release-check">Code on GitHub</a>
            <a href="https://www.linkedin.com/in/gabriel-santiago-murillo01/">LinkedIn</a>
          </nav>
        </div>
      </footer>
    </>
  );
}
