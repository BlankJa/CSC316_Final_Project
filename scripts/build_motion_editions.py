"""Build seekable forward and reverse 48 fps H.264 films from the graded 24 fps masters.

Requires Python 3, NumPy and FFmpeg with libx264 and minterpolate. The
forward and backward films encode the same sequence of photographic samples.
Only the already-composited optical joins use temporal blending. The final
half-frame extends the final exposure to preserve the original edit length.
"""
import argparse
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np


FILM = Path(__file__).resolve().parents[1] / 'assets' / 'film'
FPS = 48
GOP = 12
FRAMES_PER_PART = 48
MOTION_FILTER = ('minterpolate=fps=48:mi_mode=mci:mc_mode=aobmc:'
                 'me_mode=bilat:me=epzs:vsbmc=1:scd=none')


def checked_wait(process, name):
    if process.wait():
        raise RuntimeError(f'{name} failed with status {process.returncode}')


def read_frame(pipe, size):
    frame = pipe.read(size)
    if len(frame) != size:
        raise RuntimeError(f'Expected {size} bytes in a frame, received {len(frame)}')
    return frame


def blend(a, b):
    # (a+b+1)//2 without overflow or an intermediate two-byte-per-sample plane.
    a = np.frombuffer(a, dtype=np.uint8)
    b = np.frombuffer(b, dtype=np.uint8)
    return ((a | b) - ((a ^ b) >> 1)).tobytes()


def output_options(mobile):
    return ['-map', '0:v', '-an', '-c:v', 'libx264', '-preset', 'veryfast',
            '-threads', '2', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
            '-crf', '19' if mobile else '18', '-maxrate', '12M' if mobile else '17M',
            '-bufsize', '24M' if mobile else '34M', '-g', str(GOP), '-keyint_min', str(GOP),
            '-sc_threshold', '0', '-bf', '0', '-colorspace', 'bt709', '-color_primaries', 'bt709',
            '-color_trc', 'bt709', '-color_range', 'tv']


def finish_reverse(ffmpeg, parts, output):
    # Parse independently encoded groups into one stream. A concat demuxer's
    # millisecond time base would round the short group at the start.
    parsed = output.with_name('reverse-sample-table.mp4')
    mux = subprocess.Popen(ffmpeg + ['-fflags', '+genpts', '-f', 'h264', '-framerate', str(FPS),
                            '-i', '-', '-map', '0:v:0', '-c', 'copy', '-video_track_timescale', '48000',
                            str(parsed)], stdin=subprocess.PIPE)
    try:
        for path in reversed(parts):
            with path.open('rb') as stream:
                shutil.copyfileobj(stream, mux.stdin)
        mux.stdin.close()
        checked_wait(mux, 'reverse MP4 mux')
    finally:
        if mux.poll() is None:
            mux.kill()
            mux.wait()
    # With the MP4 track clock established, every presentation timestamp and
    # duration is exactly representable as an integer. Both passes stream-copy.
    subprocess.run(ffmpeg + ['-i', str(parsed), '-map', '0:v:0', '-c', 'copy', '-bsf:v',
                   'setts=pts=N*1000:dts=N*1000:duration=1000:time_base=1/48000',
                   '-video_track_timescale', '48000', '-movflags', '+faststart', str(output)], check=True)
    parsed.unlink()


