"""
builds every figure and sound clip used in the slides, straight from the project's data
run it again whenever the data changes (for example after editing damage_clips.py):
    ../ISEF_Duet/.venv/bin/python make_figures.py
"""
import os
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager
import glob

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..', 'ISEF_Duet', 'data')
FIG = os.path.join(HERE, 'figures')
AUDIO = os.path.join(HERE, 'audio')

#colors matching the slides (reveal.js black theme)
WHITE = '#ffffff'
GREY = '#9a9a9a'
BLUE = '#8080ff'
RED = '#e0504a'
AMBER = '#e8a33d'

plt.rcParams.update({
    'font.family': 'Latin Modern Roman',  #Computer Modern, LaTeX's font, from fonts/ (registered below)
    'mathtext.fontset': 'cm',             #math in Computer Modern too, like the slides
    'font.size': 20,
    'text.color': WHITE, 'axes.labelcolor': WHITE,
    'xtick.color': GREY, 'ytick.color': GREY,
    'xtick.labelcolor': '#d0d0d0', 'ytick.labelcolor': '#d0d0d0',   #brighter numbers, easier to read on a projector
    'axes.edgecolor': GREY, 'axes.facecolor': 'none', 'figure.facecolor': 'none',
    'axes.spines.top': False, 'axes.spines.right': False,
    'svg.fonttype': 'path',               #text saved as shapes, so charts look the same on any computer
})

for path in glob.glob(os.path.join(HERE, 'fonts', '*.otf')):
    font_manager.fontManager.addfont(path)

#month ticks on the 23 MODIS 16-day slots (slot s starts on day 16*s + 1)
MONTH_DAYS = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335]
MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
SLOT_X = np.arange(23) * 16 + 1           #day of year each slot starts
WINDOW = (9 * 16 + 1, 18 * 16 + 16)       #damage window: slots 9 to 18


def month_axis(ax):
    ax.set_xticks(MONTH_DAYS)
    ax.set_xticklabels(MONTHS)
    ax.set_xlim(1, 365)


def save(fig, name):
    fig.savefig(os.path.join(FIG, name), bbox_inches='tight', transparent=True)
    plt.close(fig)


clean = pd.read_csv(os.path.join(DATA, 'clean.csv'))
baseline = pd.read_csv(os.path.join(DATA, 'baseline.csv'))
clips = pd.read_csv(os.path.join(DATA, 'clips.csv'))
slot_cols = [f'slot_{s}' for s in range(23)]

#typical season across all 100 pixels: median of each pixel's baseline
typical = baseline.groupby('slot')[['avg', 'spread']].median().reindex(range(23))


#--- 1. a normal season and its range (baseline) ---
fig, ax = plt.subplots(figsize=(11, 5))
ax.fill_between(SLOT_X, typical.avg - typical.spread, typical.avg + typical.spread,
                color=BLUE, alpha=0.25, lw=0, label='normal range (±1 SD, 2001–2015)')
ax.plot(SLOT_X, typical.avg, color=BLUE, lw=3, label='average season')
ax.scatter(SLOT_X, typical.avg, color=WHITE, s=28, zorder=3)
month_axis(ax)
ax.set_ylim(0, 1)
ax.set_ylabel('NDVI (greenness)')
ax.legend(frameon=False, loc='upper left')
save(fig, 'baseline_season.svg')


#--- 2. the real 2020 derecho against the normal range ---
y2020 = (clean[clean.Year == 2020].groupby('slot').ndvi.median().reindex(range(23)))
fig, ax = plt.subplots(figsize=(11, 5))
ax.fill_between(SLOT_X, typical.avg - typical.spread, typical.avg + typical.spread,
                color=BLUE, alpha=0.25, lw=0, label='normal range')
ax.plot(SLOT_X, typical.avg, color=BLUE, lw=3, label='average season')
ax.plot(SLOT_X, y2020, color=RED, lw=3.5, label='2020')
below = (y2020 < typical.avg).to_numpy() & (SLOT_X >= 209)
ax.fill_between(SLOT_X, y2020, typical.avg, where=below, interpolate=True, color=RED, alpha=0.45, lw=0)
derecho = 223  #10 August 2020
ax.axvline(derecho, color=AMBER, lw=2, ls='--')
ax.text(derecho + 5, 0.42, 'derecho\n10 Aug', color=AMBER)
month_axis(ax)
ax.set_xlim(91, 335)   #April to November: the growing season
ax.set_ylim(0.2, 1)
ax.set_ylabel('NDVI (median of 100 pixels)')
ax.legend(frameon=False, loc='upper left')
save(fig, 'derecho_2020.svg')


