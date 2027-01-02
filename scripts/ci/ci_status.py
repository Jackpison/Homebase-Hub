#!/usr/bin/env python3
"""Waits for the tests of one commit and says whether every job passed. The release workflow runs it before it builds the zip,
so a release is never built from a commit whose tests failed or never ran.
  python3 scripts/ci/ci_status.py <commit sha> [--wait MINUTES]      (needs gh with GH_TOKEN and GH_REPO, or a logged-in gh)
Exit 0: every job passed (or was not needed). Exit 1: a job failed, the tests never ran, or they still ran when time was up.
Only CI and Code scanning count, and of each the newest run for that commit (1.89.5: before, a failed monthly Firefox or WebKit run
on the same commit stopped a release, or made it wait)."""
import json, subprocess, sys, time

WORKFLOWS = {'ci.yml': 'CI', 'code-scanning.yml': 'Code scanning'}
REQUIRED = 'ci-ok'                                            # CI's last job, after every other one: proof that CI ran to the end
GOOD = ('success', 'skipped', 'neutral')


def decide(jobs):
    """jobs: [{'name', 'status', 'conclusion'}] -> ('ok' | 'wait' | 'fail', message)."""
    # (1.86.16) a job with a result has finished, whatever its status says: GitHub once left a finished job ("changes",
    # success, with its end time) marked in_progress for good, and the 1.86.15 release waited for it until time ran out
    done = lambda r: r['status'] == 'completed' or bool(r['conclusion'])
    bad = [r['name'] for r in jobs if done(r) and r['conclusion'] not in GOOD]
    if bad: return 'fail', 'The tests failed on this commit: ' + ', '.join(sorted(bad))
    if not any(r['name'] == REQUIRED for r in jobs): return 'wait', 'CI has not finished on this commit yet'
    busy = [r['name'] for r in jobs if not done(r)]
    if busy: return 'wait', 'still running: ' + ', '.join(sorted(busy))
    return 'ok', 'every job passed (%d)' % len(jobs)


def newest(runs):
    """The newest of a workflow's runs for the commit: a run started again, or a full run after the push, replaces what came before."""
    return max(runs, key=lambda r: r['id'])['id'] if runs else None


def gh(path):
    return json.loads(subprocess.run(['gh', 'api', 'repos/{owner}/{repo}/actions/' + path], capture_output=True, text=True, check=True).stdout)


def jobs_of(sha, api=gh):
    out = []
    for file, name in WORKFLOWS.items():
        run = newest(api('workflows/%s/runs?head_sha=%s&per_page=50' % (file, sha))['workflow_runs'])
        if run is None: out.append({'name': name, 'status': 'not started', 'conclusion': None}); continue
        out += [{k: j[k] for k in ('name', 'status', 'conclusion')} for j in api('runs/%d/jobs?per_page=100' % run)['jobs']]
    return out


if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    sha = sys.argv[1]
    minutes = float(sys.argv[sys.argv.index('--wait') + 1]) if '--wait' in sys.argv else 20
    end = time.time() + minutes * 60
    while True:
        try: state, msg = decide(jobs_of(sha))
        except subprocess.CalledProcessError as e:   # GitHub did not answer, or does not know the commit: try again until time runs out
            state, msg = 'wait', 'could not read the results (%s)' % (e.stderr or '').strip()[:200]
        print(msg, flush=True)
        if state == 'ok': sys.exit(0)
        if state == 'fail': sys.exit(1)
        if time.time() > end: sys.exit('Gave up after %g minutes: %s' % (minutes, msg))
        time.sleep(30)
