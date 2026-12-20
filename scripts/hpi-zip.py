# Writes app/public/data/hpi/<first three ZIP digits>.json from FHFA's annual House Price Index for
# five-digit ZIP codes (www.fhfa.gov/data/hpi/datasets: "hpi_at_zip5.xlsx", public domain, developmental
# indexes). Each file: {"start": 2010, "zips": {"33908": [index each year from start; null = not reported]}}.
# The app reads a ZIP code's file as a static asset (no relay, no database), so lookups cost nothing.
# FHFA updates it once a year (spring). To refresh:
#
#   curl -LO https://www.fhfa.gov/hpi/download/annual/hpi_at_zip5.xlsx
#   python3 -m pip install openpyxl && python3 scripts/hpi-zip.py hpi_at_zip5.xlsx

import json, os, re, shutil, sys
import openpyxl

START = 2010
OUT = os.path.join(os.path.dirname(__file__), '..', 'app', 'public', 'data', 'hpi')

def main(path):
    ws = openpyxl.load_workbook(path, read_only=True).worksheets[0]
    rows = ws.iter_rows(values_only=True)
    for r in rows:
        if r and r[0] == 'Five-Digit ZIP Code':
            if list(r[1:4]) != ['Year', 'Annual Change (%)', 'HPI']:
                sys.exit('FHFA changed the columns; check the workbook.')
            break
    else:
        sys.exit('No header row found.')
    by = {}
    last = START
    for r in rows:
        zip5, year, hpi = r[0], r[1], r[3]
        # Most ZIP codes come as numbers (leading zeros lost); a few as text.
        zip5 = f'{zip5:05d}' if isinstance(zip5, int) else zip5
        if not isinstance(year, int) or year < START or not isinstance(zip5, str) or not re.fullmatch(r'\d{5}', zip5):
            continue
        last = max(last, year)
        if isinstance(hpi, (int, float)):
            by.setdefault(zip5, {})[year] = round(float(hpi), 1)
    if len(by) < 10000:
        sys.exit(f'Only {len(by)} ZIP codes; not writing.')
    shutil.rmtree(OUT, ignore_errors=True)
    os.makedirs(OUT)
    shards = {}
    for zip5, years in by.items():
        shards.setdefault(zip5[:3], {})[zip5] = [years.get(y) for y in range(START, last + 1)]
    for zip3, zips in sorted(shards.items()):
        with open(os.path.join(OUT, f'{zip3}.json'), 'w') as f:
            json.dump({'start': START, 'zips': dict(sorted(zips.items()))}, f, separators=(',', ':'))
    print(f'{len(by)} ZIP codes, {START}-{last}, in {len(shards)} files (app/public/data/hpi)')

if __name__ == '__main__':
    main(sys.argv[1])
