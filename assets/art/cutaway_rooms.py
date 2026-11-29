"""Small architectural interiors for the two Toronto waterfront exposures.

Coordinates within each interior use a 100 × 60 perspective study. A single
shared definitions group can serve every window in both skyline plates.
"""

from math import cos, pi, sin
from random import Random


def room_defs():
    return '''<defs>
      <linearGradient id="cnr-wall" x2=".87" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#282b32"/><stop offset=".48" stop-color="#554334"/><stop offset="1" stop-color="#302f2d"/></linearGradient>
      <radialGradient id="cnr-lamp" cx=".40" cy=".28" r=".78"><stop stop-color="#d49c55" stop-opacity=".58"/><stop offset=".54" stop-color="#9d7146" stop-opacity=".17"/><stop offset="1" stop-color="#86633c" stop-opacity="0"/></radialGradient>
      <linearGradient id="cnr-coin"><stop stop-color="#592f22"/><stop offset=".12" stop-color="#986139"/><stop offset=".29" stop-color="#d6a162"/><stop offset=".42" stop-color="#e4b775"/><stop offset=".57" stop-color="#ad8051"/><stop offset=".84" stop-color="#7d5034"/><stop offset="1" stop-color="#53382f"/></linearGradient>
      <linearGradient id="cnr-coin-top" x1="0" y1="0" x2=".80" y2="1"><stop stop-color="#9c683c"/><stop offset=".36" stop-color="#e8be7c"/><stop offset=".68" stop-color="#c8945a"/><stop offset="1" stop-color="#876346"/></linearGradient>
      <linearGradient id="cnr-copper"><stop stop-color="#563627"/><stop offset=".25" stop-color="#a86339"/><stop offset=".42" stop-color="#d99b68"/><stop offset=".75" stop-color="#a2684c"/><stop offset="1" stop-color="#563e38"/></linearGradient>
      <linearGradient id="cnr-copper-top" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#98674e"/><stop offset=".50" stop-color="#ebae7a"/><stop offset="1" stop-color="#ac785d"/></linearGradient>
      <linearGradient id="cnr-floor" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="#624b37"/><stop offset=".35" stop-color="#9a7451"/><stop offset=".72" stop-color="#614b3c"/><stop offset="1" stop-color="#282c2c"/></linearGradient>
      <linearGradient id="cnr-note"><stop stop-color="#52645a"/><stop offset=".35" stop-color="#a5ae84"/><stop offset=".85" stop-color="#a6a885"/><stop offset="1" stop-color="#657965"/></linearGradient>
      <linearGradient id="cnr-paper"><stop stop-color="#8d785b"/><stop offset=".35" stop-color="#d8c596"/><stop offset=".68" stop-color="#b29f78"/><stop offset="1" stop-color="#7e7b64"/></linearGradient>
      <linearGradient id="cnr-band"><stop stop-color="#bc9779"/><stop offset=".3" stop-color="#e5c49a"/><stop offset=".85" stop-color="#d9af88"/><stop offset="1" stop-color="#9d775f"/></linearGradient>
      <linearGradient id="cnr-enamel" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e1ba87"/><stop offset=".22" stop-color="#ccb28f"/><stop offset=".52" stop-color="#908775"/><stop offset=".56" stop-color="#a85846"/><stop offset="1" stop-color="#683e36"/></linearGradient>
    </defs>'''


def path(d, fill='none', stroke=None, weight=.5, extra=''):
    pen = f' stroke="{stroke}" stroke-width="{weight}"' if stroke else ''
    return f'<path d="{d}" fill="{fill}"{pen} {extra}/>'


def rect(x, y, w, h, fill, extra=''):
    return f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" fill="{fill}" {extra}/>'


def ellipse(x, y, rx, ry, fill, extra=''):
    return f'<ellipse cx="{x:.2f}" cy="{y:.2f}" rx="{rx:.2f}" ry="{ry:.2f}" fill="{fill}" {extra}/>'


