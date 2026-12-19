# MindWell Hub

A student web app for guided self-care and daily reflection, built with Node.js, Express, MySQL and browser JavaScript. Sign in, record a mood, write a journal entry, track daily goals or follow the breathing timer. The dashboard uses the signed-in account's data.

**Use fictional data.** This is an educational prototype. It does not provide medical care, diagnosis, live counselling or emergency monitoring. Reviewed staff can see recent mood notes and screening scores. Journal and self-care entry access through the app is owner-only. Database administrators can read the stored data.

## Run locally

Use Node.js 20 or newer, npm and MySQL 8 or a compatible MariaDB server. Integration checks have been run with Node 24 and MariaDB 11.8. The HTML files depend on server routes. Start Express instead of opening them directly or using a static host.

1. Run `npm ci` and copy `.env.example` to `.env`.
2. As a database administrator, run `mysql -u root -p < "db script.sql"`. The script creates the mindwell_hub database, missing tables and role names. It preserves existing records. For an existing deployment, back up the database first and check that all original tables use the supplied schema and InnoDB.
3. Configure DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD. Use a dedicated account with SELECT, INSERT, UPDATE and DELETE on mindwell_hub only. Set JWT_SECRET to the output of `node -p "require('node:crypto').randomBytes(48).toString('hex')"`. Keep this file private.
4. Run `npm start`, open [localhost:3000](http://localhost:3000) and create a test account. Use `npm run dev` for reloads on server changes.
5. Optional feedback email requires MAIL_USER, a new Gmail app password in MAIL_PASSWORD and a fixed CONTACT_TO inbox. With these unset the form returns an explicit unavailable message.

## What works

| Route | Behaviour |
| --- | --- |
| /registration | User signup, sign-in, server-revocable 12-hour sessions |
| /dashboard | Recent moods, latest screening and shortcuts |
| /mental/mood | Five moods, optional 0–10 score and optional note |
| /mental/assessments | Nine required responses, total and screening range |
| /practice | Five senses, guided thought records, personal steps and reflection history |
| /journal | Add, review or delete your entries |
| /goals | Eight checkboxes per local calendar day |
| /breathing and /sounds | Timed breathing patterns and generated background audio |
| /resources | Links to all tools, reading prompts and practice screens |
| /settings | Browser volume and bounded JSON export |
| /adminDashboard | Recent moods and screening summaries for approved staff |
| /contactUs | Optional project feedback email for signed-in users |

Appointments are tab-local practice plans. Chat is a scripted navigation helper. Support practice is a draft pad. Courses offer writing prompts. No clinician booking, live group, AI chat or clinical service is connected.

## Self-care studio

After a mood entry, try the suggested exercise or open **Self-care** to choose another one. Suggestions use the selected mood only. No notes go to an AI service. Use fictional examples.

- **Five senses** uses a tap counter and accessible skip controls. No descriptions of your surroundings are collected. A stored session represents a check-in, even if you skipped a sense.
- **Thought record** asks about the situation, the initial thought, the evidence on both sides and a more balanced interpretation. The user writes each response.
- **One small step** lets you choose an action, revisit it, mark it done or undo completion. This is independent of the built-in daily checklist.
- **My steps & reflections** summarises paired tension ratings across loaded entries only. Ratings are optional, self-reported and cannot measure treatment effectiveness. Load older records in batches of 50. Deleting an entry removes its associated step. Settings exports the newest 50 practice entries.
- The app keeps exercise drafts in page memory. Leaving discards them. Only the final save writes an entry. Existing mood and journal saves are independent. The app does not encrypt entries separately from the database. Use fictional information only.

Exercise references include [NHS inform grounding](https://www.nhsinform.scot/healthy-living/mental-wellbeing/breathing-and-relaxation-exercises/grounding-exercises/) and [NHS thought records](https://www.nhs.uk/every-mind-matters/mental-wellbeing-tips/self-help-cbt-techniques/thought-record/). The activities are educational adaptations.

## Try the new tools

1. With a fictional account, save a stressed mood and open **My last 7 days**. Each calendar day uses your browser's local time. Repeated scores are averaged. A dash is an unscored day.
2. Open **Five senses**. Tap once per observation. Try **Undo tap**, skip a sense or finish without saving.
3. In a thought record, use the optional examples and review both pieces of evidence before composing your own response. Save a small action.
4. In **My steps & reflections**, filter open steps and mark an action complete. Switch to completed steps to undo it. The summary updates for the selected filter and loaded pages.
5. **Hide writing** hides written material on that screen only. It resets when you leave. In Settings, opt to exclude written text when exporting. The remaining dates, moods and scores can still be sensitive.
6. Open Journal to choose a prompt without replacing your draft. Daily goals also links to the personal planner.

## Access and upgrades

- Rotate any credentials from previous revisions before running the app, including mail, database and JWT secrets. Revoke old mail app passwords. A new commit cannot remove old copies from history.
- Earlier signup screens allowed self-selection of staff roles. Audit existing role assignments. Staff access requires both a database Admin or Therapist role and an operator-reviewed numeric ID in STAFF_USER_IDS. Keep this empty by default. Recheck it after restoring or recreating a database.
- Re-run the schema before deploying this revision to add PracticeEntry alongside HubSession, JournalEntry and DailyGoal. Old tokens stop working. Older records with a missing user_id stay out of individual account histories. Only restore ownership after independently verifying the account. Email reuse makes automatic relinking unsafe.
- Express serves the active pages in public/html through explicit routes, plus public/hub and public/assets. The older standalone layouts, scripts and mock dashboards are retained as design prototypes outside the served paths. Legacy bookmarks such as /dashboard.html and /moodtracking.html redirect to the active pages. Do not publish the entire public directory.
- The browser uses an HttpOnly SameSite cookie. API clients can use the returned bearer token. Write requests must use JSON. Set NODE_ENV=production only with HTTPS. Before handling real personal data, review access, consent, retention, encryption, infrastructure and clinical safety separately.

## Verification

Run `npm test` for checks without a database. For the complete suite, create a separate database named mindwell_test using the same schema. With a test-only database account and a POSIX shell, run

```sh
sed 's/mindwell_hub/mindwell_test/g' "db script.sql" | mysql -u root -p
MINDWELL_TEST_DB=mindwell_test npm test
```

Grant the test account the same four data privileges on mindwell_test. The suite uses unique sample accounts and removes the rows it creates. It checks signup, login, invalid data, owner isolation, score boundaries, role approval, daily rollover and session revocation. The practice suite adds validation, owner-scoped history, pagination, completion and deletion checks. Run `npm audit --omit=dev` to review installed dependencies.

For a browser smoke test, sign up, log in and save a zero score. Reload it, save a journal entry, mark a goal and complete the nine-question screening with fictional answers. Sign out and ensure a second account has its own history.
