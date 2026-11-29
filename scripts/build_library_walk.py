"""Rebuild the photographic approach from City Hall to the library shelves.

Requires Python 3.9+, Pillow and FFmpeg with libx264. Run from any directory:
  python3 scripts/build_library_walk.py --sources /tmp/city-walk --fetch
The five verified source files can also be placed in --sources in advance.
All crop centres are normalized to the respective original photograph.
"""
import argparse
from functools import lru_cache
from hashlib import sha256
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from urllib.request import Request, urlopen

from PIL import Image, ImageEnhance


FILM = Path(__file__).resolve().parents[1] / 'assets' / 'film'
WIDTH, HEIGHT, FPS = 1920, 1080, 48
DURATIONS = {'library-threshold': 3, 'library-gallery-approach': 4,
             'library-aisle-approach': 4, 'city-hall-receipt-pan': 6.5}
HAND = 'library-reach-select'


def ease(t):
    return t * t * (3 - 2 * t)


def blend(a, b, t):
    return a + (b - a) * t


def fetch_source(directory, info, may_fetch):
    target = directory / info['sourceFile']
    if not target.exists():
        if not may_fetch:
            raise FileNotFoundError(f'{target} is missing. Use --fetch to download the credited original.')
        directory.mkdir(parents=True, exist_ok=True)
        request = Request(info['buildInput'], headers={'User-Agent': 'City-Xray educational film / 1.0'})
        with urlopen(request, timeout=60) as response, tempfile.NamedTemporaryFile(dir=directory, delete=False) as temp:
            try:
                shutil.copyfileobj(response, temp)
                temp.flush()
                if sha256(Path(temp.name).read_bytes()).hexdigest() != info['sha256']:
                    raise ValueError(f'The downloaded source differs from the recorded edition of {target.name}')
                os.replace(temp.name, target)
            finally:
                Path(temp.name).unlink(missing_ok=True)
    if sha256(target.read_bytes()).hexdigest() != info['sha256']:
        raise ValueError(f'{target} does not match the credited source edition')
    return target


def photographic_mesh(image, project):
    # Shared samples along cell edges keep the architectural seams closed.
    pt = lru_cache(None)(project)
    mesh = []
    for y in range(0, HEIGHT, 54):
        bottom = min(HEIGHT, y + 54)
        for x in range(0, WIDTH, 64):
            right = min(WIDTH, x + 64)
            corners = [pt(x, y), pt(x, bottom), pt(right, bottom), pt(right, y)]
            if any(not (0 <= sx < image.width and 0 <= sy < image.height) for sx, sy in corners):
                raise ValueError('Camera path samples outside the original photograph')
            mesh.append(((x, y, right, bottom), [v for point in corners for v in point]))
    return image.transform((WIDTH, HEIGHT), Image.Transform.MESH, mesh, Image.Resampling.BICUBIC)


def council(image, t):
    u = .53 * t + .47 * ease(t)
    focal = WIDTH / 2 / math.tan(math.radians((47.5 - 2.55 * u) / 2))
    yaw = (.175 + .019 * u) * 2 * math.pi
    pitch = math.radians(.35 - .14 * u)
    cp, sp = math.cos(pitch), math.sin(pitch)
    reference_focal = image.width / (2 * math.pi)

    def to_panorama(x, y):
        xx, yy = (x - WIDTH / 2) / focal, (y - HEIGHT / 2) / focal
        z, vertical = cp - yy * sp, yy * cp + sp
        return (image.width * (yaw + math.atan2(xx, z)) / (2 * math.pi),
                image.height * .49 + reference_focal * vertical / math.sqrt(xx * xx + z * z))

    return photographic_mesh(image, to_panorama)


def aisle(image, t):
    # Rays from a moving eye intersect the photographed shelf banks, floor,
    # ceiling and rear wall. Near spines travel faster than the end of the aisle.
    p = .5 * t + .5 * ease(t)
    ox, oy = .494 * image.width, .431 * image.height
    source_focal, focal = .676 * image.width, .806 * WIDTH
    forward, side = 1.83 * p, .13 * p * p
    eye_y = .011 * math.sin(2 * math.pi * 1.8 * p) * math.sin(math.pi * p)
    yaw = math.radians(53) * ease(max(0, (p - .18) / .82))
    sy, cy = math.sin(yaw), math.cos(yaw)

    def to_original(x, y):
        du, dy = (x - WIDTH * .5) / focal, (y - HEIGHT * .425) / focal
        dx, dz = du * cy + sy, cy - du * sy
        distances = [(12.6 - forward) / dz]
        if dx > 1e-7:
            distances.append((.80 - side) / dx)
        elif dx < -1e-7:
            distances.append((-.82 - side) / dx)
        if dy > 1e-7:
            distances.append((1.57 - eye_y) / dy)
        elif dy < -1e-7:
            distances.append((-1.45 - eye_y) / dy)
        d = min(distances)
        z = forward + dz * d
        return ox + source_focal * (side + dx * d) / z, oy + source_focal * (eye_y + dy * d) / z

    return photographic_mesh(image, to_original)


