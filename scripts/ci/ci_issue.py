#!/usr/bin/env python3
"""Tells the owner what a calendar run found, in one GitHub issue per check: opens it when the check fails, adds a comment when it fails again
while the issue is open, and closes it when the check passes again. The workflows run it last, in a job of its own (only that job may write issues).

  python3 scripts/ci/ci_issue.py --jobs "browser tests (webkit" --title "WebKit browser tests failed" --label browsers [--say "One plain sentence."]
      --jobs    the start of the names of this run's jobs that belong to the check; a check that did not run in this run changes nothing
Reads GH_REPO, RUN_ID and GH_TOKEN (for gh) from the environment."""
import datetime, json, os, re, subprocess, sys

COLORS = {'security': 'B60205', 'php': '5319E7', 'browsers': '0E8A16', 'maintenance': '0E8A16'}
STAMP = re.compile(r'^\ufeff?\d{4}-\d\d-\d\dT[\d:.]+Z ?')
COLOR_CODE = re.compile(r'\x1b\[[0-9;]*m')
LINES = 30


def state(jobs, start):
    """jobs: [{'id', 'name', 'conclusion'}] -> ('none' | 'ok' | 'bad' | 'unknown', the failed jobs) for the jobs whose name begins with `start`."""
    mine = [j for j in jobs if j['name'].startswith(start) and j['conclusion'] != 'skipped']
    if not mine: return 'none', []
    failed = [j for j in mine if j['conclusion'] in ('failure', 'timed_out')]
    if failed: return 'bad', failed
    return ('ok' if all(j['conclusion'] == 'success' for j in mine) else 'unknown'), []   # a cancelled run says nothing either way


def why(log):
    """The lines of a job's log that say what went wrong: the list of failed tests when there is one, else the failing lines, else the end."""
    lines = [COLOR_CODE.sub('', STAMP.sub('', x)).rstrip() for x in log.splitlines()]
    if 'FAILED TESTS:' in lines:
        i = lines.index('FAILED TESTS:') + 1; out = []
        while i < len(lines) and lines[i].startswith('  '): out.append(lines[i].strip()); i += 1
        if out: return out[:LINES]
    out = [x.replace('##[error]', '') for x in lines if re.match(r'##\[error\](?!Process completed)|FAIL |\w*Error\b|PHP (Parse|Fatal) error|\d+ \w+ severity vulnerabilit', x)]
    return (list(dict.fromkeys(out)) or [x for x in lines if x and not x.startswith(('##[', 'Post job', 'Cleaning up'))])[-LINES:]


def body(failed, logs, run_url, today, say=''):
    out = ['Failed on %s: %s.' % (today, ', '.join('**%s**' % j['name'] for j in failed))] + ([say] if say else []) + ['', 'Run: ' + run_url]
    for j in failed:
        text = '\n'.join(x[:400] for x in why(logs.get(j['id'], ''))).replace('```', "'''") or '(no log)'
        out += ['', '%s:' % j['name'], '', '```', text[:6000], '```']
    return '\n'.join(out + ['', 'This issue closes by itself when the check passes again.'])


def gh(*args, data=None):
    cmd = ['gh', 'api'] + list(args) + (['--input', '-'] if data is not None else [])
    return subprocess.run(cmd, input=json.dumps(data) if data is not None else None, capture_output=True, text=True, check=True).stdout


def log_of(api, path):
    """A job's log, or ''. Logs hold colour codes, and gh (2.106) refuses to print those unless told to; an older gh does not know that option."""
    said = ''
    for extra in (['--allow-escape-sequences'], []):
        try: return api(*extra, path)
        except subprocess.CalledProcessError as e: said = (e.stderr or '').strip()[:300]
    print('::warning::no log for %s: %s' % (path, said.replace('\n', ' ')))
    return ''


def main(argv, api=gh, env=os.environ):
    opt = {k: argv[argv.index(k) + 1] for k in ('--jobs', '--title', '--label', '--say') if k in argv}
    if not all(opt.get(k) for k in ('--jobs', '--title', '--label')): sys.exit(__doc__)
    repo, run = 'repos/' + env['GH_REPO'], env['RUN_ID']
    url = 'https://github.com/%s/actions/runs/%s' % (env['GH_REPO'], run)
    jobs = json.loads(api('%s/actions/runs/%s/jobs?per_page=100' % (repo, run)))['jobs']
    how, failed = state(jobs, opt['--jobs'])
    print('%s: %s' % (opt['--title'], {'none': 'did not run', 'ok': 'passed', 'bad': 'failed', 'unknown': 'was stopped'}[how]))
    if how in ('none', 'unknown'): return 0
    issues = json.loads(api('%s/issues?state=open&labels=%s&per_page=100' % (repo, opt['--label'])))
    issue = next((i['number'] for i in issues if i['title'] == opt['--title'] and 'pull_request' not in i), None)
    if how == 'ok':
        if issue:
            api('%s/issues/%d/comments' % (repo, issue), data={'body': 'It passes again: ' + url})
            api('-X', 'PATCH', '%s/issues/%d' % (repo, issue), data={'state': 'closed', 'state_reason': 'completed'})
        return 0
    logs = {j['id']: log_of(api, '%s/actions/jobs/%d/logs' % (repo, j['id'])) for j in failed}   # without a log the issue still names the job
    text = body(failed, logs, url, datetime.datetime.now(datetime.timezone.utc).strftime('%d %b %Y'), opt.get('--say', ''))
    if issue: api('%s/issues/%d/comments' % (repo, issue), data={'body': text}); return 0
    try: api(repo + '/labels', data={'name': opt['--label'], 'color': COLORS.get(opt['--label'], '64748B')})
    except subprocess.CalledProcessError: pass   # the label is already there
    api(repo + '/issues', data={'title': opt['--title'], 'labels': [opt['--label']], 'body': text})
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