#--- 3. one season with the simulated damage levels ---
if 'seed' in clips.columns:
    clips = clips[clips.seed == clips.seed.min()]   #older clips.csv had one copy per seed
example = clips.iloc[0]
pixel, year = example.id, example.year
one = clips[(clips.id == pixel) & (clips.year == year)].set_index('label')
styles = {'healthy': (WHITE, 'healthy'), 'damaged_05': (AMBER, '5% damage'),
          'damaged_12': ('#e57a43', '12% damage'), 'damaged_25': (RED, '25% damage')}
fig, ax = plt.subplots(figsize=(11, 5))
ax.axvspan(*WINDOW, color=GREY, alpha=0.15, lw=0)
ax.text(np.mean(WINDOW), 0.04, 'damage window (late May – Oct)', ha='center', color=GREY, fontsize=14)
for label, (color, name) in styles.items():
    ax.plot(SLOT_X, one.loc[label, slot_cols].astype(float), color=color, lw=2.6, label=name)
month_axis(ax)
ax.set_ylim(0, 1)
ax.set_ylabel('NDVI')
ax.legend(frameon=False, loc='upper left')
save(fig, 'damage_levels.svg')


#--- 4. how big each damage level is compared with normal year-to-year change ---
peak = baseline[baseline.slot.between(11, 14)]
peak_avg, peak_spread = peak.avg.median(), peak.spread.median()
levels = [0.05, 0.12, 0.25]
sizes = [peak_avg * f / peak_spread for f in levels]
fig, ax = plt.subplots(figsize=(9, 4.6))
bars = ax.bar(['5%', '12%', '25%'], sizes, color=[AMBER, '#e57a43', RED], width=0.6)
ax.axhline(1, color=BLUE, lw=2.5, ls='--', label='normal year-to-year change')
ax.legend(frameon=False, loc='upper left', labelcolor=BLUE)
for bar, size in zip(bars, sizes):
    ax.text(bar.get_x() + bar.get_width() / 2, size + 0.1, f'{size:.1f}×', ha='center', fontsize=17)
ax.set_ylabel('drop ÷ normal variation')
ax.set_xlabel('damage level (peak season)')
ax.set_ylim(0, max(sizes) + 0.8)
save(fig, 'damage_vs_variation.svg')


#--- 5. sound: the direct method, using the project's own code ---
import sys
sys.path.insert(0, os.path.join(HERE, '..', 'ISEF_Duet', 'sonification_methods'))
import sound
import direct

for label in ['healthy', 'damaged_12', 'damaged_25']:
    audio = direct.sonify(one.loc[label, slot_cols].astype(float).to_numpy())
    sound.save_wav(os.path.join(AUDIO, f'{label}.wav'), audio)

#pitch mapping picture
fig, ax = plt.subplots(figsize=(7, 4.4))
x = np.linspace(0, 1, 50)
ax.plot(x, direct.ndvi_to_pitch(x), color=BLUE, lw=3)
ax.set_xlabel('NDVI')
ax.set_ylabel('pitch (Hz)')
ax.set_xlim(0, 1)
ax.set_ylim(0, direct.ndvi_to_pitch(1) * 1.05)
save(fig, 'pitch_mapping.svg')
print(f'direct: {direct.ndvi_to_pitch(0):.0f}-{direct.ndvi_to_pitch(1):.0f} Hz, {sound.NOTE_SECONDS} s per note')


#--- 6. one real season against its normal range (slides "Simple Data Visualization") ---
#each picture has the same size and axes, so the slides can stack them on top of each other
import duet
YELLOW = '#f2d45c'
VIZ_PIXEL, VIZ_YEAR = 'P004', 2020   #normal until the 10 Aug 2020 derecho, then far below normal
season = clean[(clean.ID == VIZ_PIXEL) & (clean.Year == VIZ_YEAR)].groupby('slot').ndvi.first()
normal = baseline[baseline.ID == VIZ_PIXEL].set_index('slot').reindex(range(23))
band = 2 * normal.spread.clip(lower=duet.MIN_SPREAD)   #normal range: within 2 standard deviations
z = (season - normal.avg[season.index]) / normal.spread[season.index].clip(lower=duet.MIN_SPREAD)
abnormal = season[z.abs() > duet.BEND_Z]
x = SLOT_X[season.index]


