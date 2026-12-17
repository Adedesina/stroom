"""Parcel and context sources. A parcel source is one county's (or city's) own GIS service: there is no free
national parcel map in the US, so each place gets an adapter. Each adapter translates its own field names into the
same common terms (see franklin_oh.py for the full set of functions), so normalize.py never sees a county's fields.
OpenStreetMap is the worldwide fallback for buildings, roads and sidewalks. Add a county: write an adapter, list it here."""
from . import franklin_oh, hamilton_oh, cook_il, harris_tx

PARCEL_SOURCES = [franklin_oh, hamilton_oh, cook_il, harris_tx]
BY_KEY = {s.__name__.split('.')[-1]: s for s in PARCEL_SOURCES}


def source_at(lat, lon):
    return next((s for s in PARCEL_SOURCES if s.covers(lat, lon)), None)


def parcel_source_for(fips, lat, lon):
    for s in PARCEL_SOURCES:
        if (fips and fips in s.FIPS) or (not fips and lat is not None and s.covers(lat, lon)):
            return s
    return None


def source_for_parcel_id(pid):
    return next((s for s in PARCEL_SOURCES if s.PARCEL_ID.fullmatch(pid)), None)
