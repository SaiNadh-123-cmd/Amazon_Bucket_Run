# AWS Blanket Run

Volunteer coordination platform that turns donated **blankets and jackets** into verified deliveries — showing what every **collection point** has in stock, what nearby **shelters** need, and which pickups **volunteers** have claimed.

**Live AWS Deployment:** https://blanket-run-wn5ei3.amplify.app

---

## Architecture (AWS Only)

This application is powered exclusively by:

- **AWS Amplify** — Hosts and serves the Next.js frontend and SSR API routes
- **AWS Lambda** — Serverless Node.js 22 backend handling all business logic & transactions
- **Amazon DynamoDB** — Two tables (`BlanketRunPlaces` for collection points & shelters, and `BlanketRunBundles` for delivery bundles)

```
Frontend (AWS Amplify)  →  API Gateway (HTTP API)  →  AWS Lambda (index.mjs)  →  Amazon DynamoDB
```

---

## Core Problem Solved: Atomic Stock & Mid-Route Changes

1. **Two volunteers claim the same bundle at the same instant**
   - Claims execute as a **DynamoDB conditional update** (`ConditionExpression: "#s = :open"`).
   - Only the first volunteer succeeds (`HTTP 200`). The second volunteer immediately receives **`HTTP 409 Conflict`** containing `claimedBy` so no pickup is ever double-claimed.
   - Use the built-in **`⚡ Race Test`** button on any open bundle to fire simultaneous claims from **Volunteer 1 (Riya Sharma)** and **Volunteer 2 (Aman Verma)** and verify the atomic lock live.

2. **Stock stays accurate (never goes negative)**
   - Creating a bundle from a collection point uses **DynamoDB `TransactWriteItems`** to deduct `blankets` & `jackets` (`ConditionExpression: "blankets >= :b AND jackets >= :j"`) and insert the bundle atomically in a single transaction.

3. **A shelter's needs change mid-route**
   - Every time a shelter updates its needs (`PUT /places/{id}/needs`), DynamoDB atomically increments **`needsVersion`**.
   - Claimed bundles compare `shelterVersionAtClaim` against the current `needsVersion` and immediately surface **`needsChanged: true`** + `shelterNeedsNow`.
   - On delivery (`POST /bundles/{id}/deliver`), DynamoDB executes an optimistic-locked `TransactWriteItems` (with retry) that reduces shelter needs without dropping below `0` and returns any leftover surplus in **`extra`** so volunteers can redirect items elsewhere.

---

## 2 Volunteer Accounts

| Account | Name | Email | Password |
|---|---|---|---|
| Volunteer 1 | Riya Sharma | `volunteer1@blanketrun.org` | `Volunteer1@2026` |
| Volunteer 2 | Aman Verma | `volunteer2@blanketrun.org` | `Volunteer2@2026` |

> Switch instantly between **Riya Sharma** and **Aman Verma** directly in the top bar of `/dashboard/blanket-run`.

---

## AWS Lambda + DynamoDB API Endpoints

| Action | Method & Path | Payload |
|---|---|---|
| Health Check | `GET /` | — |
| List Collection Points & Shelters | `GET /places` | — |
| Add Collection Point or Shelter | `POST /places` | `{ name, type: "collection" \| "shelter", area, blankets, jackets }` |
| Add Donation Stock | `POST /places/{id}/stock` | `{ blankets, jackets }` |
| Update Shelter Needs Mid-Route | `PUT /places/{id}/needs` | `{ blankets, jackets }` |
| Create Bundle (Atomic Transaction) | `POST /bundles` | `{ fromPlaceId, toShelterId, blankets, jackets }` |
| List Bundles (+ `needsChanged` flag) | `GET /bundles?status=open\|claimed\|delivered` | — |
| Claim / Release / Deliver Bundle | `POST /bundles/{id}/claim` · `/release` · `/deliver` | `{ volunteer }` |

---

## Environment Configuration

Set the following variable in `.env` (and in **AWS Amplify → App settings → Environment variables**):

```env
AWS_DB=https://4ggflvskog.execute-api.ap-south-1.amazonaws.com
```

---

## Run Locally

```bash
npm install
npm run typecheck
npm run build
npm run start
```

Open `http://localhost:3000/dashboard/blanket-run` for instant access to the live AWS Lambda + DynamoDB workspace.