def viz(name, show_normal=False, only_abnormal=False):
    fig = plt.figure(figsize=(8, 5.6))
    ax = fig.add_axes([0.14, 0.13, 0.83, 0.83])
    if show_normal:
        ax.fill_between(SLOT_X, normal.avg - band, normal.avg + band, color=YELLOW, alpha=0.8, lw=0)
        ax.plot(SLOT_X, normal.avg, color='#111111', lw=3)   #dark line on the yellow band, as in the sketch
    if only_abnormal:   #rings around the readings outside the normal range, nothing else
        ax.scatter(SLOT_X[abnormal.index], abnormal, s=420, facecolors='none', edgecolors=WHITE, linewidths=3)
        ax.axis('off')
    else:
        ax.plot(x, season, color=RED, lw=3.5)
        ax.scatter(x, season, color=RED, s=30, zorder=3)
        ax.set_xticks([1, 91, 182, 274])
        ax.set_xticklabels(['Jan', 'Apr', 'Jul', 'Oct'])
        ax.set_ylabel('NDVI (greenness)')
    ax.set_xlim(1, 365)
    ax.set_ylim(0, 1)
    fig.savefig(os.path.join(FIG, name), transparent=True)
    plt.close(fig)


viz('viz_data.svg')
viz('viz_normal.svg', show_normal=True)
viz('viz_abnormal.svg', only_abnormal=True)
print(f'{VIZ_PIXEL} {VIZ_YEAR}: {len(abnormal)} readings outside the normal range, slots {list(abnormal.index)}')


#--- 7. the detune function (slide "Detune function") ---
zs = np.linspace(0, 5, 501)
cents = np.array([duet.z_to_cents(v) for v in zs])
DARK = '#111111'
fig, ax = plt.subplots(figsize=(8, 4.6))
ax.axvspan(0, duet.BEND_Z, color=YELLOW, alpha=0.8, lw=0)   #same yellow as the normal range on the graphs
ax.text(duet.BEND_Z / 2, 88, 'normal range', ha='center', color=DARK, fontsize=17)
ax.plot(zs[zs <= duet.BEND_Z], cents[zs <= duet.BEND_Z], color=DARK, lw=3.5)
ax.plot(zs[zs >= duet.BEND_Z], cents[zs >= duet.BEND_Z], color=WHITE, lw=3.5)
bend = duet.BEND_Z * duet.INNER_CENTS_PER_STDEV
ax.scatter([duet.BEND_Z], [bend], color=WHITE, edgecolors=DARK, s=70, zorder=3)
ax.text(1.0, 12, f'{duet.INNER_CENTS_PER_STDEV} cents per SD', ha='center', color=DARK, fontsize=16)
ax.text(3.3, 30, f'{duet.OUTER_CENTS_PER_STDEV} cents per SD', ha='left', color=GREY, fontsize=16)
ax.set_xlim(0, 5)
ax.set_ylim(0, 100)
ax.set_xlabel(r'$|z|$: standard deviations from normal')
ax.set_ylabel('detune (cents)')
save(fig, 'detune_curve.svg')


#--- 8. duet clips for the "Example" slide: the same season as figure 3 ---
normal_one = baseline[baseline.ID == pixel].sort_values('slot')
for label in ['healthy', 'damaged_12', 'damaged_25']:
    audio = duet.sonify(one.loc[label, slot_cols].astype(float).to_numpy(),
                        normal_one['avg'].to_numpy(), normal_one['spread'].to_numpy())
    sound.save_wav(os.path.join(AUDIO, f'duet_{label}.wav'), audio)
print(f'duet clips: {pixel} {year}, {len(audio) / sound.SAMPLE_RATE:.0f} s each')


