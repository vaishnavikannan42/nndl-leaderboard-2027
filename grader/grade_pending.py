"""Grade every waiting submission once, then exit.

Run by .github/workflows/grade.yml every few minutes. Needs:
  FIREBASE_SERVICE_ACCOUNT  service-account key JSON (the text, not a path)
  DATABASE_URL              e.g. https://<project>-default-rtdb.firebaseio.com
Optional:
  ADMIN_EMAIL               the only account that may submit as "Baseline"
  NOVEL_SUPERCLASS          default 3
  NOVEL_SUBCLASS            default 89
  MAX_PER_DAY               graded submissions allowed per student per 24h (0 = no limit)
  MAX_PER_TEAM              graded submissions allowed per team, all competition (default 5, 0 = no limit)

Database layout:
  hidden/test_labels        the test-labels CSV, as one string (nobody else can read it)
  pending/<uid>/<id>        a student's upload, waiting
  status/<uid>/<id>         "received" or "rejected: reason", shown only to that student
  submissions/<id>          leaderboard entry with scores (any signed-in Columbia/Barnard user)
  hidden/submitters/<id>    who sent each leaderboard entry (staff only)
  staff/<email with . as ,> staff who may see scores
"""
import io
import json
import os
import sys
from datetime import datetime, timezone

import pandas as pd

from grading import align_predictions, evaluate_predictions

DAY_MS = 24 * 60 * 60 * 1000


def load_config(env=os.environ):
    return {
        'admin_email': env.get('ADMIN_EMAIL', '').strip().lower(),
        'novel_superclass': int(env.get('NOVEL_SUPERCLASS') or 3),
        'novel_subclass': int(env.get('NOVEL_SUBCLASS') or 89),
        'max_per_day': int(env.get('MAX_PER_DAY') or 0),
        'max_per_team': int(env.get('MAX_PER_TEAM') or 5),
    }


def team_key(name):
    """Team names match ignoring case and extra spaces: "Team A" == "team  a"."""
    return ' '.join((name or '').lower().split())


def grade_all(pending, status, truth, cfg, now_ms):
    """Work out every database change for one grading pass.

    pending: {uid: {id: record}}; status: {uid: {id: result}} (for the daily limit).
    Returns a dict of path -> value for one atomic multi-path update.
    """
    updates = {}
    gt = list(zip(truth['superclass_index'], truth['subclass_index']))

    # Graded submissions so far per team, across every student on the team.
    team_counts = {}
    for subs in (status or {}).values():
        for r in (subs or {}).values():
            if r.get('state') == 'graded':
                k = team_key(r.get('teamName'))
                team_counts[k] = team_counts.get(k, 0) + 1

    # Grade oldest first across all students, so team limits go in submission order.
    queue = sorted(((uid, sid, rec) for uid, subs in (pending or {}).items()
                    for sid, rec in (subs or {}).items()),
                   key=lambda t: t[2].get('submittedAt', 0))
    recent_by_uid = {}

    for uid, sid, rec in queue:
        if uid not in recent_by_uid:
            recent_by_uid[uid] = [r.get('submittedAt', 0) for r in (status or {}).get(uid, {}).values()
                                  if r.get('state') == 'graded' and r.get('submittedAt', 0) > now_ms - DAY_MS]
        recent = recent_by_uid[uid]
        team = team_key(rec.get('teamName'))
        submitted_at = rec.get('submittedAt') or now_ms
        result = {
            'teamName': rec.get('teamName', ''),
            'modelName': rec.get('modelName', ''),
            'submittedAt': submitted_at,
            'gradedAt': now_ms,
        }
        error = None
        email = (rec.get('email') or '').lower()
        if rec.get('teamName', '').strip().lower() == 'baseline' and email != cfg['admin_email']:
            error = 'The team name "Baseline" is reserved for course staff'
        elif cfg['max_per_team'] and team != 'baseline' and team_counts.get(team, 0) >= cfg['max_per_team']:
            error = (f'Team limit reached: each team may have {cfg["max_per_team"]} graded submissions, '
                     f'and team "{rec.get("teamName", "")}" has used them all')
        elif cfg['max_per_day'] and len(recent) >= cfg['max_per_day']:
            error = f'Daily limit reached ({cfg["max_per_day"]} graded submissions per 24 hours). Try again later.'
        else:
            try:
                preds = align_predictions(pd.read_csv(io.StringIO(rec.get('csv', ''))), truth)
            except ValueError as e:
                error = str(e)
            except Exception:
                error = 'Could not read the file as a CSV'

        if error:
            result.update(state='rejected', error=error)
        else:
            metrics = evaluate_predictions(preds, gt, cfg['novel_superclass'], cfg['novel_subclass'])
            result.update(state='graded')
            recent.append(submitted_at)
            team_counts[team] = team_counts.get(team, 0) + 1
            updates[f'submissions/{sid}'] = {
                'teamName': rec.get('teamName', ''),
                'modelName': rec.get('modelName', ''),
                'description': rec.get('description', ''),
                'metrics': metrics,
                'submissionTime': datetime.fromtimestamp(submitted_at / 1000, timezone.utc).isoformat(),
            }
            updates[f'hidden/submitters/{sid}'] = {'uid': uid, 'email': email, 'submittedAt': submitted_at}

        updates[f'status/{uid}/{sid}'] = result
        updates[f'pending/{uid}/{sid}'] = None
    return updates


def main():
    import firebase_admin
    from firebase_admin import credentials, db

    sa = os.environ.get('FIREBASE_SERVICE_ACCOUNT')
    cred = credentials.Certificate(json.loads(sa)) if sa else credentials.ApplicationDefault()
    firebase_admin.initialize_app(cred, {'databaseURL': os.environ['DATABASE_URL']})
    root = db.reference('/')

    pending = db.reference('pending').get(shallow=False)
    if not pending:
        print('Nothing to grade.')
        return

    labels = db.reference('hidden/test_labels').get()
    if not labels:
        sys.exit('No test labels at hidden/test_labels. Run scripts/upload_labels.sh first.')
    truth = pd.read_csv(io.StringIO(labels))
    status = db.reference('status').get() or {}

    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    updates = grade_all(pending, status, truth, load_config(), now_ms)
    if updates:
        root.update(updates)
    graded = sum(1 for k, v in updates.items() if k.startswith('status/') and v['state'] == 'graded')
    rejected = sum(1 for k, v in updates.items() if k.startswith('status/') and v['state'] == 'rejected')
    print(f'Graded {graded}, rejected {rejected}.')


if __name__ == '__main__':
    main()
