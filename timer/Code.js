// Starts the leaderboard grader on GitHub every 5 minutes.
// GitHub's own schedule for frequent jobs is unreliable, so this
// time-driven Apps Script trigger asks GitHub to run it instead.
//
// One-time setup (see README "Reliable 5-minute grading"):
//   1. Project Settings -> Script properties -> add GITHUB_TOKEN
//      (a fine-grained token with only Actions: read and write on this repo).
//   2. Select `setup` in the toolbar and click Run.

var REPO = 'vaishnavikannan42/nndl-leaderboard-2027';
var WORKFLOW = 'grade.yml';

function tick() {
  var token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('Add GITHUB_TOKEN under Project Settings -> Script properties');
  var res = UrlFetchApp.fetch(
    'https://api.github.com/repos/' + REPO + '/actions/workflows/' + WORKFLOW + '/dispatches',
    {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
      payload: JSON.stringify({ ref: 'main' }),
      muteHttpExceptions: true,
    }
  );
  // 204 = run started. Anything else fails loudly, and Apps Script emails you.
  if (res.getResponseCode() !== 204) {
    throw new Error('GitHub said ' + res.getResponseCode() + ': ' + res.getContentText());
  }
}

// Run once by hand: replaces any old trigger with one every 5 minutes, then fires once.
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(5).create();
  tick();
  Logger.log('Trigger created. The grader will now start every 5 minutes.');
}

// Run by hand to stop the timer (e.g. after the competition ends).
function stop() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  Logger.log('Timer stopped.');
}
