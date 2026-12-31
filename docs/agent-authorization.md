# FinOps House · Agent transaction proposals

**Draft for Ricardo Vano · 31 December 2026**  
Decision requested — Should the first MCP write tool let an agent propose a single manual expense for a household member to review?

## Example

An agent suggests R$ 48,90 for groceries from a local cash account. The household sees a draft. Its budget, balance and spending reports stay unchanged. An authorized member checks the account, date, category, description and amount in FinOps House and clicks **Approve and record**. One expense of −4,890 cents enters the ledger. A retry returns the existing result.

## Why a separate draft?

The [financial model](https://github.com/ricardovano/FinOpsHouse/blob/22479b6f9466e4d1a409168f5b9b754c5cb1e4ab/README.md#financial-model) already counts pending card purchases toward budgets. Using a pending transaction for a suggestion would mix two different decisions. A purchase awaiting settlement has happened. A suggestion may be wrong. Keep proposals in a separate table outside financial queries.

## First iteration

1. **Limit the agent.** Start with a synthetic household and a local test client. Give the client an explicit proposal scope tied to one household and a sponsoring member. Derive identity and household from the authenticated grant. Never give the agent a browser session or accept caller-supplied roles. Read tools require separate permission. Leave bank sync, transfers, payment initiation, edits and deletions outside this experiment.
2. **Validate and store.** Accept an eligible local account, positive integer amount in cents, expense category, calendar date, description and request ID. Reuse the app’s date and amount conventions. Validate household ownership and reject linked accounts. Store an immutable proposal with agent, sponsor, household, creation time and expiry. Enforce uniqueness on household, agent and request ID. An identical retry returns the original draft or result. Reject reuse with changed fields.
3. **Review in FinOps House.** Show the exact saved fields, proposing agent and expiration in the existing Portuguese UI. Only a signed-in household writer may approve or reject. A correction requires a fresh proposal. Expose no approval tool over MCP. Start with a 24-hour lifetime, subject to maintainer preference.
4. **Commit once.** In one database transaction, recheck the active grant, sponsor and reviewer permissions, household, account, category and expiry. Conditionally claim the open proposal and require exactly one matching row. Insert the expense from stored fields, record the human reviewer as creator, link the ledger ID and append the decision event. Roll back together on failure. Notify the UI after commit. Rejection and expiry are terminal.
5. **Keep a short audit record.** Record event time, household, agent, proposal ID, decision, reviewer when present, reason code and resulting ledger ID. Keep secrets, prompts and financial descriptions out of logs. Restrict history to the household. Distinct request IDs can still represent the same purchase. Flag likely matches for review without silently merging them.

## Existing code to reuse

- [Session and role checks](https://github.com/ricardovano/FinOpsHouse/blob/22479b6f9466e4d1a409168f5b9b754c5cb1e4ab/src/lib/auth.ts) allow ADMIN and MEMBER to write. VIEWER stays read-only.
- [Manual transaction creation](https://github.com/ricardovano/FinOpsHouse/blob/22479b6f9466e4d1a409168f5b9b754c5cb1e4ab/src/app/actions/transactions.ts) validates account and category, signs the amount and attributes the entry. Extract shared validation and insertion logic that accepts a transaction-scoped database client. Keep the existing human form behavior intact.
- [Prisma schema](https://github.com/ricardovano/FinOpsHouse/blob/22479b6f9466e4d1a409168f5b9b754c5cb1e4ab/prisma/schema.prisma) uses account and external ID for imports. Keep proposal retries independent of those identifiers.

## Acceptance checks with fictional data

| Scenario | Expected result |
| --- | --- |
| Draft created, declined or expired | No financial totals change |
| Agent or viewer attempts approval | Refused, no ledger entry |
| Account belongs to another household | Refused without disclosing its details |
| Grant revoked or reviewer demoted before approval | Refused at commit time |
| Two reviewers approve simultaneously | One expense and one approval event |
| Audit insertion fails | No expense or consumed approval |
| Client retries after a lost response | Same result, no duplicate expense |

**Open question for Ricardo** — Should any current household writer be able to approve, or only the member who connected the agent? The draft follows existing writer permissions. A first prototype can test this decision locally before selecting an MCP transport or exposing a service.

[Model Context Protocol guidance on human review](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)
