"""Rebuild teaching excerpts without overwriting the cinema's annotated packages."""
import argparse
import json
from pathlib import Path
from shutil import copyfile, copytree
from tempfile import TemporaryDirectory

import build_pa_markets as markets
import build_v4_interactive_content as content

DATA = Path(__file__).resolve().parents[1] / 'public' / 'data'


def main(write):
    with TemporaryDirectory() as workspace:
        work = Path(workspace)
        markets.OUT_DIR = content.MARKETS_DIR = str(work / 'markets')
        content.CURRICULUM_DIR = str(work / 'curriculum')
        content.V4_DIR = str(work / 'v4')
        copytree(DATA / 'curriculum', content.CURRICULUM_DIR)
        markets.main()
        if len(list((work / 'markets').glob('*.json'))) != 36:
            raise SystemExit('Expected 36 teaching sources. Check rblind and daily CSV inputs.')
        content.MARKET_CACHE.clear()
        content.main()
        paths = [Path('curriculum', f'vol{i}.json') for i in range(1, 7)]
        paths += [Path('v4', name + '.json') for name in ('theaters', 'drills', 'cards')]
        changed = []
        for path in paths:
            old, new = (json.loads((root / path).read_text(encoding='utf8')) for root in (DATA, work))
            if old != new:
                changed.append(path)
            if path.name == 'drills.json':
                old, new = (x['blindDrills'] + x['hunterDrills'] for x in (old, new))
            if [x['id'] for x in old] != [x['id'] for x in new]:
                raise SystemExit(f'{path}: check progress migration before changing IDs')
        if changed and not write:
            raise SystemExit(f'{changed}: outdated excerpts. Run rebuild_lessons.py --write')
        for path in changed:
            copyfile(work / path, DATA / path)
        print('Verified teaching excerpts. Updated', len(changed), 'files.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    main(parser.parse_args().write)
