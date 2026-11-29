"""Optical joins for the two editions of City X-ray. Requires Pillow and NumPy.

The edit retains the total picture length. Inside a join, each camera's actual
moving handle continues towards or away from its cut. A local light, reflection
or direction from the photographed subject determines where the next image
arrives. The spatial key is low frequency so hard video edges stay photographic.
"""
import math
import subprocess
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter


@dataclass(frozen=True)
class Join:
    frames: int
    key: str
    description: str


JOINS = (
    Join(20, 'tower', 'Tower deck registers in the same part of both frames; illuminated windows lift into dusk.'),
    Join(12, 'glass', 'Warm windows and verticals carry the tower into the glass branch facade.'),
    Join(14, 'rail', 'The lower facade clears into the receding Fort York rail corridor.'),
    Join(8, 'left', 'The train direction continues into the left-moving 509 streetcar.'),
    Join(13, 'red', 'The red car body crosses into the lit TORONTO lettering and reflected colour.'),
    Join(18, 'reflection', 'The illuminated square and pool spill into the exhibition lamps and polished lobby.'),
    Join(18, 'glass', 'City Hall glass catches the light of Yonge Street, where the library entrance comes into view.'),
    Join(22, 'threshold', 'The incoming camera passes through the progressively brighter interior of the entrance.'),
    Join(19, 'gallery', 'The railing on the right and its vanishing point lead into the aisle.'),
    Join(17, 'shelf', 'The turn finishes square to the shelf before a hand reaches into the matching row of spines.'),
    Join(19, 'rack', 'The reader draws the book free. Focus leaves the spines and returns to the name on the first door.'),
    Join(15, 'glass', 'Light on the door glass carries into the windows of the wide downtown aerial.'),
    Join(22, 'twilight', 'The daylight street values fall away while the illuminated skyline survives into night.'),
)


def smooth(x):
    x = np.clip(x, 0., 1.)
    return x*x*(3.-2.*x)


def at(frames, pos):
    i = min(len(frames)-1, int(pos))
    if i == len(frames)-1 or pos == i: return frames[i]
    return Image.blend(frames[i], frames[i+1], pos-i)


