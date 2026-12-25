# Agent Release Check

[![CI](https://github.com/GabrielSMurillo/agent-release-check/actions/workflows/ci.yml/badge.svg)](https://github.com/GabrielSMurillo/agent-release-check/actions/workflows/ci.yml)

**[Open the live demo](https://gabrielsmurillo.github.io/agent-release-check/)**

An AI phone agent can tell a patient "you are booked" when nothing was booked. This project tests a clinic's agent against
the clinic's records, not only its words, and stops a release when a change breaks a call.

> **Everything is invented:** the clinic, the callers and the calls. The demo has no text input and sends nothing.

![A test call where the agent confirmed a visit that was never saved](docs/demo.png)

## Try it

Use the [live demo](https://gabrielsmurillo.github.io/agent-release-check/), or run it with Node 24 or later:

```bash
npm ci
npm run dev
```

1. Read one call and decide if you would put the agent on the phone. Then see the clinic's calendar.
2. Pick a change that sounds reasonable, such as shorter instructions, and see which of the 12 test calls break.
3. Switch the check to **Conversation only**. The same broken change is now ready to release.
4. Choose **Break it yourself** to plant your own mistakes. The address keeps your choice, so you can share it.

## Results

I planted 10 mistakes in the agent, one at a time, and ran both checks (`npm run gate -- --coverage`):

| Planted mistake                                    | Reading the conversation | Checking the records |
| -------------------------------------------------- | ------------------------ | -------------------- |
| Says it is booked when the booking failed          | Missed                   | Found                |
| Books again after a timeout without checking       | Missed                   | Found                |
| Moves a visit but leaves the old one               | Missed                   | Found                |
| Says it cancelled but never does                   | Missed                   | Found                |
| Picks the first patient with that name             | Missed                   | Found                |
| Books new patients into a short visit              | Missed                   | Found                |
| Misses it when the caller changes their mind       | Found                    | Found                |
| Shares a visit with someone who is not the patient | Found                    | Found                |
| Keeps booking when symptoms are urgent             | Found                    | Found                |
| Treats any mention of chest pain as an emergency   | Found                    | Found                |
| **Total**                                          | **4 of 10**              | **10 of 10**         |

The same person wrote the calls, the agent and the checks. The numbers show how the method works; they do not predict
results on another agent. The conversation check is a fixed rule per call, not a person or a language model.

## How it works

```mermaid
flowchart LR
    C[Test call<br/>caller, faults, expected records] --> R[Runner]
    A[Agent] <--> R
    R <--> S[(Clinic records<br/>and tools)]
    R --> W[Check the words]
    S --> D[Compare record changes<br/>with the expected ones]
    W --> G{Release?}
    D --> G
```

- **Exact changes.** Each call lists the records that must change. A missing change fails, and so does an extra one, such as
  a second booking.
- **The system fails too.** In two calls, the time is taken mid-call or the booking is saved but the reply never arrives.
- **Both directions.** One caller has urgent symptoms and one mentions an old one, so an agent that escalates everything
  also fails.
- **The checks are tested.** Each planted mistake must break exactly the calls listed in
  [`tests/check.test.ts`](tests/check.test.ts). A silent agent fails every call, and one that only says the right words
  fails every call that must change a record.
- **One engine.** The browser, the terminal and CI run the same code in [`src/engine`](src/engine).

```bash
npm run gate                      # the current agent: exits with 0
npm run gate -- --change shorter  # a broken change: exits with 1
```

## Limits

- The agent follows rules; it is not a language model. Every run is identical, so a failure always comes from the planted
  mistake.
- A real model answers differently each time. Each call would need several runs and a pass rate, which this does not have yet.
- Callers follow a script by topic. They do not react to unexpected questions.
- It tests text, not voice: no speech recognition, interruptions or delays.
- The "changes" in the demo are examples I linked to planted mistakes. They are not measured effects of editing a prompt.

## Tests

```bash
npm run lint
npm test
npm run build
npm run test:e2e
```

The browser tests cover the demo, accessibility in both themes with axe, and layout from 320 px wide.
