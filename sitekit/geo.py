"""Plane geometry for a site: latitude/longitude <-> metres on a flat sheet around one origin.

x = metres east, y = metres north of the origin. Over a few hundred metres the error of this flat sheet is
millimetres, far below the accuracy of any map source used here. The metres-per-degree series is the standard one
(the same as the restaurant project's Site 2 build).
"""
import math


class Local:
    def __init__(self, lat0, lon0):
        self.lat0, self.lon0 = lat0, lon0
        phi = math.radians(lat0)
        self.my = 111132.92 - 559.82 * math.cos(2 * phi) + 1.175 * math.cos(4 * phi)
        self.mx = 111412.84 * math.cos(phi) - 93.5 * math.cos(3 * phi)

    def xy(self, lon, lat):
        return [round((lon - self.lon0) * self.mx, 2), round((lat - self.lat0) * self.my, 2)]

    def ll(self, x, y):
        return self.lon0 + x / self.mx, self.lat0 + y / self.my

    def bbox(self, r):
        """(south, west, north, east) in degrees for a square of half-size r metres around the origin."""
        return (self.lat0 - r / self.my, self.lon0 - r / self.mx, self.lat0 + r / self.my, self.lon0 + r / self.mx)


def area(ring):
    return sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1])) / 2


def centroid(ring):
    a = area(ring)
    if abs(a) < 1e-9:
        n = len(ring)
        return [sum(p[0] for p in ring) / n, sum(p[1] for p in ring) / n]
    cx = cy = 0.0
    for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
        k = x0 * y1 - x1 * y0
        cx += (x0 + x1) * k
        cy += (y0 + y1) * k
    return [cx / (6 * a), cy / (6 * a)]


def inside(p, ring):
    x, y = p
    c = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def tidy(ring):
    """Drop the closing point and repeated points; at least 3 points left or None."""
    out = []
    for p in ring:
        if not out or abs(p[0] - out[-1][0]) > 0.005 or abs(p[1] - out[-1][1]) > 0.005:
            out.append(p)
    if len(out) > 1 and abs(out[0][0] - out[-1][0]) <= 0.005 and abs(out[0][1] - out[-1][1]) <= 0.005:
        out.pop()
    return out if len(out) >= 3 else None


def dist_to_ring(p, ring):
    best = float('inf')
    for a, b in zip(ring, ring[1:] + ring[:1]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = dx * dx + dy * dy
        t = 0 if L == 0 else max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L))
        best = min(best, math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy))
    return best


def offset_line(line, d):
    """The polyline moved d metres to its left (negative = right), corners joined by averaging the normals."""
    n = len(line)
    if n < 2:
        return None
    out = []
    for i in range(n):
        ns = []
        for a, b in ((line[i - 1], line[i]) if i > 0 else (None, None), (line[i], line[i + 1]) if i < n - 1 else (None, None)):
            if a is None:
                continue
            dx, dy = b[0] - a[0], b[1] - a[1]
            L = math.hypot(dx, dy) or 1
            ns.append((-dy / L, dx / L))
        nx, ny = sum(v[0] for v in ns), sum(v[1] for v in ns)
        L = math.hypot(nx, ny) or 1
        nx, ny = nx / L, ny / L
        if len(ns) == 2:   # keep the offset distance at a corner: divide by cos(half the turn)
            c = max(0.5, ns[0][0] * nx + ns[0][1] * ny)
            nx, ny = nx / c, ny / c
        out.append([round(line[i][0] + nx * d, 2), round(line[i][1] + ny * d, 2)])
    return out
