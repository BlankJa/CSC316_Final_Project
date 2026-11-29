"""Draw the two City X-ray waterfront plates from a common scene (Python 3).

    python3 build_waterfront.py /tmp/waterfront

Open the resulting SVGs directly in a vector editor, or rasterize their native
3840 × 2160 canvases to produce the two WebP files delivered with the site.
The variable skyline is an editorial interpretation of Toronto from the harbour.
"""
from math import cos, sin, pi
from pathlib import Path
from random import Random
import sys

from cutaway_rooms import room, room_defs


def n(x):
    return f'{x:.2f}'.rstrip('0').rstrip('.') if not float(x).is_integer() else str(int(x))


def rect(x, y, w, h, color, opacity=1):
    return f'<rect x="{n(x)}" y="{n(y)}" width="{n(w)}" height="{n(h)}" fill="{color}" opacity="{n(opacity)}"/>'


def path(d, color, opacity=1, extras=''):
    return f'<path d="{d}" fill="{color}" opacity="{n(opacity)}" {extras}/>'


def line(x1, y1, x2, y2, color, weight=1, opacity=1):
    return f'<path d="M{n(x1)} {n(y1)}L{n(x2)} {n(y2)}" fill="none" stroke="{color}" stroke-width="{n(weight)}" opacity="{n(opacity)}"/>'


def oval(x, y, rx, ry, color, opacity=1):
    return f'<ellipse cx="{n(x)}" cy="{n(y)}" rx="{n(rx)}" ry="{n(ry)}" fill="{color}" opacity="{n(opacity)}"/>'


def gradient(id, stops, vertical=True):
    direction = 'x2="0" y2="1"' if vertical else 'x2="1" y2="0"'
    return '<linearGradient id="' + id + '" ' + direction + '>' + ''.join(f'<stop offset="{k}" stop-color="{v}"/>' for k, v in stops) + '</linearGradient>'


def defs():
    return ''.join([
        gradient('sky', [(0,'#091526'),(.28,'#192b43'),(.53,'#374962'),(.74,'#606576'),(.88,'#968075'),(1,'#b49778')]),
        gradient('lake', [(0,'#38444f'),(.09,'#35424d'),(.32,'#263846'),(.68,'#192c39'),(1,'#112331')]),
        gradient('shaft', [(0,'#121e2c'),(.27,'#455362'),(.48,'#9c9a98'),(.57,'#a6897b'),(.67,'#5f5d64'),(1,'#23303e')],False),
        gradient('deck', [(0,'#1c2a38'),(.2,'#6f686e'),(.47,'#b69b8f'),(.62,'#bca196'),(.83,'#615763'),(1,'#273343')],False),
        gradient('dome', [(0,'#212e46'),(.2,'#49546b'),(.43,'#7c7e8b'),(.55,'#828092'),(.78,'#4a5069'),(1,'#29364b')],False),
        gradient('glass', [(0,'#28404d'),(.29,'#273942'),(.61,'#1c2e39'),(1,'#142735')]),
        gradient('bronze', [(0,'#38424a'),(.44,'#343c40'),(1,'#1c2931')]),
        gradient('shadow', [(0,'#182a38'),(1,'#19242b')]),
        gradient('crown', [(0,'#958474'),(.3,'#605e5a'),(.76,'#293841'),(1,'#202b36')]),
        gradient('pier',[(0,'#414447'),(.3,'#2b363d'),(1,'#182a34')]),
        '<radialGradient id="horizon"><stop offset="0" stop-color="#e9b893" stop-opacity=".50"/><stop offset=".49" stop-color="#d6a98b" stop-opacity=".22"/><stop offset="1" stop-color="#b79988" stop-opacity="0"/></radialGradient>',
        '<radialGradient id="lamp"><stop offset="0" stop-color="#ffe1a8" stop-opacity=".86"/><stop offset=".24" stop-color="#f5bb78" stop-opacity=".36"/><stop offset="1" stop-color="#e99a52" stop-opacity="0"/></radialGradient>',
        '<radialGradient id="blueglow"><stop offset="0" stop-color="#c6d8e3" stop-opacity=".57"/><stop offset="1" stop-color="#a9cee3" stop-opacity="0"/></radialGradient>',room_defs(),
    ])


