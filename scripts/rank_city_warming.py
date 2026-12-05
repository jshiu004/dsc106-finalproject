"""Rank GeoNames cities against our annual warming grid.

Download https://download.geonames.org/export/dump/cities15000.zip, then run:
python scripts/rank_city_warming.py /path/to/cities15000.zip
Population is GeoNames' recorded city population, not a uniform census year
or a metropolitan-area population. The archive hash identifies the snapshot.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[1]
POPULATION_MINIMUM = 100_000
# Exclude city sections, abandoned/historical places, and aggregate places.
CITY_CODES = {'PPL', 'PPLA', 'PPLA2', 'PPLA3', 'PPLA4', 'PPLC', 'PPLG'}
DISPLAY_NAMES = {
    6137270: 'Saguenay, Canada',
    6169141: 'Trois-Rivières, Canada',
    581049: 'Arkhangelsk, Russia',
    496285: 'Severodvinsk, Russia',
    6325494: 'Québec City, Canada',
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    args = parser.parse_args()
    grid = json.loads((ROOT / 'data/warming-grid.json').read_text())
    latitudes, longitudes = grid['grid']['latitudes'], grid['grid']['longitudes']
    rows, columns = len(latitudes), len(longitudes)
    cities = []
    with zipfile.ZipFile(args.archive) as archive:
        for line in archive.read('cities15000.txt').decode('utf-8').splitlines():
            fields = line.split('\t')
            if fields[6] != 'P' or fields[7] not in CITY_CODES:
                continue
            population = int(fields[14])
            if population < POPULATION_MINIMUM:
                continue
            latitude, longitude = float(fields[4]), float(fields[5])
            row = min(rows - 1, max(0, math.floor((latitude + 90) / 1.25)))
            column = min(columns - 1, max(0, math.floor((longitude + 180) / 1.875)))
            identifier = int(fields[0])
            cities.append({
                'geonames_id': identifier, 'name': fields[1],
                'display_name': DISPLAY_NAMES.get(identifier, f'{fields[1]}, {fields[8]}'),
                'country_code': fields[8], 'population': population,
                'latitude': latitude, 'longitude': longitude,
                'annual_warming': grid['warming']['annual'][row * columns + column],
                'grid_center': {'latitude': latitudes[row], 'longitude': longitudes[column]},
            })
    cities.sort(key=lambda city: (-city['annual_warming'], -city['population'], city['geonames_id']))
    result = {
        'metadata': {
            'source': 'GeoNames cities15000',
            'source_url': 'https://download.geonames.org/export/dump/cities15000.zip',
            'documentation_url': 'https://download.geonames.org/export/dump/readme.txt',
            'license': 'CC BY 4.0',
            'source_archive_sha256': hashlib.sha256(args.archive.read_bytes()).hexdigest(),
            'population_minimum': POPULATION_MINIMUM, 'candidate_count': len(cities),
            'feature_codes': sorted(CITY_CODES),
            'ranking': 'Annual warming at the model cell containing each city reference point; descending. Ties use descending recorded population, then GeoNames ID.',
            'climate_comparison': grid['metadata'],
            'limitations': 'Recorded populations have different reference years. This ranks city reference points in this dataset, not precise city forecasts. Nearby cities may share a grid cell.',
        },
        'cities': cities[:5],
    }
    output = ROOT / 'data/city-warming-ranking.json'
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(f'Ranked {len(cities)} city entries; wrote {output}')
    for city in result['cities']:
        print(f"{city['display_name']}: +{city['annual_warming']:.2f}°C")


if __name__ == '__main__':
    main()
