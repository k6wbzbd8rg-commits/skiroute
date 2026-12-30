"""Höhenmodell der Schweiz (Terrain Tiles bei AWS, z12, etwa 26 m) nach hoehe12.npy laden. Im Arbeitsordner starten."""
import io, json, math, urllib.request, numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
Z = 12; T = lambda lon, lat: (int((lon + 180) / 360 * 2 ** Z), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** Z))
(x0, y0), (x1, y1) = T(5.7, 48.0), T(10.7, 45.6)
M = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.int16)
def one(t):
    x, y = t
    for k in range(5):
        try: b = urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png', timeout=30).read(); break
        except Exception as e:
            if k == 4: raise
    a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.int32)
    M[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] - 32768
with ThreadPoolExecutor(24) as p: list(p.map(one, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]))
np.save('hoehe12.npy', M); json.dump([x0, y0], open('hoehe12.json', 'w')); print(M.shape, M.max())
