"""Animate the registered waterfront plate with wind ripples and an original double-decker ferry."""
import argparse
from math import cos, sin, tau
from pathlib import Path
import subprocess

import cv2
import numpy as np
from PIL import Image, ImageDraw


FPS = 48
DURATION_SECONDS = 24
FERRY_WIDTH = 420
FERRY_HEIGHT = 115


def vessel():
    # Paint the ferry at double resolution before resizing it for the harbour.
    scale = 2
    image = Image.new('RGBA', (FERRY_WIDTH * scale, FERRY_HEIGHT * scale))
    draw = ImageDraw.Draw(image)

    def points(vertices):
        return [(round(x * scale), round(y * scale)) for x, y in vertices]

    def line(vertices, colour, width=1):
        draw.line(points(vertices), fill=colour, width=max(1, round(width * scale)))

    def shape(vertices, colour):
        draw.polygon(points(vertices), fill=colour)

    def box(x, y, width, height, colour):
        bounds = (int(x * scale), int(y * scale), int((x + width) * scale), int((y + height) * scale))
        draw.rectangle(bounds, fill=colour)

    # Hull, rail caps and the warmly lit lower passenger deck.
    shape([(37, 78), (55, 72), (347, 72), (395, 67), (381, 89), (362, 95), (85, 99), (49, 89)], '#222d36')
    shape([(31, 79), (40, 74), (349, 72), (399, 66), (392, 73), (345, 81), (66, 85)], '#a8a593')
    shape([(44, 85), (75, 88), (348, 83), (386, 77), (375, 88), (337, 94), (86, 98)], '#403c39')
    line([(49, 88), (95, 98), (336, 94), (371, 88)], '#987553', 2)
    box(67, 55, 273, 19, '#b1a48e')
    lower_windows = ['#a89474', '#d2ae72', '#dda964', '#837c6d', '#e3c18a']
    for index in range(22):
        x = 71 + index * 12
        box(x, 57, 8, 11, lower_windows[index % len(lower_windows)])
        box(x + 6, 57, 2, 11, '#635c50')
        if index % 3 == 1:
            box(x + 1, 63, 2, 5, '#524d45')

    # Upper deck, wheelhouse, funnel and rigging.
    shape([(58, 54), (73, 49), (336, 49), (355, 53), (349, 56), (63, 58)], '#dad3be')
    box(92, 38, 211, 11, '#696b64')
    upper_windows = ['#9c9d8b', '#c49b63', '#b99d79', '#d2b893']
    for index in range(18):
        box(96 + index * 11, 39, 6, 8, upper_windows[index % len(upper_windows)])
    shape([(78, 38), (93, 34), (302, 32), (322, 36), (325, 39), (86, 41)], '#c7c6b5')
    shape([(233, 32), (237, 23), (268, 23), (277, 32)], '#afa89b')
    for x in (239, 247, 255, 263):
        box(x, 25, 5, 5, '#526776')
    line([(231, 23), (271, 22)], '#e4d6b7', 2)
    shape([(174, 32), (171, 20), (186, 19), (192, 32)], '#66544a')
    box(171, 18, 16, 3, '#483d36')
    line([(207, 31), (207, 8)], '#ada99f', 1.2)
    line([(198, 16), (215, 16)], '#a39e91')
    line([(207, 11), (220, 24)], '#a49e90')
    line([(206, 16), (182, 33)], '#777a72')

    # Bow railings, rub strakes and navigation lights follow the hull's perspective.
    for x in range(341, 390, 8):
        rise = (x - 341) * 0.09
        line([(x, 70 - rise), (x, 62 - rise)], '#bbb5a0')
    line([(338, 63), (390, 57)], '#e3d0ae', 1.25)
    for x in (51, 57, 62):
        line([(x, 75), (x, 68)], '#948f7f')
    line([(46, 69), (66, 66)], '#b5a891')
    line([(72, 72), (330, 70)], '#dfcba2', 1.6)
    line([(326, 73), (347, 72)], '#cdb993')
    for x in (93, 133, 178, 222, 269, 315):
        box(x, 84, 3, 2, '#98927a')
    for x, y, colour in ((208, 8, '#ede2bf'), (61, 60, '#a14435'), (383, 60, '#f5d8ae')):
        box(x, y, 2, 2, colour)
    return image


def overlay(dst, obj, x, y, gain=1):
    """Composite an RGBA object onto the visible portion of an RGB frame."""
    height, width = dst.shape[:2]
    left, top = max(0, x), max(0, y)
    right, bottom = min(width, x + obj.shape[1]), min(height, y + obj.shape[0])
    if right <= left or bottom <= top:
        return
    foreground = obj[top - y:bottom - y, left - x:right - x]
    alpha = foreground[:, :, 3:].astype(np.float32) * (gain / 255)
    background = dst[top:bottom, left:right]
    background[:] = (background * (1 - alpha) + foreground[:, :, :3] * alpha).astype('uint8')


