"""A site's time zone, so the sun is right: from the county adapter, else the US state, else the country.
US states with two zones get the zone most of their people live in (said in tz_basis)."""
US = {**{s: 'America/New_York' for s in 'CT DE DC FL GA KY ME MD MA NH NJ NY NC OH PA RI SC VT VA WV'.split()},
      'IN': 'America/Indiana/Indianapolis', 'MI': 'America/Detroit',
      **{s: 'America/Chicago' for s in 'AL AR IL IA KS LA MN MS MO NE ND OK SD TN TX WI'.split()},
      **{s: 'America/Denver' for s in 'CO ID MT NM UT WY'.split()}, 'AZ': 'America/Phoenix',
      **{s: 'America/Los_Angeles' for s in 'CA NV OR WA'.split()}, 'AK': 'America/Anchorage', 'HI': 'Pacific/Honolulu', 'PR': 'America/Puerto_Rico'}
SPLIT = set('FL IN KY MI TN KS NE ND SD TX ID OR'.split())
# countries with one time zone (those with several need a finer source and are left out on purpose)
COUNTRY = {'ng': 'Africa/Lagos', 'cf': 'Africa/Bangui', 'gb': 'Europe/London', 'ie': 'Europe/Dublin', 'gh': 'Africa/Accra', 'ke': 'Africa/Nairobi',
           'za': 'Africa/Johannesburg', 'cm': 'Africa/Douala', 'cg': 'Africa/Brazzaville', 'eg': 'Africa/Cairo', 'ma': 'Africa/Casablanca',
           'sn': 'Africa/Dakar', 'ci': 'Africa/Abidjan', 'et': 'Africa/Addis_Ababa', 'tz': 'Africa/Dar_es_Salaam', 'rw': 'Africa/Kigali',
           'ug': 'Africa/Kampala', 'bj': 'Africa/Porto-Novo', 'tg': 'Africa/Lome', 'fr': 'Europe/Paris', 'de': 'Europe/Berlin', 'it': 'Europe/Rome',
           'es': 'Europe/Madrid', 'nl': 'Europe/Amsterdam', 'be': 'Europe/Brussels', 'ch': 'Europe/Zurich', 'at': 'Europe/Vienna', 'dk': 'Europe/Copenhagen',
           'se': 'Europe/Stockholm', 'no': 'Europe/Oslo', 'fi': 'Europe/Helsinki', 'pl': 'Europe/Warsaw', 'gr': 'Europe/Athens', 'jp': 'Asia/Tokyo',
           'kr': 'Asia/Seoul', 'in': 'Asia/Kolkata', 'cn': 'Asia/Shanghai', 'ae': 'Asia/Dubai', 'sa': 'Asia/Riyadh', 'sg': 'Asia/Singapore',
           'il': 'Asia/Jerusalem', 'tr': 'Europe/Istanbul', 'nz': 'Pacific/Auckland', 'jm': 'America/Jamaica', 'co': 'America/Bogota', 'pe': 'America/Lima'}


def for_point(point, adapter):
    if adapter is not None and getattr(adapter, 'TZ', None):
        return adapter.TZ, f'{adapter.NAME}'
    st = point.get('state')
    if st in US:
        return US[st], f'US state {st}' + (' (the zone most of the state uses)' if st in SPLIT else '')
    cc = (point.get('country_code') or '').lower()
    if cc in COUNTRY:
        return COUNTRY[cc], f'country {cc.upper()}'
    return None, None