def build(ffmpeg_bin, film, edition, temp):
    mobile = edition == 'mobile'
    name = 'toronto-journey-mobile' if mobile else 'toronto-journey'
    width, height = (720, 1280) if mobile else (1600, 900)
    source, forward, backward = [film / (name + suffix) for suffix in ('.mp4', '-48.mp4', '-48-reverse.mp4')]
    stats = source.stat()
    edit = json.loads((film / 'edit.json').read_text())
    if edit['fps'] != 24:
        raise ValueError('The motion editions require a 24 fps master')
    total = edit['cuts'][-1]['endFrame']
    if abs(total / 24 - edit['duration']) > .000001:
        raise ValueError('Frame count and duration in edit.json disagree')
    optical = set()
    for join in edit['joins']:
        first = join['atFrame'] - join['frames'] // 2
        optical.update(range(first, first + join['frames'] - 1))
    if not optical:
        raise ValueError('Expected the graded optical joins in edit.json')
    ffmpeg = [ffmpeg_bin, '-nostdin', '-y', '-hide_banner', '-loglevel', 'error']
    options = output_options(mobile)
    raw_input = ['-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-video_size', f'{width}x{height}',
                 '-framerate', str(FPS), '-i', '-']
    stride = width * height * 3 // 2
    with tempfile.TemporaryDirectory(dir=temp, prefix=name+'-') as directory:
        work = Path(directory)
        tmp_forward, tmp_reverse = work / 'forward.mp4', work / 'reverse.mp4'
        # Even output samples are the genuine original frames. Padding gives
        # the look-ahead of the motion estimator a valid final exposure.
        vf = (f'settb=1/48,setpts=2*N,tpad=stop_mode=clone:stop=3,{MOTION_FILTER},'
              f'trim=end_frame={2 * total + 1}')
        decoder = subprocess.Popen(ffmpeg + ['-threads', '2', '-i', str(source), '-an', '-vf', vf,
                                   '-fps_mode', 'passthrough', '-pix_fmt', 'yuv420p',
                                   '-f', 'rawvideo', '-'], stdout=subprocess.PIPE)
        encoder = subprocess.Popen(ffmpeg + raw_input + options + ['-video_track_timescale', '48000',
                                   '-movflags', '+faststart', str(tmp_forward)], stdin=subprocess.PIPE)
        parts, group = [], []
        try:
            current = read_frame(decoder.stdout, stride)
            for i in range(total):
                estimated = read_frame(decoder.stdout, stride)
                following = read_frame(decoder.stdout, stride)
                if i in optical:
                    estimated = blend(current, following)
                elif i == total - 1:
                    estimated = current
                encoder.stdin.write(current)
                encoder.stdin.write(estimated)
                group.extend((current, estimated))
                if len(group) == FRAMES_PER_PART or i == total - 1:
                    part = work / f'reverse-{len(parts):04d}.h264'
                    process = subprocess.Popen(ffmpeg + raw_input + options + ['-f', 'h264', str(part)],
                                               stdin=subprocess.PIPE)
                    try:
                        for frame in reversed(group):
                            process.stdin.write(frame)
                        process.stdin.close()
                        checked_wait(process, 'reverse sample group')
                    finally:
                        if process.poll() is None:
                            process.kill()
                            process.wait()
                    parts.append(part)
                    group.clear()
                current = following
                if (i+1) % 120 == 0:
                    print(f'{edition} {i+1}/{total} original exposures', flush=True)
            decoder.stdout.close()
            encoder.stdin.close()
            checked_wait(decoder, 'motion compensation')
            checked_wait(encoder, 'forward MP4 encode')
            finish_reverse(ffmpeg, parts, tmp_reverse)
            if source.stat().st_mtime_ns != stats.st_mtime_ns or source.stat().st_size != stats.st_size:
                raise RuntimeError('24 fps master changed during interpolation')
            for generated, destination in [(tmp_forward, forward), (tmp_reverse, backward)]:
                # The published names never expose a half-written video.
                staged = destination.with_suffix('.building.mp4')
                shutil.copyfile(generated, staged)
                os.replace(staged, destination)
            print(f'{edition} complete: {total*2} frames; {total-len(optical)-1} motion-compensated '
                  f'midpoints, {len(optical)} optical-blend midpoints, 1 final hold', flush=True)
        finally:
            for process in [decoder, encoder]:
                if process.poll() is None:
                    process.kill()
                    process.wait()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--edition', choices=['wide', 'mobile', 'both'], default='both')
    parser.add_argument('--ffmpeg', default=shutil.which('ffmpeg') or 'ffmpeg')
    parser.add_argument('--film-dir', type=Path, default=FILM)
    parser.add_argument('--temp', type=Path, default=None)
    args = parser.parse_args()
    editions = ['wide', 'mobile'] if args.edition == 'both' else [args.edition]
    for edition in editions:
        build(args.ffmpeg, args.film_dir, edition, args.temp)
