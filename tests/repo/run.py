#!/usr/bin/env python3
"""Runs every check of the repository itself (each *_test.py in this folder), several at once, and names the ones that failed.
A new check is picked up by itself: nothing to add in CI, in tests/run_all.py or in AGENTS.md.
  python3 tests/repo/run.py"""
import glob, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'lib'))
import run_parallel   # noqa: E402

names = sorted(os.path.basename(f)[:-3] for f in glob.glob(os.path.join(HERE, '*_test.py')))
names.sort(key=lambda n: n not in ('dead_code_test', 'release_test', 'parallel_test'))   # the slow ones first, so the others fill the gaps
sys.exit(run_parallel.main(['-j', '4'] + ['%s|tests/repo/%s.py' % (n[:-5].replace('_', ' '), n) for n in names]))