def draw_reflection(frame, reflection, ferry_x, waterline, phase):
    """Break the reflected hull into wavering horizontal strips."""
    width = frame.shape[1]
    rows = reflection.shape[0]
    for row in range(rows):
        wave = cos(row * 0.69 + phase * 8)
        if wave < -0.17:
            continue
        drift = round((2.2 + row * 0.075) * sin(row * 0.60 + phase * 6) * width / 1600)
        opacity = max(0, 0.31 * (1 - row / rows) * (0.65 + 0.35 * wave))
        overlay(frame, reflection[row:row + 1], ferry_x + drift, waterline + row, opacity)


def draw_wake(frame, ferry_x, ferry_width, waterline, phase):
    height, width = frame.shape[:2]
    if not -ferry_width < ferry_x < width + width * 0.25:
        return
    # A bow wake and two wider trails follow the same heading as the ferry.
    for band in range(3):
        for index in range(22):
            distance = (index + 0.3) / 22
            x = round(ferry_x + ferry_width * (0.16 - 1.18 * distance))
            y = round(waterline + height * (0.002 + 0.010 * distance + band * 0.005 * distance)
                      + sin(phase * 9 + index + band) * height * 0.0009)
            length = max(1, round(width * 0.0048 * (1 - distance) * (1 + 0.20 * sin(phase * 8 + index))))
            if x < 0 or x + length >= width or y < 0 or y >= height:
                continue
            alpha = (1 - distance) * (0.27 - band * 0.05) * (0.7 + 0.3 * cos(phase * 7 + index))
            segment = frame[y:y + 1, x:x + length]
            segment[:] = (segment * (1 - alpha) + np.array([132, 144, 142]) * alpha).astype('uint8')


def render(args):
    plate = Image.open(args.plate).convert('RGB')
    size = (args.width, args.width * 9 // 16)
    frame = np.asarray(plate.resize(size, Image.Resampling.LANCZOS)).copy()
    height, width = frame.shape[:2]
    shore = int(height * 0.70)
    water = frame[shore:].copy()
    water_height = height - shore
    water_x, water_y = np.meshgrid(np.arange(width, dtype=np.float32), np.arange(water_height, dtype=np.float32))
    depth = water_y / water_height
    amplitude = np.power(depth, 0.76)

    ferry_size = (int(width * 0.116), int(width * 0.116 * FERRY_HEIGHT / FERRY_WIDTH))
    ferry = np.asarray(vessel().resize(ferry_size, Image.Resampling.LANCZOS))
    ferry_height, ferry_width = ferry.shape[:2]
    reflection_size = (ferry_width, max(3, int(ferry_height * 0.58)))
    reflection = cv2.resize(np.flipud(ferry).copy(), reflection_size, interpolation=cv2.INTER_AREA)
    reflection[:, :, :3] = (reflection[:, :, :3] * np.array([0.79, 0.80, 0.81])).astype('uint8')

    command = [
        args.ffmpeg, '-hide_banner', '-loglevel', 'error', '-y',
        '-f', 'rawvideo', '-pixel_format', 'rgb24', '-video_size', f'{width}x{height}',
        '-framerate', str(FPS), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'veryfast',
        '-threads', '4', '-crf', '21', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709',
        '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', str(args.out),
    ]
    encoder = subprocess.Popen(command, stdin=subprocess.PIPE)
    total_frames = FPS * DURATION_SECONDS
    for frame_index in range(total_frames):
        phase = tau * frame_index / total_frames
        # Integer harmonics repeat at the loop boundary. Ripples move farther in the foreground.
        dx = (1.4 * np.sin(depth * 80 + phase * 7)
              + 0.87 * np.sin(depth * 48 - phase * 5 + water_x / 132)) * amplitude * width / 1600
        dy = (0.94 * np.sin(water_x / 51 + depth * 59 - phase * 5)
              + 0.65 * np.cos(water_x / 92 - depth * 87 + phase * 3)) * amplitude * height / 900
        frame[shore:] = cv2.remap(water, water_x + dx, water_y + dy, cv2.INTER_LINEAR,
                                  borderMode=cv2.BORDER_REFLECT_101)

        # The ferry wraps beyond the frame edges at both ends of its passage.
        progress = (0.608 + frame_index / total_frames) % 1
        ferry_x = round(width * (-0.22 + 1.50 * progress) - ferry_width / 2)
        ferry_y = round(height * (0.774 - 0.018 * progress) + sin(phase * 5) * 0.55 * height / 1000)
        waterline = ferry_y + int(ferry_height * 0.85)
        draw_reflection(frame, reflection, ferry_x, waterline, phase)
        draw_wake(frame, ferry_x, ferry_width, waterline, phase)
        overlay(frame, ferry, ferry_x, ferry_y)
        encoder.stdin.write(frame.tobytes())
    encoder.stdin.close()
    if encoder.wait():
        raise RuntimeError('Harbour encoding failed')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('plate', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--ffmpeg', default='ffmpeg')
    parser.add_argument('--width', default=1920, type=int)
    render(parser.parse_args())
