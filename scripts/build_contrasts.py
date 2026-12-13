"""Reproduce a fixed, outcome-blind contrast and transfer set from four local CSVs."""
import argparse
import csv
import json
import random
from datetime import datetime
from pathlib import Path

from build_pa_markets import KLINE_RAW_DIR, run_causal_pa_engine

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'public' / 'data' / 'v4' / 'contrast.json'
INSTRUMENTS = [('CL_F', 2), ('GER40', 1), ('AUDUSD', 5), ('NKD_F', 0)]
KINDS = ['H2_L2_PB', 'WEDGE_THREE_PUSH', 'BREAKOUT_FT_OK', 'FAILED_BREAKOUT_TRAP']
H, F = 32, 8


def extract(symbol, dp, seed):
    with (Path(KLINE_RAW_DIR) / f'{symbol}_5m.csv').open(encoding='utf-8-sig') as src:
        rows = list(csv.reader(src))[1:]
    b = dict(t=[int(datetime.fromisoformat(row[0]).timestamp()) for row in rows])
    b.update({k: [float(row[j]) for row in rows] for j, k in enumerate('ohlc', 1)})
    t, c = b['t'], b['c']
    assert all(a < z for a, z in zip(t, t[1:]))
    out = run_causal_pa_engine(b, dp, False, 5)
    ema = out['bars']['ema20']
    rng = random.Random(seed)
    def ok(i):
        return (i >= 200 and i + F < len(t) and out['bars']['atr'][i] > 0
                and all(t[j] - t[j-1] == 300 for j in range(i-H+2, i+F+1))
                and sum(b['h'][j] > b['l'][j] for j in range(i-H+1, i+1)) >= 28)

    def clip(i):
        ls = range(i-H+1, i+F+1)
        return dict(symbol=symbol, dp=dp, t=t[i],
                    bars=[[round(b[k][j]*10**dp) for k in 'ohlc'] for j in ls],
                    ema=[round(ema[j]*10**dp, 2) for j in ls])

    train, transfer = [], [[], []]
    used = []
    cut = int(len(t)*.80)
    for batch in range(2):
        lo, hi = (cut, (cut+len(t))//2) if not batch else ((cut+len(t))//2, len(t))
        options = [i for i in range(lo+H-1, hi-F) if ok(i)]
        rng.shuffle(options)
        for i in options:
            if all(abs(i-j) >= H+F for j in used):
                used.append(i)
                transfer[batch].append(clip(i))
                if len(transfer[batch]) == 5:
                    break
        assert len(transfer[batch]) == 5, symbol

    # Prefer distinct direction/EMA histories and positions, even for the same pattern and side.
    options, lookup = {}, {}
    for e in out['events']:
        i = e['confirmIdx']
        if e['kind'] not in KINDS or i+F >= cut or not ok(i):
            continue
        direction = e['side']
        lookup[(i, e['kind'], direction)] = e
        hi, lo = max(b['h'][i-H+1:i+1]), min(b['l'][i-H+1:i+1])
        pos = (c[i]-lo)/(hi-lo)
        alignment = sum(c[j] > ema[j] for j in range(i-23, i+1))/24
        options.setdefault((e['kind'], direction), []).append((i, pos, alignment, i-e['barIdx']))

    for rep in range(5):
        for k, kind in enumerate(KINDS):
            choices = []
            for side in [1, -1]:
                cand = [x for x in options.get((kind, side), []) if all(abs(x[0]-j) >= H+F for j in used)]
                for a in cand:
                    for z in cand:
                        if z[0]-a[0] < H+F:
                            continue
                        contrast = abs(a[1]-z[1])+abs(a[2]-z[2])
                        score = contrast + rng.random()*.08 + (.38 if side == (-1)**(k+rep+seed) else 0)
                        choices.append((score, side, a, z))
            if not choices:
                raise ValueError((symbol, kind, rep))
            _, side, a, z = max(choices)
            used.extend([a[0], z[0]])
            pair = [dict(clip(x[0]), lag=x[3]) for x in (a, z)]
            for item, (i, *_) in zip(pair, [a, z]):
                event = lookup[(i, kind, side)]
                if kind == 'WEDGE_THREE_PUSH':
                    item['points'] = [H+j-i for j in event['auxBars']]
                    extra = range(event['auxBars'][0]-2, i-H+1)
                    if extra:
                        item['lead'] = dict(
                            bars=[[round(b[k][j]*10**dp) for k in 'ohlc'] for j in extra],
                            ema=[round(ema[j]*10**dp, 2) for j in extra],
                            times=[t[j] for j in extra])
                elif kind == 'H2_L2_PB':
                    counts = out['bars']['hCount' if side == 1 else 'lCount']
                    item['points'] = [H+max(j for j in range(i) if counts[j] == 1)-i, H]
                else:
                    item['boundary'] = round(event['auxPrice']*10**dp)
            rng.shuffle(pair)
            train.append(dict(kind=kind, side=side, cases=pair))
    return train, transfer


def generate():
    pairs, transfer = [], [[], []]
    for n, (symbol, dp) in enumerate(INSTRUMENTS):
        group, checks = extract(symbol, dp, 1212+n)
        pairs.extend(group)
        for pool, batch in zip(transfer, checks):
            pool.extend(batch)
    rng = random.Random(32128)
    rng.shuffle(pairs)
    for pool in transfer:
        rng.shuffle(pool)
    items = [x for p in pairs for x in p['cases']] + sum(transfer, [])
    rng.shuffle(items)
    for i, x in enumerate(items):
        x['id'] = f'P{i+1:03d}'
    # Extra structure is for AFTER review. Withhold it until any older overlapping
    # exercise has been answered too. Base 32+8 windows never overlap.
    for x in items:
        if 'lead' in x:
            times = x['lead']['times']
            x['lead']['requires'] = [y['id'] for y in items if y['symbol']==x['symbol']
                                     and any(y['t'] < j <= y['t']+F*300 for j in times)]
    return dict(pairs=pairs, transfer=transfer), items


def packets(items, folder):
    folder.mkdir(exist_ok=True, parents=True)
    for r, key in enumerate('AB'):
        batch = sorted(items, key=lambda x:x['id'])
        random.Random(20261212 + r).shuffle(batch)
        for j in range(3):
            lines = []
            for x in batch[j::3]:
                visible = x['bars'][:H]
                base = min(row[2] for row in visible)
                data = ' '.join(','.join(str(v-base) for v in row) for row in visible)
                lines.append(f"{x['id']} {data}")
            (folder / f'{key}{j+1}.txt').write_text('\n'.join(lines)+'\n', encoding='utf8')


def directed_packets(pairs, folder):
    groups = [[], [], []]
    for pair in pairs:
        kind = pair['kind']
        for x in pair['cases']:
            lead = x.get('lead', {})
            rows = lead.get('bars', []) + x['bars'][:H]
            base = min(row[2] for row in rows)
            times = lead.get('times', []) + list(range(x['t']-(H-1)*300, x['t']+1, 300))
            marks = [i+len(rows)-H for i in x.get('points', [])]
            header = x['id'] + ' '
            if kind in KINDS[2:]:
                header += '突破跟进偏' if kind == KINDS[2] else '假突破偏'
            header += '多' if pair['side'] == 1 else '空'
            if 'boundary' in x:
                header += ' 边界' + str(x['boundary']-base)
            values = [('|' if i and times[i]-times[i-1] > 300 else '') +
                      ('*' if i+1 in marks else '') +
                      ','.join(str(v-base) for v in row) for i, row in enumerate(rows)]
            groups[min(2, KINDS.index(kind))].append(header+' '+' '.join(values))
    for i, lines in enumerate(groups, 1):
        (folder / f'C{i}.txt').write_text('\n'.join(lines)+'\n', encoding='utf8')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--packets', type=Path)
    cli.add_argument('--write', action='store_true')
    args = cli.parse_args()
    deck, items = generate()
    if args.packets:
        packets(items, args.packets)
        directed_packets(deck['pairs'], args.packets)
    if args.write:
        if DEST.exists() and json.loads(DEST.read_text(encoding='utf8')) != deck:
            raise SystemExit('Source deck changed. Version the exercise IDs and renew blind reviews before replacing it.')
        DEST.write_text(json.dumps(deck, separators=(',', ':')) + '\n', encoding='utf8')
    elif not args.packets:
        assert json.loads(DEST.read_text(encoding='utf8')) == deck
    print(len(items), 'verified cases')
