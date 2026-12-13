# Pod Ledger

A small shared cEDH pod tracker. Create a pod, share its invite link, save the regular players' deck and profile notes, and log game seating, winner, turns, win type, mulligans, and notes.

## Run on your computer

Requires Node.js 18 or newer.

On Windows, double-click `run-app.cmd`. It starts the server and opens the app in your browser.

```sh
npm install
npm start
```

Open http://localhost:3000. Without `DATABASE_URL`, the server saves data in `work/data.json`.

## Put it online for your pod

The app is set up for a simple hosted arrangement: a Node web service on Render and a PostgreSQL database on Supabase. The database keeps records even when the web service restarts or scales down.

1. Put this folder in a GitHub repository.
2. Create a Supabase project and copy its PostgreSQL connection string from **Project Settings → Database → Connection string**. Use the URI format and the transaction pooler if the direct connection is not reachable from your host. Keep the password in the URI private.
3. In Render, choose **New → Blueprint**, select the GitHub repository, and deploy the included `render.yaml`.
4. When Render asks for `DATABASE_URL`, paste the Supabase connection string. Render installs the PostgreSQL driver and the app creates its small `pod_rooms` table on first use.
5. Open the Render URL, create a pod, and send the generated invite link to your friends.

The service needs outbound PostgreSQL access. If the database requires SSL settings beyond the default, set `PGSSLMODE=disable` only for a trusted private network; otherwise keep SSL enabled.

## Current sharing model

The pod invite code grants access to the whole pod. Everyone in the pod can see and update its roster, player profile fields, and game log. Profiles are currently player cards within the pod; individual accounts, private mulligan notes, and per-player edit permissions are not implemented yet. Do not put sensitive personal information in these shared notes.