def optical_approach(image, name, t):
    p = .5 * t + .5 * ease(t)
    if name == 'library-threshold':
        width = .795 * (.31 / .795) ** p
        cx, cy = blend(.492, .297, p), blend(.57, .690, p)
    else:
        width = .765 * (.361 / .765) ** p
        cx, cy = blend(.576, .797, p), blend(.641, .603, p)
    w = width * image.width
    h = w * HEIGHT / WIDTH
    cx, cy = image.width * cx, image.height * cy
    bounds = (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)
    if bounds[0] < 0 or bounds[1] < 0 or bounds[2] > image.width or bounds[3] > image.height:
        raise ValueError('Optical crop exceeds the original photograph')
    return image.transform((WIDTH, HEIGHT), Image.Transform.EXTENT, bounds, Image.Resampling.BICUBIC)


def render_image_clip(name, source, output, ffmpeg):
    image = Image.open(source).convert('RGB')
    if name == 'library-gallery-approach':
        image = ImageEnhance.Color(image).enhance(.82)
        red, green, blue = image.split()
        image = Image.merge('RGB', (red.point(lambda v: v * .97), green, blue.point(lambda v: min(255, v * 1.07 + 2))))
    elif name == 'library-aisle-approach':
        image = ImageEnhance.Color(image).enhance(.94)
    elif name == 'city-hall-receipt-pan':
        image = image.resize((12800, round(image.height * 12800 / image.width)), Image.Resampling.LANCZOS)
    count = round(DURATIONS[name] * FPS)
    args = [ffmpeg, '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{WIDTH}x{HEIGHT}',
            '-r', str(FPS), '-i', 'pipe:0', '-an', '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709',
            '-c:v', 'libx264', '-threads', '3', '-preset', 'veryfast', '-crf', '16', '-g', '48', '-pix_fmt', 'yuv420p',
            '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
            '-movflags', '+faststart', str(output)]
    with subprocess.Popen(args, stdin=subprocess.PIPE) as proc:
        for frame in range(count):
            t = frame / (count - 1)
            if name == 'city-hall-receipt-pan':
                picture = council(image, t)
            elif name == 'library-aisle-approach':
                picture = aisle(image, t)
            else:
                picture = optical_approach(image, name, t)
            proc.stdin.write(picture.tobytes())
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError(f'FFmpeg could not render {name}')


def render_hand(source, output, ffmpeg):
    subprocess.run([ffmpeg, '-v', 'error', '-y', '-ss', '0.16', '-i', str(source), '-t', '9.76',
                    '-vf', 'crop=3840:2160:190:0,scale=1920:1080:flags=lanczos', '-an', '-c:v', 'libx264',
                    '-preset', 'fast', '-threads', '3', '-crf', '17', '-g', '25', '-pix_fmt', 'yuv420p',
                    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags',
                    '+faststart', str(output)], check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sources', type=Path, required=True, help='Directory for the five credited source files')
    parser.add_argument('--output', type=Path, default=FILM)
    parser.add_argument('--ffmpeg', default=os.environ.get('FFMPEG', 'ffmpeg'))
    parser.add_argument('--fetch', action='store_true', help='Download missing sources from their credited URLs')
    parser.add_argument('--clip', choices=[*DURATIONS, HAND], action='append', help='Build only this camera move; repeatable')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    credits = json.loads((FILM / 'library-approach-sources.json').read_text())
    for entry in credits:
        name = Path(entry['files'][0]).stem
        if args.clip and name not in args.clip:
            continue
        source = fetch_source(args.sources, entry, args.fetch)
        with tempfile.TemporaryDirectory(dir=args.output) as temporary:
            output = Path(temporary) / (name + '.mp4')
            if name == HAND:
                render_hand(source, output, args.ffmpeg)
            else:
                render_image_clip(name, source, output, args.ffmpeg)
            os.replace(output, args.output / output.name)
        print(name, 'complete', flush=True)


if __name__ == '__main__':
    main()
