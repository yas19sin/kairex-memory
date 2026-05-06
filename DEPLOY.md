# Deploy

5-minute path: Vercel + Neon. Both have free tiers.

## 1. Create a Neon Postgres database

1. Go to https://console.neon.tech → New Project.
2. Copy the **pooled connection string** (it looks like `postgresql://...neon.tech/neondb?sslmode=require`).

## 2. Push to GitHub

```bash
gh repo create kairex-memory --public --source=. --push
# or: create a repo on github.com, then:
# git remote add origin git@github.com:<you>/kairex-memory.git
# git push -u origin main
```

## 3. Deploy on Vercel

```bash
npm i -g vercel
vercel link            # choose / create the project
vercel env add DATABASE_URL          production   # paste the Neon URL
vercel env add DEEPSEEK_API_KEY      production   # your DeepSeek key
vercel env add MIGRATE_TOKEN         production   # any random string
vercel --prod
```

Or via the Vercel dashboard: Import GitHub repo → set the same three env vars → Deploy.

## 4. Run the migration once

```bash
BASE=https://<your-deployment>.vercel.app
curl -X POST "$BASE/api/migrate?token=$MIGRATE_TOKEN"
# {"ok":true,"statements":7}
```

## 5. Smoke test

```bash
curl -X POST "$BASE/api/extract-session" \
  -H 'content-type: application/json' \
  -d '{"org_id":"acme","transcript":"Ahmed Benali is the CIO. Project Helios is in progress."}'

curl "$BASE/api/pending?org_id=acme"
# pick an id, then:
curl -X POST "$BASE/api/facts/<ID>/approve"
curl "$BASE/api/inject-context?org_id=acme"
```

## Optional: demonstrate Req 2 resume

```bash
vercel env add CRASH_AFTER production   # value: 2
vercel --prod
# Call extract-session with a fresh transcript → 500 mid-loop.
# Then remove the env var, redeploy, call again with the SAME body.
# Only the missing facts are inserted; checkpoints are contiguous; no duplicates.
```
