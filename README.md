# AWS Blanket Run

Volunteer relief coordination platform that turns donated **blankets and jackets** into verified, atomic deliveries — showing live stock at every **collection point**, real-time needs at nearby **shelters**, animated time-and-distance fleet routing, live **Open-Meteo** temperature telemetry, and credential-gated **Active Volunteer** switching with a real-time activity feed.

**Live AWS Deployment:** https://amazon-bucket-run.amplify.app

---

## How We Uniquely Use AWS (Amplify · API Gateway · AWS Lambda · Amazon DynamoDB)

```
Next.js App (AWS Amplify)  ──►  API Gateway (HTTP API)  ──►  AWS Lambda  ──►  Amazon DynamoDB
```

| AWS Service | Unique Role in AWS Blanket Run |
| --- | --- |
| **Amazon DynamoDB** | Powers **atomic, zero-double-booking relief logistics** using `TransactWriteItems`, conditional updates (`ConditionExpression`), and optimistic concurrency (`needsVersion`), plus single-table volunteer auth (`PK="VOLUNTEER"`, `SK="EMAIL#<email>"`) and chronological volunteer activity logs (`PK="VOLUNTEER_ACTION"`, `SK="TS#<ISO>#<id>"`). |
| **AWS Lambda** | Serverless compute executing transaction guards, stock deductions, atomic claim race resolution (`HTTP 200` winner vs `HTTP 409 Conflict` loser), salted `crypto.scryptSync` password hashing, and mid-route version checks. |
| **Amazon API Gateway** | Low-latency HTTP API (`https://4ggflvskog.execute-api.ap-south-1.amazonaws.com`) fronting Lambda endpoints with CORS for instant browser-to-cloud state sync. |
| **AWS Amplify** | Continuous Git-triggered builds and global hosting of the Next.js static export (`./dist`) connected directly to API Gateway. |

> **Lambda extension for volunteer accounts & activity stream:** Drop-in handler code lives at [`aws-lambda/volunteers-extension.mjs`](./aws-lambda/volunteers-extension.mjs) for adding `/volunteers`, `/volunteers/register`, `/volunteers/login`, and `/actions` directly onto the existing DynamoDB table and IAM role.

---

## Core Problems Solved

1. **Zero Double-Claimed Pickups (Atomic DynamoDB Locks)**
   - Claims run as conditional updates (`ConditionExpression: "#s = :open"`).
   - First volunteer wins (`HTTP 200`); any concurrent request is atomically blocked (`HTTP 409 Conflict` with `claimedBy`).
   - Built-in **`⚡ Race Test`** fires simultaneous claims from **Riya Sharma** and **Aman Sharma** so judges can watch the atomic lock resolve live.

2. **Stock Never Goes Negative (`TransactWriteItems`)**
   - Creating a delivery bundle deducts `blankets` & `jackets` (`ConditionExpression: "blankets >= :b AND jackets >= :j"`) and inserts the bundle atomically in one transaction.

3. **Mid-Route Shelter Need Changes (Optimistic Concurrency)**
   - Updating a shelter's needs (`PUT /places/{id}/needs`) increments **`needsVersion`**.
   - Active claimed bundles compare `shelterVersionAtClaim` vs. current `needsVersion` and immediately surface **`needsChanged: true`**.
   - Delivery reduces shelter needs without dropping below `0` and calculates leftover surplus in **`extra`** for immediate redirection.

4. **Dynamic `Active Volunteer` Switcher (Read-Only vs. Credential-Gated Edits)**
   - Dynamically renders **Riya Sharma**, **Aman Sharma**, and any newly registered volunteer.
   - Separates `loggedInVolunteer` from `viewedVolunteer`: viewing another volunteer's dashboard enters **Read-Only mode** with a clear banner, and any write triggers a **Volunteer Login Required** modal pre-filled with that volunteer's email.

5. **Live Relief Center Temperature & Time-Distance Route Animation**
   - Fetches real-time weather & road risk via **Open-Meteo** (zero key/quota failure) with animated loading indicators.
   - **Predictions Panel** honors the searched or live GPS location across weather, nearby vulnerable facilities, available relief funds, surge forecasts, and interactive 2D/3D Plotly charts.
   - Active deliveries animate a glowing truck marker smoothly along the OSRM route polyline based on exact elapsed time vs. total travel duration (`progress = clamp(elapsed / duration, 0, 1)`), syncing remaining km, speed, and ETA countdown.

---

## Default Volunteer Accounts

| Volunteer | Email | Password |
| --- | --- | --- |
| **Riya Sharma** | `riya.sharma@amazonrelief.org` | `Volunteer1@2026` |
| **Aman Sharma** | `aman.sharma@amazonrelief.org` | `Volunteer2@2026` |

- New volunteer accounts can register directly from the Sign In page (Org Code: `988573`) and appear dynamically in the **Active Volunteer** bar across both `/dashboard/blanket-run/` and `/dashboard/hub/`.

---

## Local Development & Verification

```bash
npm install
npx tsc --noEmit
npm run build
```

Configure `.env`:

```env
NEXT_PUBLIC_AWS_DB=https://4ggflvskog.execute-api.ap-south-1.amazonaws.com
```
