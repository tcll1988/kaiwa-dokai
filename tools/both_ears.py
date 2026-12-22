#!/usr/bin/env python3
"""录音左右不一样时，改成两边一样（左右声道内容完全相同的 mp3）。

用法: python3 tools/both_ears.py kaiwa/15k/homework/kaiwa/sound/*.mp3      # 直接改写这些文件
      python3 tools/both_ears.py --check                                    # 只检查全站，列出两边不一样的录音
需要 ffmpeg（带 libmp3lame）和 numpy。

教材录音是用两支分开的话筒录的，一边清楚一边远。两边直接相加会互相抵消、声音发闷，
所以取说话人离得近的那一边放到两边；一个文件里两个人轮流说话时（练习题的题号和句子），在停顿处换边。
长度和开头位置不变（handbook/text/ 里每个词的秒数不用重新量）。
已经两边一样的文件不动，所以重复运行不会反复压缩。
改完请把 player.js 和 gacha.js 里的 SOUND_VER 换成新的值，避免手机继续播放旧录音。
"""
import glob, os, subprocess, sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RATE, FR = 44100, 441          # 10 ms
DELAY = 1105                   # mp3 编码器固定多出的开头（576+529 个采样）。先去掉，声音的位置就和原来一样


def decode(path):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).reshape(-1, 2).astype(np.float64)


def near_side(x):
    """每 10 ms 用哪一边（0=左 1=右）。换边只在停顿里。"""
    m = len(x) // FR
    e = (x[:m * FR].reshape(m, FR, 2) ** 2).mean(1)
    k = np.ones(5) / 5
    lv = np.stack([10 * np.log10(np.convolve(e[:, c], k, 'same') + 1e-14) for c in (0, 1)], 1)
    top = lv.max(1)
    ref = np.percentile(top, 95)
    talk = top > ref - 28
    d = np.clip(lv[:, 0] - lv[:, 1], -12, 12) * talk * np.clip((top - ref + 28) / 20, 0, 1)
    gain = np.stack([d, -d], 1)
    cost = 90 + 12 * np.clip(top - ref + 40, 0, 30)
    s, back = gain[0].copy(), np.zeros((m, 2), int)
    for i in range(1, m):
        t = s.copy()
        for c in (0, 1):
            stay, change = t[c], t[1 - c] - cost[i]
            back[i, c] = c if stay >= change else 1 - c
            s[c] = max(stay, change) + gain[i, c]
    p = np.zeros(m, int)
    p[-1] = int(s[1] > s[0])
    for i in range(m - 1, 0, -1):
        p[i - 1] = back[i, p[i]]
    for i in np.flatnonzero(np.diff(p)) + 1:      # 移到停顿里最安静的地方
        a = b = i
        while a > 0 and not talk[a - 1] and i - a < 400:
            a -= 1
        while b < m and not talk[b] and b - i < 400:
            b += 1
        if b - a > 5:
            c, v = a + 2 + int(np.argmin(top[a + 2:b - 2])), p[i]
            p[a:c], p[c:b] = 1 - v, v
    return p


def convert(path):
    x = decode(path)
    if np.array_equal(x[:, 0], x[:, 1]):
        return False
    p, n = near_side(x), len(x)
    g = np.full(n, float(p[-1]))
    g[:len(p) * FR] = np.repeat(p, FR)
    if np.diff(p).any():                          # 20 ms 的过渡
        h = np.hanning(884)[1:-1]
        g = np.convolve(np.pad(g, (len(h) // 2, len(h) - 1 - len(h) // 2), 'edge'), h / h.sum(), 'valid')
    y = x[:, 0] * (1 - g) + x[:, 1] * g
    peak = np.abs(y).max()
    if peak > 10 ** (-1 / 20):                    # 留 1 dB，避免破音
        y *= 10 ** (-1 / 20) / peak
    pcm = np.repeat(np.concatenate([y[DELAY:], np.zeros(DELAY)])[:, None], 2, 1).astype('<f4').tobytes()
    tmp = path + '.tmp'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame',
                    '-b:a', '128k', '-joint_stereo', '1', '-compression_level', '0', '-write_xing', '0', '-id3v2_version', '0',
                    '-write_id3v1', '0', '-map_metadata', '-1', '-fflags', '+bitexact', '-f', 'mp3', tmp], input=pcm, check=True)
    b, i = open(tmp, 'rb').read(), 0
    for _ in range(-(-n // 1152)):                # 只留原来长度的帧数
        assert b[i] == 255 and b[i + 2] >> 4 == 9, path
        i += 144 * 128000 // RATE + (b[i + 2] >> 1 & 1)
    open(tmp, 'wb').write(b[:i])
    os.replace(tmp, path)
    return True


def main():
    a = sys.argv[1:]
    if a == ['--check']:
        f = sorted(glob.glob(os.path.join(ROOT, '*', '*', 'homework', '*', 'sound', '*.mp3')))
        bad = [p for p in f if not (lambda x: np.array_equal(x[:, 0], x[:, 1]))(decode(p))]
        for p in bad:
            print('左右不一样:', os.path.relpath(p, ROOT))
        print('OK' if not bad else 'NG', len(f) - len(bad), '/', len(f))
        sys.exit(1 if bad else 0)
    if not a:
        sys.exit(__doc__)
    print('改写', sum(convert(p) for p in a), '/', len(a))


if __name__ == '__main__':
    main()
