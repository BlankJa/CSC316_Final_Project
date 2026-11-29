"""Cut the two silent, frame-accurate story reels from the credited local sources.

Run with Python 3, Pillow, NumPy and an FFmpeg build with libx264 on PATH, or pass --ffmpeg.
The MP4 editions share an edit. The smaller edition follows camera subjects
through an independent portrait crop, so the reader can still see the train,
branch entrance, library gallery and reader’s hand on a tall phone.
"""
import argparse
import hashlib
import json
import math
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path

from film_holds import render_holds
from film_joins import JOINS, grade_joins

ROOT = Path(__file__).resolve().parents[1]
FILM = ROOT / 'assets' / 'film'
FPS = 24
W, H = 1600, 900
PHONE = (720, 1280)

@dataclass(frozen=True)
class Shot:
    name: str
    file: str
    frames: int
    start: float
    focus_from: float
    focus_to: float
    grade: str
    # The two address inserts use whole photographs with minimal lens travel.
    still: bool = False
    photograph_y: float = .5
    focus_middle: float = None

SHOTS = (
    Shot('Waterfront at night', 'waterfront-night.mp4', 96, .125, .537, .537, 'contrast=1.035:saturation=.94:brightness=.009'),
    Shot('Cut in to the tower', 'waterfront-tower-deck.mp4', 51, 0, .546, .550, 'contrast=1.03:saturation=.83'),
    Shot('190 Fort York Boulevard', '../photos/fort-york.webp', 46, 0, .553, .551, 'contrast=1.04:saturation=.75:brightness=-.014', True, .56),
    Shot('Fort York rail corridor', 'fort-york-rail-corridor.mp4', 101, 1.875, .425, .50, 'contrast=1.035:saturation=.84:brightness=-.006'),
    Shot('509 Harbourfront', 'streetcar-queens-quay.mp4', 126, 1.875, .59, .32, 'contrast=1.035:saturation=.84:brightness=-.01'),
    Shot('Nathan Phillips Square', 'nathan-phillips-square.mp4', 54, 1.125, .44, .435, 'contrast=1.022:saturation=.88:brightness=.008'),
    Shot('City Hall lobby and the library receipt', 'city-hall-receipt-pan.mp4', 156, 0, .53, .505, 'contrast=1.035:saturation=.82'),
    Shot('Enter at 789 Yonge Street', 'library-threshold.mp4', 72, 0, .50, .48, 'contrast=1.025:saturation=.80'),
    Shot('Follow the atrium gallery', 'library-gallery-approach.mp4', 96, 0, .68, .76, 'contrast=1.018:saturation=.88'),
    Shot('Walk into the stacks', 'library-aisle-approach.mp4', 96, 0, .50, .70, 'contrast=1.023:saturation=.84'),
    Shot('Reach for a book and draw it free', 'library-reach-select.mp4', 230, 0, .76, .70, 'contrast=1.025:saturation=.79', focus_middle=.78),
    Shot('The Fort York doors', '../photos/fort-york-dusk.webp', 71, 0, .703, .705, 'contrast=1.025:saturation=.80:brightness=.006', True, .62),
    Shot('Downtown aerial', 'downtown-aerial.mp4', 54, 4.5, .69, .67, 'contrast=1.035:saturation=.87:brightness=-.002'),
    Shot('Return to the waterfront', 'waterfront-night.mp4', 58, 7.5, .537, .537, 'contrast=1.035:saturation=.94:brightness=.009'),
)

# A story stop is a readable frame in a shot, not necessarily a cut boundary.
CUES = (('water',42),('glass',165),('coverage',246),('tracks',340),('ledger',503),
        ('net',581),('atrium',737),('residents',1111),('door',1169),('ending',1287))

def run(command):
    subprocess.run([str(a) for a in command], check=True)

def encode_flags(phone=False):
    return ['-map', '0:v:0', '-an', '-sn', '-dn', '-map_metadata', '-1',
            '-c:v', 'libx264', '-threads', '3', '-preset', 'fast',
            '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '21' if phone else '20',
            '-g', '8', '-keyint_min', '8', '-sc_threshold', '0', '-bf', '0',
            '-video_track_timescale', '24000', '-movflags', '+faststart']

