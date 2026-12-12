# TransFlow

TransFlow is a transporter trip and payment ledger with no login or administrator account. It supports multiple supplier profiles, daily trip entry, payment tracking, Excel import/export, and JSON backups.

Anyone who can reach the app can view, change, or delete its data and use its import, export, and backup features. Run it only on a trusted local or private network; do not expose it to the public internet.

## Requirements

- Node.js 20.9 or newer
- npm
- A MongoDB Atlas cluster (or another MongoDB replica set)

## MongoDB Atlas setup

1. Create an Atlas cluster and a database user.
2. In **Network Access**, allow the IP address of the machine that runs TransFlow.
3. Copy the cluster connection string. Replace its username, password, and cluster host as needed; URL-encode special characters in the password.
4. Copy `.env.example` to `.env` and set `DATABASE_URL` to that connection string.
   For hosted deployments, add `DATABASE_URL` (or `MONGODB_URI`) in the hosting provider's environment variables.

TransFlow uses Mongoose schemas and models. MongoDB creates collections and indexes when the app connects. Trip numbering, Excel imports, and backup restoration use transactions, so use Atlas or another MongoDB replica set.

## Run locally

```powershell
npm install
Copy-Item .env.example .env
# Edit .env and paste your MongoDB Atlas connection string
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The workspace opens without sign-in.

No seed or schema push command is needed. Mongoose creates collections and indexes when the app connects. Existing local records are not automatically copied into MongoDB.

## Included workflows

- Create, rename, and delete supplier profiles; each profile owns its own trips and sequence numbers.
- Add trips with date and loading-point defaults, prior-rate suggestions, driver/truck autocomplete, and automatic balance calculation.
- Search and filter trips, edit cells inline, and mark remaining supplier balances paid.
- Import `.xlsx` workbooks using the trip sheet headers and export a profile, filtered range, or all profiles.
- Download and restore a full JSON backup. Restoring replaces the current profiles and trips after confirmation.
- Switch between light and dark themes; layout adapts to phone-sized screens.

## Commands

```powershell
npm run dev
npm run lint
npm run build
```

Keep the Atlas database credentials private, restrict network access to trusted IPs, and configure regular backups before using this for live business records.