#--- 9. why duet works: two close notes beat (slide "Two Notes at Once") ---
summer_note = float(duet.ndvi_to_note(peak_avg))   #the normal note for a typical summer reading
t = np.linspace(0, sound.NOTE_SECONDS, 2000)
fig, axes = plt.subplots(3, 1, figsize=(9, 3.9), sharex=True)
for ax, (zz, color) in zip(axes, [(0, YELLOW), (duet.BEND_Z, YELLOW), (4, RED)]):
    cents = duet.z_to_cents(zz)
    beats = summer_note * (2 ** (cents / 1200) - 1)   #beats per second = difference in Hz
    loud = np.abs(np.cos(np.pi * beats * t))           #loudness of the two notes played together
    ax.fill_between(t, -loud, loud, color=color, lw=0)
    ax.set_ylim(-1.15, 1.15)
    ax.set_yticks([])
    ax.set_xticks([])
    for side in ['left', 'bottom']:
        ax.spines[side].set_visible(False)
    ax.text(-0.02, 0.5, f'$z = {zz:g}$', transform=ax.transAxes, ha='right', va='center', fontsize=18)
    ax.text(1.02, 0.5, f'{beats:.2g} beats per second', transform=ax.transAxes, ha='left', va='center', fontsize=17, color=color)
axes[-1].set_xlabel(f'loudness over one note ({sound.NOTE_SECONDS:g} s)', fontsize=15, color=GREY)
save(fig, 'beating.svg')


#--- 10. the example season against its normal range (slide "Example") ---
#fixed axes position: the slide's playhead uses the same numbers (0.14, 0.13, 0.83, 0.83)
from matplotlib import patheffects
ex_normal = baseline[baseline.ID == pixel].set_index('slot').reindex(range(23))
ex_band = 2 * ex_normal.spread.clip(lower=duet.MIN_SPREAD)
outline = [patheffects.withStroke(linewidth=7, foreground='#111111')]
fig = plt.figure(figsize=(8, 5.6))
ax = fig.add_axes([0.14, 0.13, 0.83, 0.83])
ax.fill_between(SLOT_X, ex_normal.avg - ex_band, ex_normal.avg + ex_band, color=YELLOW, alpha=0.8, lw=0)
for label, color in [('damaged_25', RED), ('damaged_12', AMBER), ('healthy', WHITE)]:   #healthy on top where they match
    ax.plot(SLOT_X, one.loc[label, slot_cols].astype(float), color=color, lw=3, path_effects=outline)
ax.set_xticks([1, 91, 182, 274])
ax.set_xticklabels(['Jan', 'Apr', 'Jul', 'Oct'])
ax.set_xlim(1, 365)
ax.set_ylim(0, 1)
ax.set_ylabel('NDVI (greenness)')
fig.savefig(os.path.join(FIG, 'example_season.svg'), transparent=True)
plt.close(fig)


#--- 11. how each method turns a value into a pitch (slide "Sonification", the three methods) ---
import nasa
xs = np.linspace(0, 1, 1001)
mappings = {'map_direct.svg': direct.ndvi_to_pitch(xs),                                   #Hz, straight line
            'map_nasa.svg': np.array(nasa.NOTE_MIDIS)[nasa.note_indexes(xs)],             #note number, steps down
            'map_inverse.svg': np.array([duet.NOTES[int(22 * x)] for x in xs])}           #note number, steps up
for name, pitch in mappings.items():
    fig = plt.figure(figsize=(3.4, 2.3))
    ax = fig.add_axes([0.16, 0.2, 0.8, 0.75])
    ax.plot(xs, pitch, color=WHITE, lw=2.5)
    ax.set_xticks([])
    ax.set_yticks([])
    ax.set_xlabel('value', fontsize=15)
    ax.set_ylabel('pitch', fontsize=15)
    fig.savefig(os.path.join(FIG, name), transparent=True)
    plt.close(fig)


#--- 12. results of the simulated listener (slides "Results"); run ../ISEF_Duet/evaluate_methods.py first ---
detection = pd.read_csv(os.path.join(HERE, '..', 'ISEF_Duet', 'results', 'detection.csv'))
METHOD_COLORS = {'NASA-style': GREY, 'Inverse NASA-style': '#4fc1e9', 'Direct': BLUE, 'Duet': YELLOW}