def editorial_data():
    start = 0
    cuts = []
    keys = []
    stops = []
    for shot in SHOTS:
        end = start + shot.frames
        cuts.append({'shot': shot.name, 'firstFrame': start, 'endFrame': end,
                     'source': shot.file, 'sourceIn': shot.start})
        keys += [{'time': start/FPS, 'x': shot.focus_from}, {'time': (end-1)/FPS, 'x': shot.focus_to}]
        if shot.focus_middle is not None:
            keys.insert(-1, {'time': (start+(shot.frames-1)/2)/FPS, 'x':shot.focus_middle})
        for scene, frame in CUES:
            if start <= frame < end:
                p = (frame-start)/(shot.frames-1)
                x0,x1=shot.focus_from,shot.focus_to
                if shot.focus_middle is not None:
                    if p<=.5:p,x1=p*2,shot.focus_middle
                    else:p,x0=(p-.5)*2,shot.focus_middle
                focus=x0+(x1-x0)*(.5-.5*math.cos(math.pi*p))
                stops.append({'id': scene, 'time': frame/FPS, 'focus': round(focus,5)})
        start = end
    return {'fps': FPS, 'duration': start/FPS, 'stops': stops, 'focusKeys': keys, 'cuts': cuts, 'joins': [
                {'atFrame': cut['firstFrame'], 'frames': join.frames, 'description': join.description}
                for cut,join in zip(cuts[1:], JOINS)]}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ffmpeg', default=shutil.which('ffmpeg') or 'ffmpeg')
    parser.add_argument('--work', type=Path, default=Path(tempfile.gettempdir())/'city-xray-film-edit')
    parser.add_argument('--output', type=Path, default=FILM, help='Directory for finished editions, still frames and the edit manifest.')
    parser.add_argument('--available', action='store_true', help='Cache available shots while other sources are arriving.')
    args = parser.parse_args()
    args.work.mkdir(exist_ok=True, parents=True)
    args.output.mkdir(exist_ok=True,parents=True)
    common = [args.ffmpeg, '-nostdin', '-hide_banner', '-loglevel', 'error', '-y']
    fingerprint = hashlib.sha256(Path(__file__).read_bytes()).digest()
    def encode(item):
        index, shot = item
        src = (FILM / shot.file).resolve()
        if not src.exists():
            if args.available: return None
            raise FileNotFoundError(src)
        token = hashlib.blake2b(fingerprint + str((src,src.stat().st_size,src.stat().st_mtime_ns,shot)).encode(),digest_size=6).hexdigest()
        name = str(index).zfill(2)+'-'+token
        wide, phone = [args.work/(name+'-'+suffix+'.mp4') for suffix in ('wide','mobile')]
        if wide.exists() and phone.exists(): return wide,phone
        cmd = common.copy()
        if not shot.still: cmd += ['-ss', str(shot.start)]
        cmd += ['-i', src]
        if shot.still:
            # Crop to the correct photographic aspect first. Preserve verticals.
            fit = (f"scale=2560:1440:force_original_aspect_ratio=increase:flags=lanczos,"
                   f"crop=2560:1440:(iw-ow)/2:(ih-oh)*{shot.photograph_y},"
                   f"zoompan=z='1.012+0.012*on/{shot.frames-1}':"
                   f"x='(iw-iw/zoom)*{shot.focus_from}':y='(ih-ih/zoom)*.5':"
                   f"d={shot.frames}:s={W}x{H}:fps={FPS}")
        else:
            fit = (f'fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,'
                   f'crop={W}:{H}')
        transient = wide.with_suffix('.partial.mp4')
        run(cmd + ['-vf', fit+',setsar=1,eq='+shot.grade+',format=yuv420p',
                   '-frames:v', str(shot.frames)] + encode_flags() + [transient])
        transient.replace(wide)
        # Reduce to the original height's portrait crop and resample only once.
        # x tracks the actual subject in full-width normalized image coordinates.
        center = f'({shot.focus_from}+({shot.focus_to}-{shot.focus_from})*(.5-.5*cos(PI*n/{shot.frames-1})))'
        if shot.focus_middle is not None:
            start,mid,end=shot.focus_from,shot.focus_middle,shot.focus_to
            p=f'n/{shot.frames-1}'
            center=(f'if(lte({p},.5), {start}+({mid}-{start})*(.5-.5*cos(2*PI*{p})),'
                    f'{mid}+({end}-{mid})*(.5-.5*cos(PI*(2*{p}-1))))')
        mobile_fit = (f"crop=506:900:x='clip(iw*{center}-ow/2,0,iw-ow)':y=0,"
                      f'scale={PHONE[0]}:{PHONE[1]}:flags=lanczos,setsar=1')
        transient = phone.with_suffix('.partial.mp4')
        run(common + ['-i', wide, '-vf', mobile_fit, '-frames:v', str(shot.frames)] +
            encode_flags(True) + [transient])
        transient.replace(phone)
        print('Edited', str(index+1).zfill(2), shot.name, shot.frames, 'frames', flush=True)
        return wide,phone

    with ThreadPoolExecutor(max_workers=2) as workers:
        pairs = list(workers.map(encode, enumerate(SHOTS)))
    if any(pair is None for pair in pairs):
        print('Waiting for', ', '.join(s.file for s,p in zip(SHOTS,pairs) if p is None))
        return
    for i, basename in enumerate(('toronto-journey','toronto-journey-mobile')):
        listing = args.work/(basename+'.concat')
        listing.write_text(''.join("file '"+str(pair[i]).replace("'", "'\\''")+"'\n" for pair in pairs))
        out = args.output/(basename+'.mp4')
        staged = args.work/(basename+'.complete.mp4')
        run(common + ['-f','concat','-safe','0','-i',listing,'-c','copy','-movflags','+faststart',staged])
        joined=args.work/(basename+'.optical.mp4')
        grade_joins(args.ffmpeg,staged,joined,SHOTS,PHONE if i else (W,H),encode_flags(bool(i)),FPS)
        # Do not expose a partially written large movie to a running reader.
        candidate=out.with_suffix('.ready.mp4')
        shutil.copyfile(joined,candidate)
        candidate.replace(out)
        poster = args.output/('opening-mobile.webp' if i else 'opening-wide.webp')
        run(common+['-i',out,'-frames:v','1','-c:v','libwebp','-quality','91','-compression_level','5',poster])
    edit = editorial_data()
    for mobile in (False, True):
        render_holds(args.ffmpeg, args.output, edit['stops'], mobile)
    (args.output/'edit.json').write_text(json.dumps(edit,indent=2,ensure_ascii=False)+'\n')
    print('Wrote both editions and frame-zero posters.',flush=True)

if __name__ == '__main__': main()