def atmosphere():
    rng = Random(97)
    p = [rect(0,0,1920,800,'url(#sky)'),oval(1470,696,804,186,'url(#horizon)')]
    # Broad fading banks behind the tighter drybrush cloud marks.
    for cx,cy,rx,ry,alpha in [(1334,598,750,85,.20),(1660,541,530,38,.12),(912,596,550,44,.16),(1550,450,510,16,.07),(388,665,480,42,.09)]:
        p.append(oval(cx,cy,rx,ry,'url(#horizon)',alpha))
    # A sparse, soft night sky. Long drybrush cloud banks pick up lake light.
    for _ in range(74):
        x, y = rng.uniform(20,1910), rng.uniform(16,445)
        r = rng.uniform(.36,.78)
        p.append(oval(x,y,r,r,'#d2d8d5',rng.uniform(.13,.40)))
    for cy,light,opacity in [(247,'#607386',.04),(336,'#8d9297',.055),(438,'#aaa4a2',.075),(483,'#ada09a',.058),(518,'#b4a39a',.06),(583,'#9d8b88',.07)]:
        for _ in range(10):
            x, y = rng.randrange(-410,1850), cy+rng.uniform(-20,20)
            w, h = rng.randrange(180,730), rng.uniform(1.8,10)
            d = f'M{n(x)} {n(y)}q{n(w*.20)} {n(-h*.85)} {n(w*.41)} {n(-h*.55)}t{n(w*.59)} {n(h*.25)}q{n(-w*.29)} {n(h*.55)} {n(-w*.50)} {n(h*.35)}t{n(-w*.50)} {n(-h*.05)}z'
            p.append(path(d,light,opacity))
    return ''.join(p)


def distant_city():
    rng = Random(63223)
    p = []
    for level in (0,1):
        x = -15
        while x < 1940:
            w = rng.uniform(11,38) if level==0 else rng.uniform(12,36)
            t = .40 + .47*x/1920
            height = rng.uniform(25,84) + t*rng.uniform(36,116) + (18 if x>1120 else -2)
            bottom = 757 - level*1.5
            y = bottom-height
            edge = rng.uniform(2,8)
            fills = ['#505563','#505965','#495664'] if level == 0 else ['#394851','#404d56','#454e56','#3a4754']
            p.append(path(f'M{n(x)} 755V{n(y+edge)}h{n(w*.22)}v{n(-edge)}h{n(w*.50)}v{n(edge*.36)}h{n(w*.28)}V755Z',rng.choice(fills)))
            p.append(line(x+w*.72,y+edge*.36,x+w-1,y+edge*.36,'#ad9984',.8,.64))
            if rng.random()<.35:
                p.append(line(x+w*.53,y,x+w*.53,y-rng.uniform(3,13),'#4e5660',.9,.93))
            gap = 6 if level else 7.0
            for yy in range(round(y+8),748,round(gap)):
                for col in range(1,int(w/5)):
                    if rng.random()<(.20 if level else .14):
                        p.append(rect(x+col*4.7,yy,rng.uniform(1.2,3.1),rng.uniform(.85,2.15),rng.choice(['#e5c29a','#d6b89b','#b2b4a7','#adb7b3']),rng.uniform(.31,.72)))
            x += w + rng.uniform(-4,7)
    return ''.join(p)


# x, width, roof, setback style, glazing, external depth, exposed interiors.
# Widths and setbacks are placed by hand. Silhouettes are shared by both plates.
BACK = [(-20,63,659,'flat',0,10,False),(63,54,627,'cap',1,12,True),(168,58,633,'stepped',2,11,True),(247,50,650,'flat',3,8,False),(321,64,595,'split',1,13,True),(403,38,644,'flat',0,8,False),(472,60,605,'round',0,10,True),(545,38,655,'tilt',3,7,False),(601,44,653,'flat',2,10,False),(669,58,608,'cap',0,12,True),(749,43,645,'flat',3,11,False),(815,49,615,'round',2,10,True),(892,45,602,'tilt',1,9,True),(944,38,635,'flat',0,8,False),(1002,47,603,'stepped',2,10,True),(1091,58,584,'flat',0,11,False),(1160,45,544,'tilt',1,9,True),(1209,40,587,'cap',3,11,True),(1288,65,496,'stepped',2,11,True),(1345,57,541,'round',1,9,True),(1377,53,469,'flat',0,13,True),(1508,66,447,'round',2,11,True),(1556,61,484,'cap',1,12,False),(1636,62,479,'split',1,13,True),(1683,56,525,'tilt',0,9,True),(1769,60,456,'cap',2,12,True),(1844,75,488,'stepped',1,15,True)]
FRONT = [(-21,61,684,'cap',1,9,True),(105,58,653,'round',2,10,True),(190,70,676,'flat',3,12,True),(290,38,673,'tilt',1,8,False),(383,57,654,'flat',2,10,True),(489,75,657,'split',0,11,True),(577,50,679,'flat',1,11,True),(720,77,652,'tilt',3,12,True),(850,62,649,'cap',2,9,True),(923,74,672,'flat',3,11,True),(1316,71,574,'round',1,11,True),(1409,91,464,'slant',2,17,True),(1501,63,559,'flat',1,13,True),(1588,96,510,'stepcone',0,16,True),(1710,82,547,'slant',3,15,True),(1816,99,556,'round',2,18,True),(1911,70,524,'stepcone',1,12,True)]


