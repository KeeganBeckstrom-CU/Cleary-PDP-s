# 9 AM morning reminder: one-time setup

Everything here is free (GitHub Actions + Supabase free tier). Do this once, in the repo the players actually use.

## 1. Copy these files into the live app repo
- `sw.js` (next to `index Cleary.html`)
- `push/` folder (`send.mjs`, `package.json`, `push_subs.sql`)
- `.github/workflows/morning-reminder.yml`

## 2. Make the table in Supabase
Supabase > SQL Editor > New query > paste `push/push_subs.sql` > Run.

## 3. Add 2 secrets in GitHub
Repo > Settings > Secrets and variables > Actions > New repository secret:

| Name | Value |
|---|---|
| `SUPABASE_SERVICE_KEY` | Supabase > Project Settings > API keys > **service_role / secret** key (never put this in the app) |
| `VAPID_PRIVATE` | the private key Claude gave you in chat (keep it private) |

The Supabase URL and the public VAPID key are already built in.

## 4. Test it
Turn on the reminder from your own phone (Clubhouse > 🔔 Get a 9 AM reminder), then GitHub > Actions > "Morning reminder" > Run workflow. You should get a notification within a few seconds.

## 5. Make it land at 9:00 sharp (do this once)
GitHub's built-in schedule runs hours late, so Supabase starts the job at 8:59 instead.
1. GitHub > your profile picture > Settings > Developer settings > Fine-grained tokens > Generate new token.
   Name it `cleary-reminder`, Expiration: 1 year (or No expiration), Repository access: Only `Cleary-PDP-s`,
   Permissions > Repository > **Actions: Read and write**. Generate and copy it.
2. Supabase > SQL Editor > New query > paste `push/morning_cron.sql`, replace `PASTE_GITHUB_TOKEN_HERE` with the token > Run.
If the token ever expires, make a new one and run:
`select vault.update_secret((select id from vault.secrets where name='gh_dispatch_token'), 'NEW_TOKEN');`

## How it works
- Pitchers tap **🔔 Get a 9 AM reminder** in the Clubhouse. iPhone players must open the app from the Home Screen first (Share > Add to Home Screen); the sheet walks them through it. Opening `…/#remind` opens that sheet directly, handy to text the team.
- Supabase starts the job at 8:59 AM Michigan time every morning, all year (daylight saving handled). The script only sends between 8:55 and 9:59 AM and only once per day, so a late GitHub run can never send at a random time. It goes out as high urgency and stays on the lock screen until tapped; tapping opens Today's Work.
- iPhone's special "Time Sensitive" level is only available to App Store apps, not web apps. High urgency is the strongest a home-screen web app can send.
- GitHub pauses scheduled jobs after 60 days with no commits to the repo; any commit (or re-enabling it in the Actions tab) turns it back on.

## Updates without closing the app
Every build (`./build.sh`) writes `version.json`. When a player comes back to the app, it checks that file and reloads itself if there is a newer version, so they never need to swipe the app closed.

## Monday 8 AM weekly recap + "Same day as you" (Dec 2026)
1. Supabase > SQL Editor > New query > paste `push/recap.sql` > Run. (Uses the GitHub token from step 5, nothing to paste in.)
2. Test it: GitHub > Actions > "Weekly recap" > Run workflow. The recap shows on the coach Home ("📋 Monday recap") and goes to the picked coaches' phones.
- Who gets it: Home > Monday recap > Open > "Who gets the Monday notification". Until someone changes it, Keegan and Marty (by name).
- Each pitcher's app saves his planned days (intensity only) to `day_board`; that powers "Same day as you" on Daily Work and the planned A:C in the recap.
- Planned A:C counts High 85, Moderate 60, Light 35 throws a day (`push/recap_core.mjs`, `PLAN_THROWS`).

## Team calendar tab (Dec 2026)
Schedule > Team calendar shows the full "Cleary Baseball 2026-27'" Google Calendar. One-time setup:
1. GitHub secret `CAL_ICS_URL` = the calendar's **Secret address in iCal format** (Google Calendar > the calendar's settings > Integrate calendar). Never put it in the code: anyone with it can read the calendar.
2. Supabase > SQL Editor > New query > paste `push/calendar_cron.sql` > Run. It starts the sync every 10 minutes.
3. Test it: GitHub > Actions > "Team calendar sync" > Run workflow.
Only titles, times and places are copied, and only signed-in Cleary players and coaches can read them. If a sync fails, the app keeps the last copy.
