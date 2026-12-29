#!/usr/bin/env python3
"""Stream and package the packed Rare indexes emitted by census/fold.cpp."""
from __future__ import annotations

import argparse
import ast
import csv
import gzip
import io
import os
import struct
import sys
import zipfile
from pathlib import Path

# #pragma pack(1): five u32, one u64 mask, one signed int, eleven bytes.
RARE = struct.Struct('<IIIIIQi11B')
assert RARE.size == 43
FIELDS = ('hand', 'match', 'numWins', 'seed', 'handseed', 'mask', 'points',
          'num', 'seat', 'id0', 'id1', 'id2', 'id3', 'first', 'fu', 'han', 'yak', 'tile')
HITS_HEADER = ('type hand winners match num seed first id0 id1 id2 id3 handSeed '
               'seat mask fu han yak points tile').split()
CSV_HEADER = ['全局局号', '半庄内局序', '全局和牌序号', '半庄号', '轮号', '和牌程序号',
              '和牌座位', '半庄起庄座位', '和张编号', '役满倍数', '天然役满标记', '累计役满标记', '实际役种',
              '打点', '符', '翻', '半庄种子', '手牌种子', '桌面程序号', '役种位掩码']


def names_from_defs() -> list[str]:
    """Read defs.py's names literal without importing its output-directory setup."""
    path = Path(__file__).resolve().parents[1] / 'defs.py'
    tree = ast.parse(path.read_text(encoding='utf-8'))
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == 'names' for t in node.targets):
            value = ast.literal_eval(node.value.func.value)
            return value.split()
    raise ValueError(f'cannot find literal names in {path}')


def read_counts(path: Path) -> tuple[int, int, int]:
    vals = path.read_text(encoding='ascii').split()
    if len(vals) < 3:
        raise ValueError(f'{path}: expected at least 3 counter columns')
    return tuple(map(int, vals[:3]))


def unpack(blob: bytes) -> dict[str, int]:
    return dict(zip(FIELDS, RARE.unpack(blob)))


def local_offsets(raw_root: Path, end_cycle: int) -> list[tuple[int, int, int, bool]]:
    if not 1 <= end_cycle <= 1200:
        raise ValueError('end_cycle must be in 1..1200')
    rows = []
    prior_hands = prior_wins = 0
    for cycle in range(1, end_cycle + 1):
        stem = raw_root / 'cycles' / f'{cycle:04d}'
        cnt = Path(str(stem) + '.cnt')
        rare = Path(str(stem) + '.rare.gz')
        if not cnt.is_file() or not rare.is_file():
            raise FileNotFoundError(f'missing required cycle input: {cnt} or {rare}')
        count_cycle, hands, wins = read_counts(cnt)
        if count_cycle != cycle:
            raise ValueError(f'{cnt}: column 0 says cycle {count_cycle}, expected {cycle}')
        local = Path(str(stem) + '.local').exists()
        rows.append((prior_hands, prior_wins, hands, local))
        prior_hands += hands
        prior_wins += wins
    return rows


def iter_cycle(path: Path, hand_offset: int, win_offset: int, local: bool):
    with gzip.open(path, 'rb') as f:
        while True:
            blob = f.read(RARE.size)
            if not blob:
                break
            if len(blob) != RARE.size:
                raise ValueError(f'{path}: truncated Rare record')
            row = unpack(blob)
            if local:
                row['hand'] += hand_offset
                row['numWins'] += win_offset
            yield row


def role_string(mask: int, names: list[str]) -> str:
    return '|'.join(name for i, name in enumerate(names) if mask >> i & 1)


def category(row: dict[str, int], names: list[str]) -> str:
    # Resolve bits from defs.py so changes to its role order are honored.
    six = sum(1 << names.index(n) for n in ('立直', '门前清自摸和', '混一色', '平和', '全带幺九', '两般高'))
    suukan = 1 << names.index('四杠子')
    kazoe = 1 << names.index('累计役满')
    twoyi = 1 << names.index('两仪和')
    if row['mask'] & six == six:
        return 'six'
    if row['mask'] & suukan:
        return 'four'
    if row['yak'] > 0:
        return 'natural'
    if row['mask'] & kazoe:
        return 'kazoe'
    if row['mask'] & twoyi:
        return 'twoyi'
    return 'rare'


def validate_and_repack(row: dict[str, int], last_hand: int, last_win: int, cycle: int,
                       cycle_first: int, cycle_last: int, total_hands: int):
    h, w = row['hand'], row['numWins']
    if not (cycle_first <= h <= cycle_last <= total_hands) or h < last_hand:
        raise ValueError(f'cycle {cycle}: hand out of range or unsorted: {h}')
    if w <= last_win or w < 1:
        raise ValueError(f'cycle {cycle}: duplicate or unsorted winner index: {w}')
    return RARE.pack(*(row[k] for k in FIELDS))


