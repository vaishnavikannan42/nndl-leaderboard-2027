"""Scoring logic, kept free of Firebase so it can be tested locally:

    python grading.py predictions.csv test_data.csv
"""
import pandas as pd

REQUIRED = ['superclass_index', 'subclass_index']


def align_predictions(submission: pd.DataFrame, truth: pd.DataFrame):
    """Return [(super, sub), ...] in the same row order as `truth`.

    Raises ValueError with a message meant for the student if the file is unusable.
    """
    submission.columns = [c.strip() for c in submission.columns]
    missing = [c for c in REQUIRED if c not in submission.columns]
    if missing:
        raise ValueError(f'Missing column(s): {", ".join(missing)}. '
                         f'Expected columns: image, superclass_index, subclass_index')
    if len(submission) != len(truth):
        raise ValueError(f'Expected {len(truth)} rows of predictions, got {len(submission)}')

    # Match rows by image name when the file has one, so row order does not matter.
    if 'image' in submission.columns and 'image' in truth.columns:
        if submission['image'].duplicated().any():
            raise ValueError('The image column has duplicate entries')
        sub = submission.set_index('image')
        unknown = set(truth['image']) - set(sub.index)
        if unknown:
            example = sorted(unknown)[0]
            raise ValueError(f'{len(unknown)} test image(s) have no prediction, e.g. {example}')
        sub = sub.loc[truth['image']]
    else:
        sub = submission

    try:
        supers = sub['superclass_index'].astype(int).tolist()
        subs = sub['subclass_index'].astype(int).tolist()
    except (ValueError, TypeError):
        raise ValueError('superclass_index and subclass_index must be whole numbers with no blanks')
    return list(zip(supers, subs))


def evaluate_predictions(preds, ground_truth, novel_superclass, novel_subclass):
    """Six accuracies. A split with no test images scores None (shown as "—").

    seen/unseen superclass: is the true superclass the novel one?
    seen/unseen subclass:   is the true subclass the novel one, or does the
                            image belong to the novel superclass?
    """
    c = dict.fromkeys(['super', 'sub', 'seen_super', 'unseen_super', 'seen_sub', 'unseen_sub'], 0)
    n = dict.fromkeys(c, 0)

    for (super_gt, sub_gt), (super_pred, sub_pred) in zip(ground_truth, preds):
        super_ok = super_pred == super_gt
        sub_ok = sub_pred == sub_gt
        super_split = 'unseen_super' if super_gt == novel_superclass else 'seen_super'
        sub_split = 'unseen_sub' if (super_gt == novel_superclass or sub_gt == novel_subclass) else 'seen_sub'
        for key, ok in (('super', super_ok), (super_split, super_ok),
                        ('sub', sub_ok), (sub_split, sub_ok)):
            n[key] += 1
            c[key] += ok

    def acc(k):
        return c[k] / n[k] if n[k] else None

    return {
        'superAccuracy': acc('super'),
        'seenSuperAccuracy': acc('seen_super'),
        'unseenSuperAccuracy': acc('unseen_super'),
        'subAccuracy': acc('sub'),
        'seenSubAccuracy': acc('seen_sub'),
        'unseenSubAccuracy': acc('unseen_sub'),
    }


if __name__ == '__main__':
    import json
    import os
    import sys

    preds_path, truth_path = sys.argv[1], sys.argv[2]
    truth = pd.read_csv(truth_path)
    try:
        preds = align_predictions(pd.read_csv(preds_path), truth)
    except ValueError as e:
        sys.exit(f'Rejected: {e}')
    print(json.dumps(evaluate_predictions(
        preds,
        list(zip(truth['superclass_index'], truth['subclass_index'])),
        novel_superclass=int(os.environ.get('NOVEL_SUPERCLASS', '3')),
        novel_subclass=int(os.environ.get('NOVEL_SUBCLASS', '89')),
    ), indent=2))
