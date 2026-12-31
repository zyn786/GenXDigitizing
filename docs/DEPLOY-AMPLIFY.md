# Deploying to AWS Amplify Gen 3

Build config lives in `amplify.jsonc`. Env vars and secrets are **not** in that file:
they are set per environment with `aws amplifygen3 var`.

## 0. Prerequisites

- AWS CLI v2 (latest) with `aws amplifygen3`. Profile used here: `genx`.
- **Region: `ap-southeast-2` (Sydney).** Account 269149006088 sits in an AWS
  Organization whose SCP `p-7gvoopjo` denies Amplify, Lambda, EventBridge and
  Scheduler in other regions (us-east-1, us-west-2, eu-west-1 tested). Pass
  `--region ap-southeast-2` on every command. Check with:

  ```bash
  aws amplifygen3 app list --profile genx --region ap-southeast-2
  ```

- App `genxdigitizing` already exists there (created from the console 2026-12-29),
  connected to github.com/zyn786/GenXDigitizing: production tracks `main`, preview
  every other branch, so a push deploys. URLs:
  preview `https://preview-lnbx--genxdigitizing.amplify.app`,
  production `https://genxdigitizing.amplify.app`.

- Next.js must be >= 15.5.15 (adapter requirement). Currently 15.5.31.
- Optional local check of the exact build Amplify runs:

  ```bash
  npx @aws-amplifygen3/adapter-nextjs   # writes .amplify/ (gitignored)
  ```

## 1. Create the app

```bash
aws amplifygen3 app get --app genxdigitizing --profile genx --region ap-southeast-2   # must NOT exist yet
aws amplifygen3 create --name genxdigitizing --profile genx --region ap-southeast-2   # keeps existing amplify.jsonc
```

## 2. Environment variables (preview first)

Plain values:

```bash
for k in NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY NEXT_PUBLIC_APP_URL \
         NEXT_PUBLIC_APP_NAME NEXT_PUBLIC_APP_TAGLINE NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME \
         NEXT_PUBLIC_GA_MEASUREMENT_ID NEXT_PUBLIC_VAPID_PUBLIC_KEY \
         COMPANY_NAME COMPANY_EMAIL COMPANY_WEBSITE RESEND_FROM_EMAIL RESEND_FROM_NAME \
         RESEND_REPLY_TO PAYONEER_ENVIRONMENT PAYONEER_PROGRAM_ID SALES_AGENT_MODEL \
         FOLLOW_UPS_ENABLED WHATSAPP_PHONE_NUMBER_ID WHATSAPP_ADMIN_NUMBER ANTHROPIC_BASE_URL; do
  echo "set $k"   # then: aws amplifygen3 var set $k "<value>" -e preview
done
```

Secrets (pipe on stdin, never on the command line, never `NEXT_PUBLIC_*`):

```bash
printf %s "$VALUE" | aws amplifygen3 var set SUPABASE_SERVICE_ROLE_KEY --secret -e preview
# repeat for: CRON_SECRET RESEND_API_KEY PAYONEER_CLIENT_ID PAYONEER_SECRET_KEY
#   PAYONEER_WEBHOOK_SECRET CLOUDINARY_API_KEY CLOUDINARY_API_SECRET VAPID_PRIVATE_KEY
#   ANTHROPIC_API_KEY META_APP_SECRET META_VERIFY_TOKEN WHATSAPP_ACCESS_TOKEN
#   WHATSAPP_APP_SECRET WHATSAPP_VERIFY_TOKEN
```

Limit: all names + values of one environment together <= 4 KB.

Warnings:

- `var upload` and the console store values as **plain text** unless marked secret
  (`var upload FILE --secrets KEY1,KEY2`). Plain values are readable by anyone who can
  open the console, and `var list` prints them in full.
- Don't upload `VERCEL_OIDC_TOKEN` or any other `VERCEL_*`/`TURBO_*` variable: Vercel-only.
- `.env.vercel-pull` is useless as a source: Vercel masks every value as `[SENSITIVE]`.

`NEXT_PUBLIC_*` values are inlined at build time, so redeploy after changing them.

## 3. Deploy to preview

```bash
aws amplifygen3 deploy --profile genx --region ap-southeast-2      # defaults to the preview environment
```

Take the URL from the command output. Then smoke-test: login for each role, place an order,
invoice PDF, admin email, `/sitemap.xml`, `/robots.txt`.

## 4. Production (only after preview is verified)

Repeat step 2 with `-e production`, then `aws amplifygen3 deploy -e production`.
Optional git auto-deploy: `aws amplifygen3 app edit --git . --git-branch main`.
Then update: Supabase Auth Site URL + redirect URLs, and the webhook URLs in Payoneer,
Meta/WhatsApp and Resend inbound. Remove the Vercel deploy jobs from `.github/workflows/ci.yml`
and `@vercel/analytics` (app/layout.tsx + CSP `va.vercel-scripts.com`) at cutover.

## 5. Cron jobs (vercel.json `crons` are ignored on Amplify)

Each endpoint is a `GET` that requires `Authorization: Bearer $CRON_SECRET` (lib/cron-auth.ts):

| Path                             | Schedule (UTC) |
| -------------------------------- | -------------- |
| `/api/cron/outbox`               | every 5 min    |
| `/api/cron/sla-check`            | every 30 min   |
| `/api/cron/follow-ups`           | hourly at :20  |
| `/api/cron/subscription-renewal` | daily 04:05    |

`.github/workflows/schedule.yml` runs them once the repository secret `CRON_SECRET` is set to the
same value as in Amplify. Turning it on also starts plan renewals, which create real invoices.

Option: EventBridge Scheduler + API destination (connection auth = API key header
`Authorization: Bearer <CRON_SECRET>`), defined in CDK/CloudFormation.
Fallback if Scheduler stays blocked: a GitHub Actions `schedule:` workflow calling the
same URLs with the secret from repository secrets (GitHub cron is best-effort, can lag minutes).

## Platform limits (Gen 3)

- Server function timeout 60 s; middleware 10 s. `maxDuration` exports are ignored.
- Request body 6 MB (Vercel was 4.5 MB). Responses are streamed, no cap.