#a. listener with a perfect memory: share caught at each damage level
perfect = detection[detection.memory_error_cents == 0]
fig, ax = plt.subplots(figsize=(10, 5.2))
width = 0.2
for i, (method, color) in enumerate(METHOD_COLORS.items()):
    rows = perfect[perfect.method == method].sort_values('damage_percent')
    x = np.arange(len(rows)) + (i - 1.5) * width
    ax.bar(x, 100 * rows.caught, width * 0.92, color=color, label=method)
    for xi, c in zip(x, rows.caught):
        ax.text(xi, 100 * c + 1.5, f'{100 * c:.0f}', ha='center', fontsize=13, color=color)
ax.axhline(100 * 0.05, color=WHITE, lw=1.5, ls='--')
ax.text(2.93, 6.5, 'guessing', ha='right', color=WHITE, fontsize=14)
ax.set_xlim(-0.5, 2.95)
ax.set_xticks(range(3))
ax.set_xticklabels(['5% damage', '12% damage', '25% damage'])
ax.set_ylim(0, 108)
ax.set_ylabel('damaged seasons caught (%)')
ax.legend(frameon=False, ncol=4, loc='lower center', bbox_to_anchor=(0.5, 1.0), fontsize=15)
save(fig, 'results_perfect.svg')

#b. listener whose memory of the normal pitch is off: 12% damage
at12 = detection[detection.damage_percent == 12]
fig, ax = plt.subplots(figsize=(10, 5.2))
ax.axvspan(2, 4, color=WHITE, alpha=0.07, lw=0)   #errors of 2 semitones or more
ax.text(3, 93, 'Levitin (1994)', ha='center', va='top', fontsize=16, color=GREY)
for method, color in METHOD_COLORS.items():
    rows = at12[at12.method == method].sort_values('memory_error_cents')
    ax.plot(rows.memory_error_cents / 100, 100 * rows.caught, color=color, lw=3.5, marker='o', ms=6, label=method)
rows = at12[at12.method == 'Duet, rough beat hearing'].sort_values('memory_error_cents')
ax.plot(rows.memory_error_cents / 100, 100 * rows.caught, color=YELLOW, lw=2.5, ls='--', label='Duet, rough beat hearing')
ax.set_xlim(0, 4)
ax.set_xticks(range(5))
ax.set_ylim(0, 100)
ax.set_xlabel('error in remembering the normal pitch (semitones)')
ax.set_ylabel('12%-damaged seasons caught (%)')
ax.legend(frameon=False, ncol=3, loc='lower center', bbox_to_anchor=(0.5, 1.0), fontsize=14)
save(fig, 'results_memory.svg')


#--- 13. extra figures and clips for the restructured talk (duet_talk.html) ---
REAL_PIXEL, NORMAL_YEAR, STORM_YEAR = 'P004', 2021, 2020   #P004: the pixel on the first chart slides; 2021 is its calmest year
normal_p = baseline[baseline.ID == REAL_PIXEL].sort_values('slot').reset_index(drop=True)
p_avg, p_spread = normal_p['avg'].to_numpy(), normal_p['spread'].to_numpy()
p_band = 2 * normal_p.spread.clip(lower=duet.MIN_SPREAD)


def pixel_season(pixel, year):
    #23 readings of one pixel-year; gaps (snow-covered winter readings) are filled the way damage_clips.py does it
    g = clean[(clean.ID == pixel) & (clean.Year == year)].groupby('slot').ndvi.first().reindex(range(23))
    return g.interpolate(limit_direction='both').to_numpy()


#a. the derecho marker: a transparent layer that sits on top of the first chart slides
fig = plt.figure(figsize=(8, 5.6))
ax = fig.add_axes([0.14, 0.13, 0.83, 0.83])
ax.axvline(derecho, color=AMBER, lw=3, ls='--')
ax.set_xlim(1, 365)
ax.set_ylim(0, 1)
ax.axis('off')
fig.savefig(os.path.join(FIG, 'viz_derecho.svg'), transparent=True)
plt.close(fig)

