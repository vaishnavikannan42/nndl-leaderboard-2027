# NNDL Competition Leaderboard

Leaderboard site for COMS 4995 Neural Networks and Deep Learning (Columbia). Students sign in with a Columbia or Barnard Google account and upload a predictions CSV. A grader scores it against hidden test labels.

**The ranking is public to the class.** Any signed-in Columbia/Barnard account sees the Leaderboard tab (team, model, description, scores). Who submitted each entry (email) is visible only to accounts on the staff list. Each team gets 10 graded submissions in total (`MAX_PER_TEAM`, set to 10 on Dec 14).

Based on the Spring 2025 version by Akshay Manglik (github.com/AkshayM21/nndl-competition-leaderboard). This version runs entirely on **free tiers**: Firebase's Spark plan plus GitHub Actions, with no card on file.

## How it works

```
student's browser ──CSV──▶ Realtime Database: pending/<uid>/<id>
                                   │
GitHub Actions (every ~5–15 min) ──┤ grader/grade_pending.py
   reads hidden/test_labels        │ scores it with grader/grading.py
                                   ▼
          submissions/<id>  (scores; any signed-in Columbia/Barnard user)
          status/<uid>/<id> ("Received" or the rejection reason; only that student)
```

| Database path | Who can read | Who can write |
|---|---|---|
| `submissions` (scores) | signed-in Columbia/Barnard users | grader only |
| `pending/<uid>` | that student | that student, new entries only, checked shape and size |
| `status/<uid>` | that student | grader only |
| `hidden/submitters` (who sent each entry) | staff only | grader only |
| `hidden/test_labels` | nobody (grader and console only) | you (via `firebase` CLI) |
| `staff/<email>` | that person (so the site knows to show the leaderboard) | you (via `firebase` CLI or console) |

The site is hosted on Firebase Hosting at `https://nndl-leaderboard-2027.web.app`.

## Setup

Done already for `nndl-leaderboard-2027`:
- Firebase project created, with Google sign-in on and the Realtime Database created.
- `.env` filled in.

To redo this for another project, see "Starting from scratch" below.

### 1. Deploy the site and rules (from this folder)
```bash
npm ci
npm run build
firebase deploy --only hosting,database
```

### 2. Upload the hidden labels
```bash
scripts/upload_labels.sh path/to/test_data.csv
```
They're stored at `hidden/test_labels`, which no student can read. Never commit the file; `.gitignore` excludes it.

### 3. Give the grader a key
In the Firebase console, go to **⚙️ Project settings → Service accounts → Generate new private key**. This downloads a JSON file. Keep it secret, and delete the local copy once it's in GitHub.

### 4. Put the code on GitHub
Create a repo and push this folder.
This repo is **public**, so Actions minutes are unlimited. The code holds no secrets: the labels live in Firebase, and the key in GitHub secrets. If it's ever made private, it gets only 2,000 free minutes a month, so change the schedule in `.github/workflows/grade.yml` to every 30 minutes.

In the repo, go to **Settings → Secrets and variables → Actions**:

| Kind | Name | Value |
|---|---|---|
| Secret | `FIREBASE_SERVICE_ACCOUNT` | the whole JSON key file from step 3 |
| Variable | `DATABASE_URL` | `https://nndl-leaderboard-2027-default-rtdb.firebaseio.com` |
| Variable | `ADMIN_EMAIL` | your Columbia email |
| Variable | `NOVEL_SUPERCLASS` | `3` (check the handout) |
| Variable | `NOVEL_SUBCLASS` | `87` ("novel" in subclass_mapping.csv) |
| Variable | `MAX_PER_DAY` | optional cap on graded submissions per student per day, e.g. `5` |
| Variable | `MAX_PER_TEAM` | graded submissions per team for the whole competition (default `5`; `0` = no limit). Team names match ignoring case and spaces |

Then go to **Actions → Grade submissions → Run workflow** to check it works ("Nothing to grade." is a success).