def coin_stack(x, base, radius, count, rng, copper=False):
    """An extruded pile, with disk edges following the same oblique projection."""
    ry = radius * .255
    thick = radius * .139
    material = 'copper' if copper else 'coin'
    edge = '#83593f' if copper else '#815836'
    parts = [ellipse(x+1, base+1.15, radius+1.3, ry*.83, '#261f1e', 'opacity=".56"')]
    last_x = x
    for i in range(count):
        y = base-i*thick
        mid = x+rng.uniform(-.055,.055)*radius
        l, r = mid-radius, mid+radius
        parts.append(path(f'M{l:.2f} {y-thick:.2f} a{radius:.2f} {ry:.2f} 0 0 0 {2*radius:.2f} 0 v{thick:.2f} '
                          f'a{radius:.2f} {ry:.2f} 0 0 1 {-2*radius:.2f} 0z',f'url(#cnr-{material})'))
        parts.append(path(f'M{l:.2f} {y:.2f} a{radius:.2f} {ry:.2f} 0 0 0 {2*radius:.2f} 0','none',edge,.37))
        # Milled ridges are cropped short and compressed toward the coin edges.
        for j in range(2,17):
            theta = pi*j/18
            px, py = mid+cos(theta)*radius, y+sin(theta)*ry
            if (i+j)%4 != 0:
                parts.append(path(f'M{px:.2f} {py-.28:.2f}l.09 {-thick*.54:.2f}', 'none',
                                  '#f3c58b' if 7<j<15 else '#553d31', .24,
                                  'opacity=".60"'))
        last_x = mid
    y = base-count*thick
    parts.append(ellipse(last_x,y,radius,ry,f'url(#cnr-{material}-top)',f'stroke="{edge}" stroke-width=".39"'))
    parts.append(ellipse(last_x,y,radius*.80,ry*.74,'none','stroke="#8f653f" stroke-width=".37"'))
    parts.append(path(f'M{last_x-radius*.77:.2f} {y-ry*.30:.2f} q{radius*.42:.2f} {-ry*.79:.2f} {radius*1.05:.2f} {-ry*.50:.2f}',
                      'none','#ffe1ab',.51))
    # A shallow, irregular sprig embossed into the face. No denominations or lettering.
    parts.append(path(f'M{last_x-radius*.34:.2f} {y+ry*.2:.2f} q{radius*.24:.2f} {-ry*.48:.2f} {radius*.55:.2f} {-ry*.40:.2f} '
                      f'l{-radius*.08:.2f} {ry*.21:.2f} l{radius*.12:.2f} {ry*.04:.2f} '
                      f'l{-radius*.21:.2f} {ry*.14:.2f}z','#a27b50'))
    return ''.join(parts)


def bundle(x, y, scale, rng):
    """Three visible faces, layered fibres and one continuous paper strap."""
    p = [f'<g transform="translate({x:.2f} {y:.2f}) scale({scale:.3f})">']
    p.append(path('M0 0 26 2 40 -3 15 -5z','url(#cnr-note)','#494e43',.38))
    p.append(path('M0 0 26 2v4.4L.5 4.3z','url(#cnr-paper)'))
    p.append(path('M26 2 40 -3l-.2 4.1L26 6.4z','#827f66'))
    for i in (1, 2, 3, 3.7):
        p.append(path(f'M.5 {i:.1f}l25.4 2 13.5 -4.9','none','#605e4b',.19))
    p.append(path('M3.8 -.5 25.5 1.15 36.7 -2.8 15.3 -4.4z','none','#d0caa1',.34))
    p.append(ellipse(12.1,-1.39,3.18,.96,'none','stroke="#657362" stroke-width=".35" transform="rotate(-5 12.1 -1.39)"'))
    for j in range(3):
        p.append(path(f'M{21+j*2.1:.2f} {-2.9+j*.13:.2f}l4 .29','none','#52664f',.32))
    p.append(path('M11.1 .8 16.6 1.27 31.1 -3.67 25.6 -4.12z','url(#cnr-band)'))
    p.append(path('M11.1 .8 16.6 1.27v4.36l-5.4-.46z','#c8a782'))
    p.append(path('M11.8 .95v3.57m4.1-3.27v3.6','none','#8c6954',.25))
    p.append('</g>')
    return ''.join(p)


def coin_room(rng):
    p = []
    profile = rng.randrange(3)
    if profile == 0:
        plan = [(20,45,8,8,True),(42,43,12,14,False),(72,42,10,10,True),
                (23,50,11,4,False),(58,51,13.5,9,False),(81,51,9,3,True)]
    elif profile == 1:
        plan = [(20,44,9,6,True),(39,45,11.5,11,False),(68,44,13,15,False),
                (24,51,12,7,False),(48,51.3,9,3,True),(76,52,12,6,False)]
    else:
        plan = [(20,44,8,9,False),(44,43,11,14,True),(69,43,11,8,False),
                (22,51,11,3,True),(55,51,13.5,11,False),(80,51,9,4,False)]
    for x,y,r,count,copper in plan:
        p.append(coin_stack(x,y,r,count+rng.randint(-1,1),rng,copper))
    return ''.join(p)


def cash_room(rng):
    p = [coin_stack(78,44,9,rng.randint(7,13),rng,True)]
    for x,y,s,n in [(10,43,.85,3),(43,44,.85,2),(23,50,1.06,3),(59,51,.78,1)]:
        for i in range(n):
            p.append(bundle(x + rng.uniform(-1.2,1.2), y - i*4.1*s, s, rng))
    return ''.join(p)