#b. real data: the same pixel in a normal year and in 2020 (axes in the same place as example_season.svg)
normal_season = pixel_season(REAL_PIXEL, NORMAL_YEAR)
storm_season = pixel_season(REAL_PIXEL, STORM_YEAR)
fig = plt.figure(figsize=(8, 5.6))
ax = fig.add_axes([0.14, 0.13, 0.83, 0.83])
ax.fill_between(SLOT_X, p_avg - p_band, p_avg + p_band, color=YELLOW, alpha=0.8, lw=0)
ax.axvline(derecho, color=AMBER, lw=2.5, ls='--')
ax.text(derecho + 5, 0.05, 'derecho', color=AMBER, fontsize=17)
ax.plot(SLOT_X, normal_season, color=WHITE, lw=3, path_effects=outline)
ax.plot(SLOT_X, storm_season, color=RED, lw=3.2, path_effects=outline)
ax.set_xticks([1, 91, 182, 274])
ax.set_xticklabels(['Jan', 'Apr', 'Jul', 'Oct'])
ax.set_xlim(1, 365)
ax.set_ylim(0, 1)
ax.set_ylabel('NDVI (greenness)')
fig.savefig(os.path.join(FIG, 'real_season.svg'), transparent=True)
plt.close(fig)

#c. clips: 0.5 s per note, so each one is about 12 s (the project's own clips use 1 s per note)
sound.NOTE_SECONDS = 0.5
for year, name in [(NORMAL_YEAR, 'real_normal'), (STORM_YEAR, 'real_storm')]:
    clip = duet.sonify(pixel_season(REAL_PIXEL, year), p_avg, p_spread)
    sound.save_wav(os.path.join(AUDIO, f'{name}.wav'), clip)
    print(f'{name}: {REAL_PIXEL} {year}, {len(clip) / sound.SAMPLE_RATE:.1f} s')

#d. beating demo: a note against itself, then detuned to z = 0, 2 and 4 (2 s each)
gap = np.zeros(int(0.15 * sound.SAMPLE_RATE))
steps = []
for zz in [0, duet.BEND_Z, 4]:
    steps += [sound.chords([sound.tone(summer_note, 2.0), sound.tone(sound.detune(summer_note, float(duet.z_to_cents(zz))), 2.0)]), gap]
demo = sound.set_loudness(sound.sequence(steps[:-1]))
sound.save_wav(os.path.join(AUDIO, 'beating_demo.wav'), demo)
print(f'beating_demo: {len(demo) / sound.SAMPLE_RATE:.1f} s, note {summer_note:.0f} Hz')
sound.NOTE_SECONDS = 1   #back to the project's setting

#e. simulated damage on this pixel in its calm year
one_p = clips[(clips.id == REAL_PIXEL) & (clips.year == NORMAL_YEAR)].set_index('label')
fig, ax = plt.subplots(figsize=(11, 5))
ax.axvspan(*WINDOW, color=GREY, alpha=0.15, lw=0)
ax.text(np.mean(WINDOW), 0.04, 'damage window (late May – Oct)', ha='center', color=GREY, fontsize=14)
for label, (color, name) in styles.items():
    ax.plot(SLOT_X, one_p.loc[label, slot_cols].astype(float), color=color, lw=2.6, label=name)
month_axis(ax)
ax.set_ylim(0, 1)
ax.set_ylabel('NDVI')
ax.legend(frameon=False, loc='upper left')
save(fig, 'damage_levels_p004.svg')


#--- numbers quoted on the slides ---
raw = pd.read_csv(os.path.join(DATA, 'nasa', 'ndvi_raw.csv'))
reliable = raw['MOD13Q1_061__250m_16_days_pixel_reliability'].isin([0, 1]).sum()
win = range(14, 18)
drop2020 = (1 - y2020[list(win)] / typical.avg[list(win)]) * 100
print(f'example clip: {pixel} {year}')
print(f'raw readings {len(raw)}, reliable {reliable}, cropland {len(clean)}')
print(f'pixels {clean.ID.nunique()}, years {clean.Year.min()}-{clean.Year.max()}')
print(f'peak NDVI {peak_avg:.2f}, normal variation {peak_spread:.3f}, sizes {[round(s, 1) for s in sizes]}')
print('2020 drop vs average, slots 14-17 (%):', drop2020.round(1).to_dict())
print(f'clips: {len(clips)}, healthy {sum(clips.label == "healthy")}, '
      f'distinct healthy seasons {len(clips[clips.label == "healthy"].drop_duplicates(["id", "year"]))}')
