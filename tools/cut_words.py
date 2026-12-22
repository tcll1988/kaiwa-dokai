#!/usr/bin/env python3
"""本文の単語のうち、単語ページに録音がないものを、いまある録音から切り出す。

用法: python3 tools/cut_words.py            # tools/word_cuts.tsv を読んで handbook/words/*.mp3 を全部作り直す
      python3 tools/cut_words.py --check    # ファイルの過不足・左右・長さ・音の大きさ・切り口だけ確かめる

word_cuts.tsv は 1 行 1 語（タブ区切り）: 単語 / ピンイン / もとの録音 / 始まり(秒) / 終わり(秒) / 保存名
切り口を直したいときは、その行の秒数を変えて、このツールを動かすだけです。
自分で録音し直したいときは handbook/words/<保存名>.mp3 を差し替え、「もとの録音」を - にしてください（作り直しの対象から外れます）。
必要なもの: ffmpeg（libmp3lame）と numpy。
"""
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from both_ears import ROOT, RATE, decode

LIST = os.path.join(ROOT, 'tools', 'word_cuts.tsv')
OUT = os.path.join(ROOT, 'handbook', 'words')
HEAD, TAIL = 0.06, 0.18        # 前後の無音（秒）
FADE_IN, FADE_OUT = 0.008, 0.03
LEVEL, PEAK = -21.0, -1.5      # 単語ページの録音の真ん中くらいの大きさ / これより大きくしない（dB）


def rows():
    out = []
    for n, line in enumerate(open(LIST, encoding='utf-8'), 1):
        if line.startswith('#') or not line.strip():
            continue
        c = line.rstrip('\n').split('\t')
        assert len(c) == 6, f'word_cuts.tsv {n} 行目: 6 列必要です'
        out.append(dict(zh=c[0], py=c[1], src=c[2], a=float(c[3] or 0), b=float(c[4] or 0), name=c[5]))
    return out


def level(x):
    """声が出ているところの大きさ（dB）"""
    f = x[:len(x) // 441 * 441].reshape(-1, 441)
    return float(np.percentile(10 * np.log10((f ** 2).mean(1) + 1e-12), 90))


def make(r):
    x = decode(os.path.join(ROOT, r['src']))[:, 0]
    y = x[int(r['a'] * RATE):int(r['b'] * RATE)].copy()
    i, o = int(FADE_IN * RATE), int(FADE_OUT * RATE)
    y[:i] *= .5 - .5 * np.cos(np.pi * np.arange(i) / i)
    y[-o:] *= .5 + .5 * np.cos(np.pi * np.arange(o) / o)
    g = min(10 ** ((LEVEL - level(y)) / 20), 10 ** (PEAK / 20) / np.abs(y).max())
    y = np.concatenate([np.zeros(int(HEAD * RATE)), y * g, np.zeros(int(TAIL * RATE))])
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k',
                    '-joint_stereo', '1', '-compression_level', '0', '-write_xing', '0', '-id3v2_version', '0', '-write_id3v1', '0',
                    '-map_metadata', '-1', '-fflags', '+bitexact', '-f', 'mp3', os.path.join(OUT, r['name'] + '.mp3')],
                   input=np.repeat(y[:, None], 2, 1).astype('<f4').tobytes(), check=True)


def check(rs):
    bad = []
    want = {r['name'] + '.mp3' for r in rs}
    have = set(os.listdir(OUT))
    bad += [f'{f}: 一覧にない' for f in sorted(have - want)] + [f'{f}: ファイルがない' for f in sorted(want - have)]
    one = [r for r in {r['name']: r for r in rs}.values() if r['name'] + '.mp3' in have]
    with ThreadPoolExecutor(os.cpu_count()) as ex:
        sound = list(ex.map(lambda r: decode(os.path.join(OUT, r['name'] + '.mp3')), one))
    for r, x in zip(one, sound):
        y = x[:, 0]
        if not np.array_equal(x[:, 0], x[:, 1]):
            bad.append(f"{r['name']}: 左右が違う")
        if r['src'] == '-':
            continue
        if not .3 < len(y) / RATE < 3:
            bad.append(f"{r['name']}: 長さ {len(y) / RATE:.2f} 秒")
        if abs(level(y[int(HEAD * RATE):]) - LEVEL) > 4:
            bad.append(f"{r['name']}: 大きさ {level(y):.1f} dB")
        edge = max(np.abs(y[:int(.03 * RATE)]).max(), np.abs(y[-int(.05 * RATE):]).max())
        if edge > .02:
            bad.append(f"{r['name']}: 切り口に音が残っている {edge:.3f}")
    for b in bad:
        print('NG', b)
    print('NG' if bad else 'OK', len(want), '個の切り出し音声')
    return 1 if bad else 0


if __name__ == '__main__':
    rs = rows()
    if '--check' in sys.argv:
        sys.exit(check(rs))
    os.makedirs(OUT, exist_ok=True)
    with ThreadPoolExecutor(os.cpu_count()) as ex:
        list(ex.map(make, {r['name']: r for r in rs if r['src'] != '-'}.values()))
    sys.exit(check(rs))