def books_room(rng):
    colors = ['#77745a','#a56948','#ad805c','#6a736a','#91624b','#597075','#ccb88b','#9e8066','#877a60']
    p = [rect(8,10,52,34,'#2e2d29')]
    for sy in (25,41):
        x = 10
        while x < 57:
            width = rng.uniform(1.45,3.35); height = rng.uniform(8.2,12.8)
            color = rng.choice(colors)
            p.append(rect(x,sy-height,width,height,color))
            p.append(rect(x+.28,sy-height+.5,.3,height-.7,'#d4ae7e','opacity=".6"'))
            if width>2.0:
                p.append(rect(x+.35,sy-height+2,width-.7,.45,'#dfbc86'))
            x += width+.45
        p.append(rect(8,sy,52,1.4,'#907352'))
        p.append(rect(8,sy+1.3,52,.61,'#3a332e'))
    p.extend([rect(8.4,10,1.5,32,'#977958'),rect(32,10,1.2,32,'#866b4e'),rect(58.5,10,1.5,32,'#82694f'),
              path('M39 46 77 45l7 2-41.2 1.5z','#bb946e'),path('M43 48.4v5.1m36-6.3v5.5','none','#332e2a',1.35),
              path('M48.6 44.7q5.4-1.8 10.9-.3 3.9-1.1 9.1.1l2.9 1.5q-7.4-1.2-11 .25-5.3-1.4-12 .1z','#d9c79f'),
              path('M58.7 44.3l2 1.8','none','#826e55',.48),
              path('M77 42.5v-7.2l-3-3.4','none','#d4b286',.73),
              path('M69 34q1.8-4.3 5.8-3.2l3 3.5z','#8d9c85'),ellipse(73.5,34.2,3.9,.50,'#e5cb92')])
    return ''.join(p)


def transit_room(rng):
    p = [path('M8 47 90 45m-83 5.4 83-2.1','none','#918b79',.62),
         path('M13 30.2q.4-4.4 5.9-5.3L65 23.6l11.6 1.6q4.9.8 6.9 5.8l1.7 8.1q.1 3.4-4.5 4.5L18 47q-5.3-.2-5.3-4z','url(#cnr-enamel)','#4c433e',.72),
         path('M16 26.9l48.9-1.5 10.7 1.4m-58.6 13 60-2.4','none','#e3c69a',.55),
         path('M76 28.1q3.1.5 4.6 4l.7 2.9-5.3-.7z','#3b504d')]
    for j in range(11):
        x = 16.8+j*5.05
        if j in (3,8):
            p.append(path(f'M{x:.2f} 29.4v12.8l3.8-.1V29.2z','#544f46','#887c67',.3))
        else:
            p.append(path(f'M{x:.2f} {29.3-j*.115:.2f}l3.9-.1v6.4l-3.9.19z','#53635e'))
            p.append(path(f'M{x+.55:.2f} {29.7-j*.1:.2f}l2.5-.07','none','#a7b1a0',.36))
    p.extend([path('M44 24l6-6.5 8.7 5.5-4.4-6.6-8.1-.1','none','#a29779',.63),ellipse(25,45,3.4,2.2,'#343632'),ellipse(69,42.7,3.1,2,'#343632'),ellipse(80.2,37.4,1.25,.72,'#eac68c')])
    return ''.join(p)


def room(x, y, w, h, kind, seed):
    """Return one complete interior, sized exactly to the window opening."""
    rng = Random(seed)
    contents = {'coins': coin_room, 'cash': cash_room, 'books': books_room, 'transit': transit_room}
    p = [f'<g transform="translate({x:.3f} {y:.3f}) scale({w/100:.6f} {h/60:.6f})">',
         rect(0,0,100,60,'#262b2c'),rect(5,5,89,43,'url(#cnr-wall)'),rect(5,5,89,43,'url(#cnr-lamp)'),
         path('M0 0 8.5 6.7v35.5L0 57z','#303332'),path('M100 0 91.5 6.5v36.1L100 57z','#352f2b'),
         path('M0 56 8.5 41.6l83 0L100 55.4l-1.8 3.1H1.2z','url(#cnr-floor)'),
         path('M9 42h82M9 6.9h82','none','#a18d6c',.42),
         path('M11 8h77M11 8v31M87.8 8v32','none','#aa9273',.43,'opacity=".62"')]
    for px in (25,41,59,76):
        p.append(path(f'M{px} 8v32','none','#201f22',.39,'opacity=".5"'))
    p.append(contents[kind](rng))
    # Foreground sill and head cast narrow shadows over the occupied room.
    p.extend([path('M.6 .8H99L91.3 6.3H8.5z','#403a32'),path('M5 2h89','none','#b49972',.52),
              path('M2 55.2q45.7-1.2 96.1-1.1L99 58H1z','#46423a'),path('M2.0 55.1l95.8-1.14','none','#c8a578',.7),
              rect(0,58.0,100,2,'#242b2b'),'</g>'])
    return ''.join(p)