**GitHub turns off scheduled jobs in public repos after 60 days without commits.** If grading stops mid-semester, push any small change or click "Enable workflow" in the Actions tab.

### 5. Post a baseline
Sign in with `ADMIN_EMAIL` and submit as team **Baseline**. Nobody else can use that name.

### Reliable 5-minute grading

GitHub's own `*/5` schedule is best-effort and in practice ran about twice a day. So a Google Apps Script time-driven trigger (`timer/Code.js`, project "NNDL leaderboard grader timer" in vk2580's Google account) asks GitHub to start `grade.yml` every 5 minutes. GitHub's schedule stays as a backup.

- It needs a fine-grained GitHub token (only this repo, Actions: read and write) saved as the script property `GITHUB_TOKEN` in the Apps Script project settings. Never commit the token.
- To set up again: `cd timer && clasp push`, then in the editor select `setup` and click Run. To turn it off, run `stop`.
- If grading stops, check the token hasn't expired (renew it on GitHub and paste the new one into the script property), then look at the project's Executions page.

## Submission format
```
image,superclass_index,subclass_index
0.jpg,1,78
1.jpg,1,87
...
```
- Rows are matched by `image`, so order doesn't matter. Without an `image` column, rows must be in test-set order.
- The file must be under 900 KB.
- Wrong row counts, missing images and blank values are rejected. The student sees why under "Your submissions".

To score a file locally exactly as the grader will:
```bash
scripts/check_submission.sh predictions.csv path/to/test_data.csv
```

## Scores
- **Superclass / subclass accuracy**: over all test images.
- **Seen / unseen superclass**: split by whether the true superclass is `NOVEL_SUPERCLASS`.
- **Seen / unseen subclass**: "unseen" means the true subclass is `NOVEL_SUBCLASS`, or the image is in the novel superclass.
- A split with no test images shows **—**.

## Staff tasks
- **Add a TA or professor as staff** (they can then see the leaderboard tab):
  ```bash
  scripts/add_staff.sh ta-uni@columbia.edu
  ```
  Or, in the console, add `staff/<their email with . replaced by ,>` = `true`. To remove someone, delete their entry.
- **Who submitted what:** Firebase console → Realtime Database → `hidden/submitters/<id>` (matches `submissions/<id>`).
- **Remove an entry:** delete `submissions/<id>` in the console.
- **Close the competition:** the `pending` write rule in `database.rules.json` starts with `now < <ms timestamp>` (currently midnight ET, Dec 19 2026); change it and run `firebase deploy --only database`. Update `CLOSES_AT` in `SubmissionForm.js` to match so the site shows the closed notice.

## Starting from scratch (another project)
1. Create a Firebase project, keeping the free Spark plan.
2. Turn on **Authentication → Google**.
3. Create a **Realtime Database** in locked mode.
4. Add a **Web app** and copy its config into `.env` (see `.env.template`).
5. Run `firebase use --add`.
6. Continue from step 1 above.

## Changes from the 2025 version
- **No paid services.** The grader runs in GitHub Actions instead of Cloud Functions, and uploads go to the database instead of Storage.
- **Config, not code:** the project ID, admin email, label IDs and allowed domains.
- **Novel-class IDs are 3 / 87**, matching `superclass_mapping.csv` and `subclass_mapping.csv`. The test labels are the 11,180-row file for the April 2025 `test_images.zip` (a 9,127-row older file does not match).
- **Fairer scoring:** submissions are matched by image name and checked for row count. Before, a short file was silently scored on fewer rows.
- **10 graded submissions per team** (raised from 5 on Dec 14). The ranking is visible to the class; submitter emails are staff-only.
- **Security fixes:** students could previously write scores straight into the database, and could claim the admin email. Student emails are no longer shown publicly.
- **Display fix:** times are shown in New York time. The old code used Anchorage time but labelled it ET.