class LightKey:
    def __init__(self, width, height):
        self.size = (width, height)
        self.thumb = (205, max(96, round(205*height/width)))
        x = np.linspace(-.5,.5,self.thumb[0],dtype=np.float32)
        y = np.linspace(-.5,.5,self.thumb[1],dtype=np.float32)
        self.x,self.y = np.meshgrid(x,y)

    def luma(self, picture):
        small = picture.resize(self.thumb, Image.Resampling.BILINEAR).convert('L').filter(ImageFilter.GaussianBlur(2.5))
        return (np.asarray(small,dtype=np.float32)/255.-.42)

    def mask(self, kind, t, left, right):
        x,y=self.x,self.y
        a,b=self.luma(left),self.luma(right)
        # High values of order change later. Shapes remain sourced from the
        # actual imagery; there are no moving cards, drawn props or light leaks.
        if kind=='threshold':
            # The door's dark opening gives way before the glass and outer walls.
            order=.48*np.abs(x-.01)+.055*y+.12*a-.12*b-.095; spread=.62
        elif kind=='gallery':
            # The outgoing railing and the approaching shelf converge just right of centre.
            order=.32*np.abs(y+.09-.32*x)-.17*x+.085*a-.15*b; spread=.65
        elif kind=='tower': order=.19*(a-b)-.06*y; spread=.64
        elif kind=='glass': order=.25*x-.22*b+.10*a; spread=.64
        elif kind=='rail': order=-.25*y+.27*x-.12*b; spread=.52
        elif kind=='left': order=-.46*x-.13*b; spread=.56
        elif kind=='red':
            lp=np.asarray(left.resize(self.thumb,Image.Resampling.BILINEAR),dtype=np.float32)
            warmth=(lp[:,:,0]-lp[:,:,2])/255.
            order=-.31*x-.27*warmth-.17*b; spread=.58
        elif kind=='reflection': order=.24*y-.30*b+.13*a; spread=.64
        elif kind=='amber': order=.17*x-.28*b+.16*a; spread=.64
        elif kind=='page': order=.28*x+.24*y-.36*a-.18*b; spread=.44
        elif kind=='shelf': order=.22*y-.13*x-.12*b; spread=.55
        elif kind=='rack': order=.09*x-.13*b; spread=.80
        else:
            # These separate viewpoints place the outgoing tower deck high in
            # the sky, and the night deck lower. Develop the sky from the top
            # down so the first silhouette is gone before the second resolves.
            order=np.clip(.94*y-.075+.07*a-.07*b,-.37,.35); spread=.32
        # The overlap begins and ends with untouched source frames, even at the
        # brightest/darkest pixel or the furthest edge of a portrait edition.
        if kind!='twilight':order=np.clip(order,-.26,.26)
        weight=smooth(.5+(t-.5-order)/spread)
        mat=Image.fromarray(np.rint(weight*255).astype('uint8'))
        return mat.resize(self.size,Image.Resampling.BILINEAR)

    def compose(self, frames, count, kind):
        before,after=frames[:count],frames[count:]
        for i in range(len(frames)):
            if i==0 or i==len(frames)-1:
                yield frames[i];continue
            t=i/(len(frames)-1)
            # Velocity is continuous at the untouched part of either shot.
            a=at(before,(len(before)-1)*(2*t-t*t))
            b=at(after,(len(after)-1)*t*t)
            if kind=='tower':
                z=1.+.14*t*t
                w,h=a.size
                anchor=(.537,.76) if w>h else (.50,.76)
                bw,bh=w/z,h/z
                lx,ty=(w-bw)*anchor[0],(h-bh)*anchor[1]
                a=a.transform(a.size,Image.Transform.EXTENT,(lx,ty,lx+bw,ty+bh),Image.Resampling.BILINEAR)
            if kind in ('rack','reflection','glass','twilight'):
                radius={'rack':4.25,'reflection':1.7,'glass':1.55,'twilight':1.1}[kind]
                envelop=math.sin(math.pi*t)
                unit=min(self.size)/900.
                a=a.filter(ImageFilter.GaussianBlur(radius*unit*envelop*(.5+t)))
                b=b.filter(ImageFilter.GaussianBlur(radius*unit*envelop*(1.5-t)))
                if kind=='twilight':
                    # The lens briefly leaves the tiny, distant day antenna
                    # as the skyline exposure changes. Only the upper air is
                    # softened; water and lower building texture remain.
                    haze=9.*unit*math.sin(math.pi*min(t/.70,1.))**2
                    if haze>.1:
                        sky=(1.-smooth((self.y+.31)/.24))*255
                        sky=Image.fromarray(sky.astype('uint8')).resize(self.size,Image.Resampling.BILINEAR)
                        a=Image.composite(a.filter(ImageFilter.GaussianBlur(haze)),a,sky)
            yield Image.composite(b,a,self.mask(kind,t,a,b))


def grade_joins(ffmpeg, src, dest, shots, size, encode_flags, fps):
    width,height=size
    boundaries=np.cumsum([s.frames for s in shots])[:-1]
    starts={int(c-j.frames//2):(j,int(j.frames//2)) for c,j in zip(boundaries,JOINS)}
    force='expr:'+'+'.join('eq(n,'+str(x)+')' for x in boundaries)
    dec=subprocess.Popen([ffmpeg,'-nostdin','-hide_banner','-loglevel','error','-threads','3','-i',str(src),
                          '-map','0:v','-an','-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','-'],
                         stdout=subprocess.PIPE)
    enc=subprocess.Popen([ffmpeg,'-nostdin','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24',
                          '-video_size',f'{width}x{height}','-framerate',str(fps),'-i','-',
                          '-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
                          *encode_flags,'-force_key_frames',force,'-colorspace','bt709','-color_primaries','bt709',
                          '-color_trc','bt709',str(dest)],stdin=subprocess.PIPE)
    stride=width*height*3
    def source_frame():
        data=dec.stdout.read(stride)
        if len(data)!=stride:raise ValueError(f'Incomplete decoded frame in {src}')
        return data
    total=sum(s.frames for s in shots)
    key=LightKey(width,height)
    try:
        i=0
        while i<total:
            if i not in starts:
                enc.stdin.write(source_frame());i+=1;continue
            join,before=starts[i]
            frames=[Image.frombytes('RGB',size,source_frame()) for _ in range(join.frames)]
            for frame in key.compose(frames,before,join.key):enc.stdin.write(frame.tobytes())
            i+=join.frames
        if dec.stdout.read(1):raise ValueError(f'Source has additional frames: {src}')
        dec.stdout.close();enc.stdin.close()
        if dec.wait() or enc.wait():raise RuntimeError(f'Unable to render {dest}')
    finally:
        if dec.poll() is None:dec.kill();dec.wait()
        if enc.poll() is None:enc.kill();enc.wait()