def roof_outline(x,w,top,style):
    shape={
        'flat':[(0,3),(.64,3),(.64,0),(.90,0),(.90,3),(1,3)],
        'cap':[(0,9),(.14,9),(.14,3),(.33,3),(.33,0),(.80,0),(.80,4),(.91,4),(.91,8),(1,8)],
        'stepped':[(0,18),(.13,18),(.13,10),(.25,10),(.25,3),(.45,3),(.45,0),(.76,0),(.76,6),(.88,6),(.88,13),(1,13)],
        'split':[(0,6),(.16,6),(.16,0),(.48,0),(.48,8),(.67,8),(.67,2),(.89,2),(.89,6),(1,6)],
        'round':[(0,8),(.07,5),(.20,2),(.37,0),(.70,0),(.87,2),(1,7)],
        'tilt':[(0,12),(.49,4),(.49,1),(.70,1),(.70,0),(1,0)],
        'slant':[(0,23),(.14,23),(.14,17),(.35,14),(.35,11),(.76,3),(.76,0),(.93,0),(1,3)],
        'stepcone':[(0,22),(.13,22),(.13,13),(.22,13),(.22,7),(.30,7),(.30,2),(.42,2),(.42,0),(.69,0),(.69,7),(.80,7),(.80,14),(.90,14),(.90,21),(1,21)],
    }[style]
    return [(x+a*w,top+b) for a,b in shape]


def points(pairs):
    return ' '.join(f'{n(x)},{n(y)}' for x,y in pairs)


def polygon(pairs,fill):
    return f'<polygon points="{points(pairs)}" fill="{fill}"/>'


