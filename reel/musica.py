"""Genera la música de fondo y los efectos de transición del reel.

Todo es sintetizado (sin muestras externas), así que no hay derechos de autor de terceros.
Uso: python3 musica.py salida_musica.wav salida_efectos.wav
"""
import sys
import wave

import numpy as np

SR = 48000
DUR = 49.5
BPM = 84
BEAT = 60 / BPM
BAR = 4 * BEAT
# Cambios de escena del reel (deben coincidir con SCENES en reel.html)
TRANSICIONES = [5.7, 17.4, 29.5, 40.6]

rng = np.random.default_rng(7)
N = int(SR * DUR)
t_all = np.arange(N) / SR


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


# Progresión luminosa en Do mayor: Cmaj7 – G/B – Am7 – Fmaj9
ACORDES = [
    [48, 55, 59, 64],   # C  G  B  E
    [47, 55, 62, 67],   # B  G  D  G
    [45, 52, 60, 67],   # A  E  C  G
    [41, 53, 57, 64, 67],  # F  F  A  E  G
]
BAJOS = [36, 35, 33, 29]


def fft_filter(x, lo=None, hi=None):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = np.ones_like(f)
    if hi:
        g *= 1 / np.sqrt(1 + (f / hi) ** 4)
    if lo:
        g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** 4)
    return np.fft.irfft(X * g, len(x))


def reverb(x, segundos=2.8, mezcla=0.35):
    n = int(SR * segundos)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * 6.5 / segundos)
    ir = fft_filter(ir, hi=5000)
    ir /= np.sqrt(np.sum(ir ** 2))
    m = len(x) + n
    y = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[: len(x)]
    return (1 - mezcla) * x + mezcla * y


def add(buf, start, sig):
    i = int(start * SR)
    if i >= len(buf):
        return
    sig = sig[: len(buf) - i]
    buf[i: i + len(sig)] += sig


# ---------- Pad ----------
pad = np.zeros(N)
n_bars = int(np.ceil(DUR / BAR)) + 1
for b in range(n_bars):
    start = b * BAR
    largo = BAR + 1.2
    tt = np.arange(int(largo * SR)) / SR
    env = np.minimum(1, tt / 0.9) * np.clip((largo - tt) / 1.2, 0, 1)
    s = np.zeros_like(tt)
    for nota in ACORDES[b % 4]:
        f0 = hz(nota)
        for det in (-0.12, 0, 0.12):
            fr = f0 * 2 ** (det / 12)
            s += np.sin(2 * np.pi * fr * tt + rng.uniform(0, 6.28)) + 0.18 * np.sin(4 * np.pi * fr * tt)
    add(pad, start, s * env)
pad = fft_filter(pad, hi=1800)
pad *= 1 + 0.15 * np.sin(2 * np.pi * 0.2 * t_all)  # respiración lenta

# ---------- Bajo ----------
bajo = np.zeros(N)
for b in range(n_bars):
    for k in (0, 2):
        st = b * BAR + k * BEAT
        if st < BAR:  # sin bajo en la intro
            continue
        tt = np.arange(int(1.4 * SR)) / SR
        env = np.minimum(1, tt / 0.03) * np.exp(-tt * 2.5)
        f0 = hz(BAJOS[b % 4])
        add(bajo, st, (np.sin(2 * np.pi * f0 * tt) + 0.25 * np.sin(4 * np.pi * f0 * tt)) * env * (1 if k == 0 else 0.7))

# ---------- Arpegio (estéreo) ----------
arpL = np.zeros(N)
arpR = np.zeros(N)
patron = [0, 2, 1, 3, 2, 1, 3, 2]
for b in range(1, n_bars):
    notas = sorted(set(n % 12 for n in ACORDES[b % 4]))
    for k in range(8):
        st = b * BAR + k * BEAT / 2
        if st > DUR - 2.5:
            break
        nota = 72 + notas[patron[k] % len(notas)]
        f0 = hz(nota)
        tt = np.arange(int(0.9 * SR)) / SR
        env = np.minimum(1, tt / 0.004) * np.exp(-tt * 5.5)
        s = (np.sin(2 * np.pi * f0 * tt) + 0.3 * np.sin(4 * np.pi * f0 * tt) * np.exp(-tt * 9)) * env
        vel = 0.9 if k % 2 == 0 else 0.6
        pan = 0.5 + 0.3 * (1 if k % 2 else -1)
        add(arpL, st, s * vel * (1 - pan))
        add(arpR, st, s * vel * pan)
# eco de 3/8 de pulso, cruzado entre canales
d = int(SR * BEAT * 0.75)
for src, dst in ((arpL.copy(), arpR), (arpR.copy(), arpL)):
    dst[d:] += 0.35 * src[:-d]
    dst[2 * d:] += 0.12 * src[: -2 * d]

# ---------- Shaker suave ----------
shaker = np.zeros(N)
for b in range(2, n_bars):
    for k in range(8):
        st = b * BAR + k * BEAT / 2
        if st > DUR - 3:
            break
        tt = np.arange(int(0.08 * SR)) / SR
        nz = rng.standard_normal(len(tt)) * np.exp(-tt * 60)
        add(shaker, st, nz * (0.5 if k % 2 else 0.25))
shaker = fft_filter(shaker, lo=6000)

# ---------- Mezcla musical ----------
L = 0.55 * pad + 0.6 * bajo + 0.5 * arpL + 0.06 * shaker
R = 0.55 * pad + 0.6 * bajo + 0.5 * arpR + 0.06 * shaker
L, R = reverb(L), reverb(R)
fade = np.ones(N)
fi = int(1.5 * SR)
fo = int(3.0 * SR)
fade[:fi] = np.linspace(0, 1, fi) ** 2
fade[-fo:] = np.linspace(1, 0, fo) ** 2
L *= fade
R *= fade

# ---------- Efectos: whoosh en cada cambio de escena + campanita al inicio y al cierre ----------
fxL = np.zeros(N)
fxR = np.zeros(N)
for tr in TRANSICIONES:
    largo = 1.1
    tt = np.arange(int(largo * SR)) / SR
    pico = 0.6
    env = np.where(tt < pico, (tt / pico) ** 2.5, np.exp(-(tt - pico) * 9))
    nz = fft_filter(rng.standard_normal(len(tt)), lo=400, hi=3500) * env
    pan = np.linspace(0.2, 0.8, len(tt))
    add(fxL, tr - pico, nz * (1 - pan))
    add(fxR, tr - pico, nz * pan)


def campana(f0, largo=3.0):
    tt = np.arange(int(largo * SR)) / SR
    s = sum(a * np.sin(2 * np.pi * f0 * r * tt) * np.exp(-tt * dec)
            for r, a, dec in ((1, 1, 1.6), (2.0, 0.35, 2.5), (2.76, 0.25, 3.5), (5.4, 0.1, 6)))
    return s * np.minimum(1, tt / 0.003)


for st, notas in ((0.25, (76, 83)), (40.6, (79, 84, 88))):
    for i, n in enumerate(notas):
        c = campana(hz(n))
        add(fxL, st + i * 0.12, 0.5 * c)
        add(fxR, st + i * 0.12, 0.5 * c)
fxL, fxR = reverb(fxL, 2.0, 0.3), reverb(fxR, 2.0, 0.3)


def guardar(path, l, r, pico):
    st = np.stack([l, r], axis=1)
    st = st / np.max(np.abs(st)) * pico
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((st * 32767).astype("<i2").tobytes())


guardar(sys.argv[1], L, R, 0.9)
guardar(sys.argv[2], fxL, fxR, 0.9)