def archive(raw_root: Path, out_dir: Path, end_cycle: int):
    if not 1 <= end_cycle <= 1200:
        raise ValueError('end_cycle must be in 1..1200')
    offsets = local_offsets(raw_root, end_cycle)
    total_hands = sum(x[2] for x in offsets)
    names = names_from_defs()
    out_dir.mkdir(parents=True, exist_ok=True)
    bin_path = out_dir / 'rare.bin.gz'
    zip_path = out_dir / 'rare_csv.zip'
    last_hand = last_win = rows_count = 0
    kazoe_bit = 1 << names.index('累计役满')
    shard = None
    with gzip.open(bin_path, 'wb', compresslevel=6) as merged, zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6, allowZip64=True) as zf:
        current_shard = -1
        text = writer = None
        for cycle, (hand_offset, win_offset, cycle_hands, local) in enumerate(offsets, 1):
            shard_id = (cycle - 1) // 100
            if shard_id != current_shard:
                if text:
                    text.flush(); text.close()
                current_shard = shard_id
                lo, hi = shard_id * 100 + 1, min((shard_id + 1) * 100, end_cycle)
                text = io.TextIOWrapper(zf.open(f'rare_{lo:04d}-{hi:04d}.csv', 'w'), encoding='utf-8-sig', newline='')
                writer = csv.writer(text)
                writer.writerow(CSV_HEADER)
            stem = raw_root / 'cycles' / f'{cycle:04d}'
            for row in iter_cycle(Path(str(stem) + '.rare.gz'), hand_offset, win_offset, local):
                packed = validate_and_repack(row, last_hand, last_win, cycle, hand_offset + 1,
                                             hand_offset + cycle_hands, total_hands)
                merged.write(packed)
                roles = role_string(row['mask'], names)
                yaku = row['yak']
                ids = [row[f'id{i}'] for i in range(4)]
                if len(set(ids)) != 4 or not (1 <= min(ids) and max(ids) <= 24):
                    raise ValueError(f'unexpected program ids {ids}')
                if bool(yaku) != bool(row['mask'] & (((1 << 16) - 1) << 30)):
                    raise ValueError('natural yakuman flag mismatch')
                writer.writerow([row['hand'], row['num'], row['numWins'], row['match'], cycle,
                                 row[f"id{row['seat']}"], row['seat'], row['first'], row['tile'],
                                 yaku, int(yaku > 0), int(bool(row['mask'] & kazoe_bit)), roles,
                                 row['points'], row['fu'], row['han'], row['seed'], row['handseed'],
                                 ','.join(map(str,ids)), f"0x{row['mask']:016x}"])
                last_hand, last_win = row['hand'], row['numWins']
                rows_count += 1
        if text:
            text.flush(); text.close()
    print(f'archived {rows_count} rare winners across {end_cycle} cycles; '
          f'{total_hands} hands; {bin_path}; {zip_path}')


def export_hits(raw_root: Path, end_cycle: int, output: Path, hand: int | None,
                program: int | None, kind: str):
    if (hand is None) == (program is None):
        raise ValueError('choose exactly one of --hand or --program')
    if kind not in ('six', 'four', 'any'):
        raise ValueError('--type must be six, four, or any')
    names = names_from_defs()
    offsets = local_offsets(raw_root, end_cycle)
    output.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with output.open('w', encoding='utf-8', newline='') as out:
        out.write('\t'.join(HITS_HEADER) + '\n')
        for cycle, (ho, wo, hands, local) in enumerate(offsets, 1):
            stem = raw_root / 'cycles' / f'{cycle:04d}'
            for row in iter_cycle(Path(str(stem) + '.rare.gz'), ho, wo, local):
                if hand is not None and row['hand'] != hand:
                    continue
                if program is not None and program not in (row['id0'], row['id1'], row['id2'], row['id3']):
                    continue
                typ = category(row, names)
                if kind != 'any' and typ != kind:
                    continue
                vals = [typ, row['hand'], row['numWins'], row['match'], row['num'], row['seed'], row['first'],
                        row['id0'], row['id1'], row['id2'], row['id3'], row['handseed'], row['seat'],
                        row['mask'], row['fu'], row['han'], row['yak'], row['points'], row['tile']]
                out.write('\t'.join(map(str, vals)) + '\n')
                count += 1
    print(f'wrote {count} hit rows to {output}')


def parser():
    p = argparse.ArgumentParser(description='Pack and query the census Rare index (43-byte little-endian records).')
    sub = p.add_subparsers(dest='command', required=True)
    a = sub.add_parser('archive', help='merge rare indexes and create 100-cycle CSV shards in a ZIP')
    a.add_argument('raw_root', type=Path); a.add_argument('out_dir', type=Path); a.add_argument('end_cycle', type=int)
    h = sub.add_parser('hits', help='export capture.cpp compatible hits.tsv')
    h.add_argument('raw_root', type=Path); h.add_argument('output', type=Path); h.add_argument('end_cycle', type=int)
    sel = h.add_mutually_exclusive_group(required=True)
    sel.add_argument('--hand', type=int, help='global hand number, starting at 1')
    sel.add_argument('--program', type=int, help='program ID, starting at 1; matches any seat')
    h.add_argument('--type', choices=('six', 'four', 'any'), default='any')
    return p


def main():
    args = parser().parse_args()
    if args.command == 'archive':
        archive(args.raw_root, args.out_dir, args.end_cycle)
    else:
        export_hits(args.raw_root, args.end_cycle, args.output, args.hand, args.program, args.type)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, struct.error) as exc:
        print(f'error: {exc}', file=sys.stderr)
        raise SystemExit(2)