def building(info,idx,alternate,back=False):
    x,w,y,style,glaze,dep,has_rooms=info
    bottom=748 if back else 753
    rng=Random(64271+idx*163)
    roof=roof_outline(x,w,y,style)
    front=roof+[(x+w,bottom),(x,bottom)]
    backfill=['#354754','#36434b','#3c454a','#35424d'][glaze]
    facefill=['url(#glass)','url(#bronze)','url(#bronze)','url(#glass)'][glaze]
    face_id=f'front{idx}'
    clip=f'url(#{face_id})'
    p=[f'<g id="tower-{idx}"><defs><clipPath id="{face_id}"><polygon points="{points(front)}"/></clipPath></defs>']
    side=[roof[-1],(x+w+dep,roof[-1][1]+dep*.42),(x+w+dep,bottom-3),(x+w,bottom)]
    p.append(polygon(side,'#293640' if back else 'url(#shadow)'))
    p.append(polygon(front,backfill if back else facefill))
    p.append(f'<g clip-path="{clip}">')
    # Refracted sky appears in broad offset sections of the curtain wall.
    p.append(polygon([(x-w*.15,y),(x+w*.45,y),(x+w*.79,bottom),(x+w*.57,bottom)],'#4c555c' if back else '#3d4e55'))
    p.append(polygon([(x+w*.47,y),(x+w*.63,y),(x+w*.94,bottom),(x+w*.84,bottom)],'#4a5054' if back else '#3b4547'))
    rowgap=rng.uniform(5.3,8.5) if back else rng.uniform(6.3,8.8)
    cols=round(w/(rng.uniform(4.8,7.8)))
    bay=(w-2)/cols
    floor_count=int((bottom-y-2)/rowgap)
    lights=['#e6c59c','#dab88f','#c6a98d','#9faeb1','#b6beb2','#edce99','#899b9f','#987f70']
    for rowidx in range(floor_count):
        yy=y+4+rowidx*rowgap
        p.append(line(x+1,yy+rowgap*.7,x+w,yy+rowgap*.7,'#16262f' if not back else '#2c3c45',rng.uniform(.65,1.22),.88))
        floorlit=rng.uniform(.13,.50) + (.13 if rowidx%11==3 else 0)
        if glaze==1 and rowidx%3==0:
            p.append(line(x+1,yy+rowgap*.82,x+w-1,yy+rowgap*.82,'#9e9782',.65,.39))
        if not back and rowidx % (7+glaze)==3:
            suite_col=rng.randrange(0,max(1,cols//2)); suite_w=bay*rng.uniform(2.3,max(2.4,cols*.52))
            p.append(rect(x+suite_col*bay+1,yy-.30,suite_w,rowgap*.51,'#d0a07d',.50))
            p.append(line(x+suite_col*bay+1,yy-.40,x+suite_col*bay+suite_w,yy-.40,'#e6c18e',.56,.67))
        for col in range(cols):
            xx=x+2+col*bay
            if rng.random()<floorlit:
                ww=bay*rng.uniform(.45,.84)
                hh=rowgap*rng.uniform(.34,.54)
                p.append(rect(xx,yy,ww,hh,rng.choice(lights),rng.uniform(.38,.84) if back else rng.uniform(.46,.9)))
                if not back and hh>3 and rng.random()<.33:
                    p.append(rect(xx,yy+hh*.73,ww,hh*.23,'#605d54',rng.uniform(.25,.6)))
            elif not back and rng.random()<.38:
                p.append(rect(xx,yy,bay*.75,rowgap*.45,'#53666b',rng.uniform(.19,.48)))
    for col in range(1,cols):
        xx=x+1+col*bay
        p.append(line(xx,y,xx,bottom,'#172932',.65,.61))
        if col%3==0: p.append(line(xx+.7,y,xx+.7,bottom,'#798685',.53,.53))
    # Every chamber is inside a real wall plane, under the same slab and pier.
    if alternate and has_rooms:
        rr=Random(791+idx)
        gap=4.8 if not back else 4
        height=min(63 if not back else 45,max(17,w*.54))
        yy=bottom-gap-height
        counter=0
        while yy > y + (16 if back else 19):
            kind=rr.choices(['coins','cash','books','transit'],weights=[.52,.25,.17,.06])[0]
            if x==1409 and counter in (2,3): kind='coins'
            if x==1501 and counter==1: kind='cash'
            if x==1588 and counter==1: kind='books'
            p.append(room(x+3,yy,w-6,height,kind,idx*43+counter*37))
            # Warm slab cap stays behind the opaque foreground stanchions.
            p.append(line(x+3,yy+height+1,x+w-3,yy+height+1,'#93836c',1,.75))
            counter+=1
            yy-=height+gap
        p.append(line(x+3,y,x+3,bottom,'#24313a',2,.95))
        p.append(line(x+w-2,y,x+w-2,bottom,'#14232d',2.4,.94))
    p.append('</g>')
    # The side elevation remains unaltered between exposures.
    for jj in range(1,int((bottom-roof[-1][1]-8)/rowgap)):
        yy=roof[-1][1]+5+jj*rowgap
        p.append(line(x+w,yy,x+w+dep,yy+dep*.39,'#434c51',.65,.76))
        if rng.random()<.24:
            p.append(line(x+w+dep*.2,yy-1.6,x+w+dep*.61,yy+dep*.18-1.6,'#cbb497',1.65,.54))
    p.append(f'<polyline points="{points(roof)}" fill="none" stroke="{("#9c998e" if back else "#b0a394")}" stroke-opacity=".72" stroke-width="1.1"/>')
    p.extend([line(x+.6,roof[0][1],x+.6,bottom,'#87908c',1.1,.65),line(x+w,roof[-1][1],x+w,bottom,'#121f26',1.4,.95),line(x+w+dep,roof[-1][1]+dep*.42,x+w+dep,bottom-3,'#727879',.7,.55)])
    if not back and style in ('slant','stepcone','round'):
        rx=roof[len(roof)//2][0]
        yy=min(z for xx,z in roof)
        p.extend([line(rx,yy,rx,yy-9,'#3f4852',1.2),oval(rx,yy-9,.9,.62,'#d89c81',.90)])
    p.append('</g>')
    return ''.join(p)


def cn_tower():
    # A tapering tripod, the circular main pod and SkyPod, then the segmented mast.
    p=['<g id="cn-tower" transform="translate(1258,0)">']
    p.append(path('M-22 749C-14 673-9 593-7.4 507L-5.8 364L6.4 364L8.6 507C10.6 609 16 679 24 749Z','url(#shaft)'))
    p.append(path('M-14 746Q-5 604-2.8 448L-3 372L.2 367L-.9 505Q-4 673-5 749Z','#263742',.9))
    p.append(path('M5.4 369L6.3 456Q11 658 21 749H9Q4 591 4.5 523Z','#4c505a',.8))
    p.append(path('M3.8 366Q3.8 581 12.5 748H8.5Q2.1 531 2.2 366Z','#b0a698',.87))
    for yy in range(392,743,8):
        yy2=(yy-375)/370
        p.append(line(-5.3-12*yy2**2,yy,5.7+11*yy2**2,yy-.25,'#263742',.34,.45))
    p.append(path('M-7.0 366L-10.4 361L-15.4 358.4L-20.8 355.3L-23.2 350.1L-21.8 346.9L-18.8 345.1L-15.7 338.7L-12.0 335.8L-10.6 331.4L-6.5 329.3L6.4 329.3L11.2 331.4L12.0 335.5L16.2 338.7L18.8 344.6L22.0 346.3L23.0 350.2L21.2 355.3L16.4 358.0L12.3 359.7L7.0 366Z','url(#deck)'))
    p.extend([oval(0,343,17.7,2.3,'#1a2b35'),oval(0,346,21.2,2.1,'#8f7275'),oval(0,348.5,22.7,1.4,'#efd7ae'),oval(0,350.8,22.1,1.7,'#382f39'),oval(0,353,21.6,1.2,'#ecc19c'),oval(0,356.3,18.4,.9,'#82747c'),oval(-1.2,339.4,16.2,1.6,'#d7bb93')])
    for j in range(-8,9):
        p.append(line(j*2.14,340.7,j*2.14+.2,344.7,'#26313e',.60,.95))
    p.append(path('M-4.4 331L-3.6 293L-3.2 280L-1.8 241L-1.45 222L1.65 222L2.25 241L3.5 279L4.5 331Z','url(#deck)'))
    p.append(path('M-3.3 327L-2.6 278L-1.7 249L-.5 249L.1 329Z','#ad8493',.90))
    p.extend([oval(.1,261,4.5,1.4,'#827f85'),rect(-3,256.2,6,4.0,'#696771'),oval(0,256,3.7,1.1,'#b39c91')])
    for k in range(9):
        yy=144+k*10.6
        ww=.50+k*.115
        p.append(rect(-ww,yy,ww*2,11.3,'#a2a0a2' if k%2 else '#675e6b'))
    p.extend([line(0,144,0,137,'#b7a391',.85),oval(0,136.7,.95,.69,'#e3a68b'),line(-.7,177,-.7,245,'#a69c98',.55,.8),oval(-.8,350,36,10,'url(#lamp)',.31)])
    p.append('</g>')
    return ''.join(p)


def dome():
    p=['<g id="rogers-centre">']
    p.append(path('M962 736Q976 727 991 717C1014 696 1037 681 1066 676C1103 669 1141 684 1175 709Q1192 722 1199 736L1194 745L969 745Z','url(#dome)'))
    p.append(path('M965 734Q1006 686 1062 677Q1125 663 1194 728Q1133 678 1072 681Q1009 689 977 734Z','#ac9db0',.8))
    p.append(path('M966 734Q1014 694 1080 684Q1137 678 1193 734L1196 740H966Z','#5a667e',.56))
    for xx,cy in [(986,706),(1005,694),(1028,684),(1051,678.5),(1077,675.4),(1102,676.5),(1128,682),(1150,693),(1170,705)]:
        p.append(path(f'M{xx} 735Q{n(xx+(1080-xx)*.28)} {n(cy+3)} 1083 675.5', 'none',.7,'stroke="#3f4a5e" stroke-width="1.45"'))
    p.append(path('M965 733Q1073 727 1196 735L1195 741Q1082 735 967 742Z','#818998'))
    p.append(path('M963 738Q1078 732 1198 738L1195 751H963Z','#36404d'))
    for xx in range(974,1188,6):
        p.append(rect(xx,740,3.3,3.8,'#caa78e',.86 if xx%4 else .42))
    p.append(line(978,745.8,1187,745,'#c1a383',1.1,.78))
    p.append('</g>')
    return ''.join(p)


def promenade():
    rng=Random(4127)
    p=['<g id="shoreline">']
    p.append(path('M-20 746Q388 750 598 745T1010 748T1443 745T1945 740V768H-20Z','#344044'))
    x=-10
    while x<1940:
        w=rng.uniform(12,42); yy=rng.uniform(738,752)
        p.append(path(f'M{n(x)} 760v{n(yy-760)}l{n(w*.42)} -1.8l{n(w*.48)} .3l{n(w*.1)} 1.3v{n(760-yy)}z',rng.choice(['#354044','#3e4544','#48504d','#484b46'])))
        for j in range(2,int(w-2),5):
            if rng.random()<.48:
                p.append(rect(x+j,yy+2,rng.uniform(1.4,3.6),rng.uniform(1.5,3.7),rng.choice(['#edcb96','#d7bd91','#bca17f']),rng.uniform(.48,.85)))
        x+=w+rng.uniform(-3.5,1.5)
    p.append(path('M0 755Q201 758 373 753T776 754T1155 754T1549 747T1920 746V766H0Z','#2c3940'))
    # A discontinuous pier edge and street-level light pools locate the waterline.
    piers = [(0,765,165,762),(165,762,330,763),(330,763,560,760),(560,760,750,762),(750,762,930,762),(930,762,1120,759),(1120,759,1285,758),(1285,758,1485,755),(1485,755,1670,755),(1670,755,1920,752)]
    for a,b,c,d in piers:
        p.append(line(a,b,c,d,'#92928a',1.6,.85)); p.append(line(a,b+2.8,c,d+2.8,'#14252b',3,.95))
    for x in range(8,1920,11):
        xx=x+rng.uniform(-4,4); y=760-6*x/1920+rng.uniform(-2.9,2.4)
        if rng.random()<.12:
            p.append(line(xx,y,xx,y-rng.uniform(3,8),'#516065',.9,.9)); y-=4
        p.append(oval(xx,y,rng.uniform(3,13),rng.uniform(2,6),'url(#lamp)',rng.uniform(.34,.84)))
        p.append(oval(xx,y,rng.uniform(.5,1.6),rng.uniform(.4,.83),rng.choice(['#f2d5a1','#e6be8c','#d8c9ac']),rng.uniform(.60,1)))
    p.append('</g>');return ''.join(p)


def water():
    rng=Random(4200)
    p=['<g id="lake-ontario">',path('M0 764Q570 760 938 763Q1530 752 1920 753V1080H0Z','url(#lake)')]
    # Independent ripples get longer and more widely separated nearer the eye.
    for _ in range(3950):
        d=rng.random()**1.35; y=757+d*326
        x=rng.uniform(-60,1930)
        if y<765-12*x/1920: continue
        w=(2.1+d*28)*rng.uniform(.20,2.4); bend=(d+.15)*rng.uniform(-.8,.8)
        color=rng.choice(['#0e212f','#152b38','#61717a','#596c78','#415460'])
        p.append(path(f'M{n(x)} {n(y)}q{n(w*.22)} {n(bend)} {n(w*.53)} {n(bend*.62)}t{n(w*.47)} {n(-bend*.4)}q{n(-w*.42)} {n(.25+d*.30)} {n(-w)} {n(-bend*.22)}z',color,rng.uniform(.08,.35)))
    # Broken threads are reflected facade light, with subtler distant strips
    # and a soft diffuse trail below the observation ring and stadium.
    pools=[(72,16,69),(163,11,50),(338,22,110),(408,14,67),(498,19,90),(650,10,73),(703,19,68),(776,15,104),(882,18,129),(967,11,83),(1071,45,128),(1177,13,89),(1257,14,204),(1325,12,121),(1410,9,106),(1450,28,189),(1525,19,125),(1618,30,163),(1729,22,121),(1836,27,165),(1900,20,109)]
    for i,(cx,width,length) in enumerate(pools):
        color='#a6a2b3' if i in (10,12) else ['#b39275','#b79b7b','#bdac8a','#a6aaa3'][i%4]
        for j in range(int(length*1.5)):
            d=rng.random()**1.68
            yy=764-11*cx/1920+d*length
            xx=cx+rng.gauss(0,width*(.15+.47*d))+sin(d*11+i)*width*.15*d
            ww=(.65+d*5.9)*rng.uniform(.3,2.2)
            p.append(oval(xx,yy,ww,rng.uniform(.20,.52)*(1+d*.5),color,(1-d)*rng.uniform(.10,.62)+.04))
    return ''.join(p)+'</g>'


def harbour_architecture():
    # Queen's Quay's warm brick mill and its harbour sheds give the illuminated
    # glass a much smaller, human scale at the water. Tiny railings and lamp
    # pools are all on the quay side of the moving ferry's waterline.
    rng=Random(508)
    p=['<g id="harbour-quay">']
    for x,y,w,nfloors in [(13,726,94,3),(261,716,88,4),(445,722,72,3),(790,728,104,2),(910,719,68,4),(1190,728,51,3),(1269,729,65,2),(1654,715,95,4),(1856,723,65,3)]:
        p += [rect(x,y,w,752-y,'#4d4644'),polygon([(x,y),(x+8,y-4),(x+w+5,y-4),(x+w,y)],'#737074'),polygon([(x+w,y),(x+w+5,y-4),(x+w+5,748),(x+w,752)],'#2c3339')]
        for fy in range(nfloors):
            yy=y+3+fy*5.2
            p.append(line(x,yy+3.7,x+w,yy+3.7,'#282e31',.68,.83))
            for i in range(int((w-3)/4.8)):
                xx=x+3+i*4.7; on=rng.random()<.54
                p.append(rect(xx,yy,2.4,2.8,'#c68458' if on else '#283b43',.95))
                if on:p.append(rect(xx+.4,yy+.4,1.5,.76,'#edd5a1',.9))
        p.extend([line(x,y+.5,x+w,y+.5,'#d0af89',.8,.8),line(x+w*.2,y-3,x+w*.2,y-11,'#484a49',2.65,.93)])
    # Low, stepped ferry-terminal canopy with thin diagonal trusses.
    for x,y,w in [(177,741,68),(555,739,89),(695,739,70),(968,739,95),(1500,735,94)]:
        p.append(path(f'M{x} {y+3}l{n(w*.31)} -7h{n(w*.55)}l{n(w*.14)} 5z','#829096',.92))
        p.append(line(x,y+3,x+w,y+1,'#d2c7aa',.92,.87))
        for i in range(1,7):
            xx=x+i*w/7
            p.append(line(xx,y+2,xx,751,'#3a403f',1.4,.94));p.append(line(xx,y+2,xx+3.4,y+4.8,'#a59e84',.6,.83))
    # Street trees and spars are silhouettes, distinct from the warm windows.
    for x in [114,128,146,175,224,244,348,367,375,525,534,639,661,672,772,810,890,913,1239,1247,1344,1360,1480,1617,1640,1739,1786,1802,1843,1860]:
        ht=rng.uniform(3.5,6);yy=rng.uniform(747.3,750.4)
        p.append(line(x,yy-2,x,yy+4,'#292f31',1))
        p.append(oval(x,yy-ht,ht*.72,ht,'#344142',.98));p.append(oval(x-ht*.45,yy-ht*.82,ht*.45,ht*.62,'#44504a',.9))
    for x in (579,587,679,896,902,1386,1394,1760):
        h=rng.uniform(10,20);p.extend([line(x,752,x-1,752-h,'#768385',.8,.88),line(x-1,752-h+3,x+4,751,'#526168',.5,.81)])
    return ''.join(p)+'</g>'


def landmark_crowns():
    # The gilded stepped crown and thin service roofs punctuate the financial
    # district's uneven silhouette. Their dark towers are partially occluded
    # by the nearer glass buildings in both views.
    p=['<g id="financial-district-roofs">']
    rng=Random(271934)
    # First Canadian Place: pale, uninterrupted horizontal spandrels, with a
    # dark recessed corner and an offset mechanical roof, above the glass city.
    x,y,w=1407,362,63
    p.extend([rect(x,y,w,350,'#677078'),rect(x+3,y+1,w-8,350,'#82878b'),polygon([(x+w,y),(x+w+15,y+4),(x+w+15,719),(x+w,719)],'#495561'),rect(x+w-7,y+1,6,349,'#424f59')])
    for j in range(56):
        yy=y+3+j*5.3
        p.append(rect(x+2,yy,w-10,2.6,'#4e5c67'))
        p.append(line(x+1,yy+3.3,x+w-8,yy+3.3,'#acaca5',.8,.93))
        for k in range(8):
            if rng.random()<.28: p.append(rect(x+4+k*6.2,yy+.4,rng.uniform(2.0,4.4),1.45,'#c8b89c',rng.uniform(.6,.94)))
        p.append(line(x+w,yy+3,x+w+15,yy+6.8,'#879093',.65,.84))
    p.extend([rect(x+1,y-2,w-9,2,'#a1a3a0'),rect(x+11,y-3.5,23,1.5,'#a1a5a3'),line(x+2,y,x+2,699,'#c1b4a4',.8,.79)])
    for xx,top in [(x+8,y-11),(x+40,y-17)]:p.append(line(xx,y-2,xx,top,'#727d82',.85,.85))
    # Toronto-Dominion Centre's black Miesian steel and bronze glass.
    for x,y,w in [(1332,447,39),(1353,415,35)]:
        p += [rect(x,y,w,292,'#26333e'),polygon([(x+w,y),(x+w+9,y+3),(x+w+9,713),(x+w,717)],'#202c34'),line(x,y,x+w,y,'#98918a',.9)]
        for yy in range(y+4,707,5):
            p.append(line(x+1,yy,x+w-1,yy,'#536069',.8,.75))
            for k in range(1,w-4,4):
                if rng.random()<.20:p.append(rect(x+k,yy-2,2.2,1.65,'#c4ad8d',.82))
        for k in range(1,w-1,3):p.append(line(x+k,y+1,x+k,714,'#18252d',.95,.96))
    # The two faceted gold-glass Royal Bank Plaza towers. Angular bays pick
    # up reflected sky on one face and the warm harbour on the adjacent face.
    for x,y,w in [(1681,412,54),(1731,449,44)]:
        p.append(rect(x,y+3,w,282,'#685c52'))
        for k in range(6):
            xx=x+k*w/6; ww=w/6
            roof=y+abs(k-2)*1.38
            p.extend([polygon([(xx,roof+2),(xx+ww*.56,roof),(xx+ww*.56,700),(xx,704)],['#a58b69','#9c876e','#a58b67'][k%3]),polygon([(xx+ww*.56,roof),(xx+ww,roof+2.2),(xx+ww,704),(xx+ww*.56,700)],['#5e615e','#70675b','#5e6061'][k%3]),line(xx+ww*.56,roof,xx+ww*.56,702,'#b5a486',.62,.87)])
        for yy in range(y+8,691,5):
            p.append(line(x,yy,x+w,yy,'#594f47',1.15,.85))
            for j in range(2,w-2,5):
                if rng.random()<.2:p.append(rect(x+j,yy-1.9,3.0,1.2,'#d7b98b',rng.uniform(.66,.95)))
    # A red-granite shaft with the deep, stepped V recognizable at King & Bay.
    x,y,w=1584,387,66
    outline=[(x,718),(x,y+2),(x+10,y),(x+13,y+5),(x+17,y+5),(x+17,y+9),(x+21,y+9),(x+21,y+13),(x+26,y+13),(x+26,y+18),(x+33,y+22),(x+39,y+18),(x+39,y+13),(x+44,y+13),(x+44,y+8),(x+49,y+8),(x+49,y+4),(x+55,y+4),(x+58,y),(x+w,y+3),(x+w,718)]
    p.extend([polygon(outline,'#76605e'),polygon([(x+w,y+3),(x+w+10,y+6),(x+w+10,716),(x+w,718)],'#493f43'),polygon([(x+16,y+10),(x+33,y+24),(x+49,y+9),(x+41,577),(x+33,657),(x+25,574)],'#4f494f')])
    for yy in range(y+25,710,5):
        p.append(line(x+1,yy,x+w-1,yy,'#49474d',1.05,.87))
        for j in range(2,w-2,5):
            if rng.random()<.22:p.append(rect(x+j,yy-2.5,2.8,1.7,'#c0a082',.83))
    for j in [1,7,14,20,47,53,60,65]: p.append(line(x+j,y+23,x+j,711,'#a08578',.57,.79))

    points1=[(1502,716),(1502,458),(1511,458),(1511,449),(1521,449),(1521,438),(1533,438),(1533,427),(1548,427),(1548,416),(1565,402),(1577,407),(1577,718)]
    p += [polygon(points1,'#34414a'),polygon([(1565,402),(1577,407),(1577,717),(1566,717)],'#263640'),line(1548,416,1565,402,'#d0b28f',1.6,.90)]
    for i in range(4):
        x,y,w=1502+i*10.6,458-i*10.25,12.5
        p.extend([line(x,y,x+w,y,'#d8b280',1.7,.93),line(x,y+2.4,x+w,y+2.4,'#785e52',1,.92),line(x+w,y,x+w,y-8.5,'#b39a75',.85,.90)])
    for i in range(9):
        x=1547+i*2.2;y=417-i*1.6
        p.append(line(x,y,x,448,'#9d9585',.67,.77))
    p += [line(1568,404.3,1568,390,'#56616b',.95,.93),oval(1568,390,.85,.6,'#e6a189',.85)]
    for x,y,w in [(1350,490,29),(1727,505,34),(1866,467,44)]:
        p.append(rect(x,y,w,65,'#414d53'))
        p.extend([polygon([(x-2,y),(x+3,y-3),(x+w+1,y-3),(x+w,y)],'#8f938b'),line(x+2,y+1,x+w-2,y+1,'#d1ae7e',.8,.92)])
        for i in range(3,int(w)-2,3):p.append(line(x+i,y+3,x+i,y+11,'#303e46',.75,.95))
    p.append('</g>');return ''.join(p)


def western_quay():
    p=['<g id="bathurst-quay-silos">']
    # Bathurst Quay's elevator headhouse, gently rounded concrete bins and
    # low gallery break the otherwise glassy silhouette west of the stadium.
    x,y=238,701
    p.append(rect(x-10,y-53,17,96,'#646965'))
    p.append(polygon([(x+7,y-53),(x+14,y-49),(x+14,748),(x+7,749)],'#454d50'))
    p.extend([rect(x-9,y-62,19,10,'#777a73'),polygon([(x-11,y-62),(x-5,y-66),(x+10,y-64),(x+12,y-61)],'#96968b')])
    for j in range(4):p.append(rect(x-7+j*4,y-59,2.1,3.5,'#404a4d'))
    for j in range(8):
        xx=x+11+j*6.8
        p.extend([rect(xx,y,7.6,46,'#71766e'),rect(xx,y,1.3,46,'#8b8c7d'),rect(xx+5.2,y,2.1,46,'#515d5c'),oval(xx+3.7,y,3.8,1.15,'#a19d88')])
    p.extend([rect(x+9,y-3.2,59,2.95,'#8c8d7d'),rect(x+13,y-5,50,2.1,'#596669')])
    for j in range(9):p.append(line(x+11+j*6.7,y-3.5,x+11+j*6.7,y-6.4,'#687573',.57,.87))
    p.append(line(x+10,y-6.1,x+66,y-6.1,'#8c9386',.55,.9))
    # Harbourfront Centre's chimney and low former industrial wing.
    xx=1116
    p += [rect(xx-38,732,61,16,'#574941'),polygon([(xx+2,734),(xx+4,672),(xx+9,672),(xx+11,735)],'#7a5f51'),polygon([(xx+7.8,672),(xx+10,672),(xx+12,735),(xx+10,735)],'#51443e'),rect(xx+2.7,669.7,8,3.4,'#695446'),line(xx+4,671,xx+9,671,'#a3876e',.78,.91)]
    for yy in range(684,726,8):p.append(line(xx+4.2,yy,xx+9,yy,'#4d433d',.55,.8))
    p.append('</g>');return ''.join(p)


def write_pair(directory):
    directory.mkdir(parents=True,exist_ok=True)
    sky=atmosphere(); distance=distant_city(); tower=cn_tower(); stadium=dome(); shore=promenade(); lake=water()
    for alternate,name in ((False,'waterfront-night'),(True,'waterfront-xray')):
        layers=['<svg xmlns="http://www.w3.org/2000/svg" width="3840" height="2160" viewBox="0 0 1920 1080">',f'<title>Toronto harbour at blue hour · {"municipal interior cutaway" if alternate else "exterior"}</title>','<defs>',defs(),'</defs>',sky,distance,landmark_crowns()]
        for i,info in enumerate(BACK): layers.append(building(info,i,alternate,True))
        layers += [tower,stadium]
        for i,info in enumerate(FRONT,100): layers.append(building(info,i,alternate))
        layers += [western_quay(),shore,harbour_architecture(),lake,'</svg>']
        (directory/(name+'.svg')).write_text('\n'.join(layers),encoding='utf-8')


if __name__=='__main__':
    write_pair(Path(sys.argv[1]) if len(sys.argv)>1 else Path.cwd())
