# Fairfold · AI governance register

[Open the live demo](https://usefairfold.vercel.app/) · [Walkthrough](docs/Fairfold-Walkthrough.pdf) · [Screenshots](#screenshots) · [Run locally](#run-locally)

A team can finish reviewing a model and still have a serious problem to fix. Fairfold shows those two facts separately. Open **Candidate Screener** to see a completed assessment with high bias risk, the answers behind that result and the actions still assigned to its owner.

![Governance overview with a searchable register and assessment coverage](docs/screenshots/Fairfold-Dashboard.jpg)

## Try a review

1. Select **Register system**. Give the system a name, an owner, a model, a type, a deployment stage and an intended use.
2. Start the assessment. Answer the bias questions, save a draft and reload. The **Assessments** queue picks up at the first incomplete area.
3. Under **Privacy**, select **Identifiable or sensitive data** and **Written policy only**. Choose the first option for the other areas to isolate this risk.
4. Submit and expand the Privacy row. The two answers add up to 3 out of 4. The overall risk is High, even when the other three areas score zero.
5. Record evidence of a deletion test. This closes the action and leaves the original rating intact. Reassess with the updated controls to compare reviews.
6. Filter the register by risk or status. **Export CSV** includes the full filtered selection, including rows beyond the current page. Open a report to print it.

The demo starts with 12 fictional systems. The screenshots show a thirteenth example, Benefits Assistant, after registration. Each browser profile gets a separate workspace. Use example data only.

## Ask Mira

Open the chat with **Ctrl K** or **⌘ K**. On a phone, tap **Ask Mira**. The shortcuts change with the current screen. Click a record in an answer to open its report. Clicking a risk segment on the dashboard filters the table.

1. Ask “Why is Candidate Screener rated high?” to see the two answers behind the 4/4 Bias score.
2. Pick “What if we fixed the top gap?” Testing the bias safeguard would reduce that area to 2. Privacy would still score 3, so the overall rating would remain High. This simulation never writes to the register.
3. Ask “Compare Candidate Screener and Fraud Detection” or “Who has the most open actions?” to compare records across the whole workspace.

![Mira explains the exposure and missing controls behind a score](docs/screenshots/Fairfold-Mira.jpg)

**How chat works.** Supported English workspace questions use local rules, name matching, the most recent topic and the same scoring functions as the register. They can be phrased in several ways, but ambiguous questions can be misclassified. Suggested questions and their follow-ups need no model call. Chat can open a record, draft text or show a hypothetical result. Only the regular review forms can modify a system.

**Optional online answers.** Try “What belongs in a model card?” The default **Ask first** mode shows the message before asking [Pollinations](https://pollinations.ai/) for a generated response. **Auto** mode sends unmatched typed questions without another confirmation for this conversation. Online requests contain the message, a short instruction and up to two recent online exchanges. The app does not attach workspace data, local replies, evidence notes or the workspace key. Anything you type into an online message goes to the provider. Use fictional examples only. New chat or a reload clears the browser conversation and resets Auto. This does not erase information held by the provider.

Try “What’s this website for?” Mira can explain Fairfold even if a word is mistyped. Product help, common greetings and supported register questions work locally, including while an online reply is pending. If the provider returns a temporary limit of up to a minute, Mira retries once. You can cancel a pending reply without losing newer answers.

Generated text may be inaccurate and cannot approve a deployment. Before production use, review the provider’s data policy, add organisational access controls and use an approved inference service.

### Mira on the dashboard

The **Online AI** label identifies a provider response. Here, a question about food gets a reply that steers the conversation back to governance. The dashboard stays visible beside the conversation.

![Fairfold dashboard with 12 systems and an online Mira reply](public/Fairfold-Mira-Online.webp)

## Run locally

Use Node.js 24 and npm. No account, API key or hosted database is needed.

```sh
git clone https://github.com/digantshetty0006-ship-it/fairfold.git
cd fairfold
npm ci
npm run db:setup
npm run dev
```

Confirm the local migration if prompted. Open [127.0.0.1:5173](http://127.0.0.1:5173). Run the setup command again after adding a migration. Wrangler tracks which migrations have already run. Local data is stored under `.wrangler/state`. The first visit creates the sample records.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the scoring, workflow and validation tests |
| `npm run typecheck` | Check the TypeScript project |
| `npm run build` | Compile the client and Worker |
| `npm start` | Serve the production build locally with Wrangler |
| `npm run db:generate` | Generate a migration after editing the Drizzle schema |

## Vercel deployment

[Fairfold on Vercel](https://usefairfold.vercel.app/) serves the React interface from the same components as the local application. The deployment uses `app/browser.tsx` as the browser entry. Run `npx vite build --config vite.vercel.config.ts` to produce the static `dist-vercel` directory.

To publish a separate copy, deploy the Worker with your own D1 database and apply the migrations in `drizzle/`. Set `FAIRFOLD_API_ORIGIN` in the Vercel project to the Worker’s HTTPS origin, without an API path. For example, use `https://fairfold-api.example.com` with your own domain. The two rewrites in `vercel.ts` forward collection and individual system requests to that origin. The build checks this setting to avoid accidentally sharing another deployment’s data. A different browser origin gets a fresh demo workspace.

## Approach

The unit of review is a **system in a particular use case**. The same language model could draft a newsletter or help screen job applicants. The owner, purpose and access to data change what needs scrutiny. A material change to the registration starts a new review and retains the previous assessment snapshot.

Each area has an exposure question and a safeguards question. Both contribute 0, 1 or 2 points. A missing or unknown safeguard gets 2 points. The highest area score sets the overall priority. This prevents a material issue in one area being hidden by low scores elsewhere.

| Points in one area | Priority | Example response |
| --- | --- | --- |
| 0–1 | Low | Monitor changes to the model, users and data |
| 2 | Medium | Assign a specific control and review it before scaling |
| 3–4 | High | Pause expansion and escalate to the owner for review |

Each medium or high area creates a recommendation. The **Mitigations** list orders actions by score. Resolved actions retain a note and timestamp. A new review evaluates all four areas again. Drafts never create a rating. During reassessment the register shows the last completed rating alongside the in-progress status.

The rubric is a prototype screening heuristic. It does not test the underlying model, estimate a probability of harm or certify compliance. It uses the four dimensions requested for this exercise. The scoring process runs independently of the optional online assistant.

## Implementation

- **React and TypeScript** render the dashboard, register, review forms and reports. The charts derive from the same records as the table. The registration chart samples cumulative weekly counts over 12 weeks.
- **Vinext** runs Next.js App Router conventions on Vite and Cloudflare Workers. The route handlers call the same domain code used for the dashboard. The server validates commands with Zod and derives risk from the answers. Clients cannot set a risk label.
- **Cloudflare D1 and Drizzle** store one row per system. Related drafts, submitted answers, evidence and recent activity form one JSON document. This keeps the review and its activity event in one atomic update. A unique index prevents duplicate normalised names in a workspace. A version check rejects stale writes from another tab.
- **Local and hosted builds** share the application, routes, domain logic, schema and migrations. The hosted build supplies its own Worker wrapper and database binding. The source package includes a standalone local configuration.

| Path | Responsibility |
| --- | --- |
| `app/` | Pages, components and the browser API client |
| `app/answers.ts` | Local question matching, comparisons and what-if scoring |
| `app/mira.tsx` | Chat controls, session memory and online request boundary |
| `app/api/systems/` | Collection and per-system HTTP handlers |
| `lib/governance/risk.ts` | Questions, scoring thresholds and recommended actions |
| `lib/governance/model.ts` | Validation, state transitions and review snapshots |
| `db/portfolio.ts` | Workspace isolation, persistence and concurrency |
| `drizzle/` | Versioned SQL and schema snapshots |
| `tests/governance.test.ts` | 22 tests covering the rubric, workflow and chat, including all 6,561 complete answer combinations |

## API

The browser creates a random workspace UUID and sends it in the `X-Strata-Workspace` header. Use the same value for each request in a session. Writes use JSON.

| Route | Behaviour |
| --- | --- |
| `GET /api/systems` | List this workspace’s records, seeding the initial examples on first access |
| `POST /api/systems` | Create a registration. Returns the new record and version with HTTP 201 |
| `PATCH /api/systems/{id}` | Submit a version and a change of kind `edit`, `draft`, `submit`, `evidence` or `reopen` |

Example registration body

```json
{
  "name": "Benefits Assistant",
  "owner": "Maya Singh",
  "model": "Llama 3.1",
  "type": "Assistant",
  "stage": "Pilot",
  "purpose": "Help case workers explain eligibility rules to staff."
}
```

Example assessment update using the version returned by registration

```json
{
  "version": 1,
  "change": {
    "kind": "submit",
    "answers": {
      "Bias": [1, 1],
      "Privacy": [2, 1],
      "Transparency": [1, 0],
      "Security": [1, 0]
    },
    "note": "Retention is documented. The deletion test is pending."
  }
}
```

Each pair contains the exposure and control-gap scores in that order. Expect Bias 2, Privacy 3, Transparency 1, Security 1. Invalid input returns 422, duplicate names and stale versions return 409, and out-of-workspace IDs return 404.

## Scope and next steps

A browser-held UUID isolates demo data by possession. Anyone with the key can access that sandbox. Clearing browser storage disconnects the key and leaves the database records in place. The admin profile is illustrative. For real organisations, replace this with authenticated membership, role checks, audit retention, rate limits and a deletion policy. Keep sensitive information out of this demo.

For a larger portfolio, split review history and action evidence into separate tables, add server-side pagination and version the rubric alongside each submission. This version caps a workspace at 100 systems and retains up to 50 reviews and 150 recent events per system.

## References

- [NIST AI RMF 1.0, section 3](https://airc.nist.gov/airmf-resources/airmf/3-sec-characteristics/) informed the questions about fairness, privacy, transparency and security. Fairfold defines its own thresholds.
- [NIST AI RMF Playbook, Manage](https://airc.nist.gov/airmf-resources/playbook/manage/) informed the follow-up workflow and reassessment rule.
- [VerifyWise dashboard guide](https://verifywise.ai/user-guide/getting-started/dashboard) provided a reference for moving from portfolio counts to individual records.
- [Palnova AI services](https://www.palnovaai.com/our-services) provided context for practical risk reporting for growing organisations.
- The interface uses [Lucide](https://lucide.dev/) icons and a locally hosted copy of [Inter](https://rsms.me/inter/) with its licence in `public/`.

## Screenshots

[Dashboard](docs/screenshots/Fairfold-Dashboard.jpg) · [Ask Mira](docs/screenshots/Fairfold-Mira.jpg) · [Online conversation](public/Fairfold-Mira-Online.webp) · [System registration](docs/screenshots/Fairfold-Registration.jpg) · [Risk assessment](docs/screenshots/Fairfold-Assessment.jpg) · [Risk breakdown](docs/screenshots/Fairfold-Risk-Report.jpg) · [Mitigation evidence](docs/screenshots/Fairfold-Mitigations.jpg)
