import sys
from pathlib import Path
from collections import deque
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / '.tools/python'))
from PIL import Image, ImageDraw

source = Image.open(sys.argv[1]).convert('RGBA')
# Explicit illustration-only rectangles in the 1536x1024 reference, excluding captions and dividers.
rows = [(9,150),(199,331),(373,513),(551,679),(721,847),(887,985)]
cols = [(385,529),(623,784),(833,1017),(1080,1250),(1295,1503)]
species = ['cat','dog','fox','dragon','rabbit','owl']
actions = ['idle','blink','happy','studying','play']
root = Path(__file__).resolve().parents[1] / 'public/pets'
thumbs = []
for row, name in enumerate(species):
    crops = []
    for col, action in enumerate(actions):
        left,right = cols[col]
        top,bottom = rows[row]
        box = tuple(round(v*s) for v,s in zip((left,top,right,bottom),(source.width/1536,source.height/1024)*2))
        crop = source.crop(box)
        # Flood only the pale background connected to the perimeter; preserve interior highlights.
        px = crop.load(); w,h = crop.size
        pending = deque([(x,y) for x in range(w) for y in (0,h-1)] + [(x,y) for y in range(h) for x in (0,w-1)])
        seen = set()
        while pending:
            x,y = pending.popleft()
            if (x,y) in seen or not (0 <= x < w and 0 <= y < h): continue
            seen.add((x,y))
            r,g,b,a = px[x,y]
            if min(r,g,b) < 225: continue
            px[x,y] = (r,g,b,0)
            pending.extend(((x-1,y),(x+1,y),(x,y-1),(x,y+1)))
        crops.append(crop)
    # Same source-pixel scale for every pose within a species; center on a shared baseline.
    scale = min(1.15, 200/max(c.width for c in crops), 165/max(c.height for c in crops))
    for action,crop in zip(actions,crops):
        crop = crop.resize((round(crop.width*scale),round(crop.height*scale)),Image.Resampling.LANCZOS)
        canvas = Image.new('RGBA',(240,200))
        canvas.alpha_composite(crop,((240-crop.width)//2,180-crop.height))
        dest = root/name/f'{action}.webp'
        dest.parent.mkdir(parents=True,exist_ok=True)
        canvas.save(dest,'WEBP',quality=90,method=6)
        tile = Image.new('RGB',(240,225),'#eee8ff'); tile.paste(canvas,(0,0),canvas)
        ImageDraw.Draw(tile).text((8,205),f'{name}: {action}',fill='black')
        thumbs.append(tile)
contact = Image.new('RGB',(1200,1350),'white')
for i,tile in enumerate(thumbs): contact.paste(tile,((i%5)*240,(i//5)*225))
contact.save(root/'extraction-preview.jpg')
print('Exported 30 WebP poses')
