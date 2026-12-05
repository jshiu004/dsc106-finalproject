"""Build the browser search index from the GeoNames public export."""

import argparse
from io import BytesIO
import json
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

BASE = "https://download.geonames.org/export/dump/"
ROOT = Path(__file__).resolve().parents[1]

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--source-directory", type=Path, help="Use previously downloaded GeoNames exports")
args = parser.parse_args()


def source(name):
    if args.source_directory:
        return (args.source_directory / name).read_bytes()
    with urlopen(BASE + name, timeout=60) as response:
        return response.read()


regions = {}
for line in source("admin1CodesASCII.txt").decode().splitlines():
    code, name, *_ = line.split("\t")
    regions[code] = name

countries = {}
for line in source("countryInfo.txt").decode().splitlines():
    if line and not line.startswith("#"):
        columns = line.split("\t")
        countries[columns[0]] = columns[4]

places = []
with ZipFile(BytesIO(source("cities5000.zip"))) as archive:
    for line in archive.read("cities5000.txt").decode().splitlines():
        columns = line.split("\t")
        _, name, ascii_name, _, latitude, longitude, _, feature, country, _, region = columns[:11]
        if feature in {"PPLH", "PPLQ", "PPLW", "PPLX"}:
            continue
        state = regions.get(f"{country}.{region}", "")
        if state == name:
            state = ""
        label = ", ".join(part for part in (state, countries.get(country, country)) if part)
        latitude = float(latitude)
        longitude = float(longitude)
        alias = " ".join(part for part in (ascii_name if ascii_name != name else "", country,
                                            region if country == "US" else "") if part)
        places.append((int(columns[14]), [name, label, round(latitude, 5), round(longitude, 5), alias]))

places.sort(key=lambda entry: -entry[0])
output = {"source": "GeoNames cities5000 (CC BY 4.0)", "places": [row for _, row in places]}
(ROOT / "data" / "places.json").write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"Exported {len(places):,} places")
