#!/usr/bin/env python3
"""Trägt eine neue Version in altstore/source.json ein.

python tools/update_source.py --app path/Pistenradar.app --ipa Pistenradar.ipa --url <download-url> [--notes "..."]
Version, Build und Datenschutz-Texte werden direkt aus der Info.plist gelesen, damit
AltStore beim Installieren keine Abweichung findet.
"""
import argparse, datetime, json, plistlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "altstore" / "source.json"

ap = argparse.ArgumentParser()
ap.add_argument("--app", required=True)
ap.add_argument("--ipa", required=True)
ap.add_argument("--url", required=True)
ap.add_argument("--notes", default="")
a = ap.parse_args()

info = plistlib.loads((Path(a.app) / "Info.plist").read_bytes())
src = json.loads(SOURCE.read_text(encoding="utf-8"))
app = next(x for x in src["apps"] if x["bundleIdentifier"] == info["CFBundleIdentifier"])

entry = {
    "version": info["CFBundleShortVersionString"],
    "buildVersion": str(info["CFBundleVersion"]),
    "date": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "localizedDescription": a.notes or f"Version {info['CFBundleShortVersionString']}",
    "downloadURL": a.url,
    "size": Path(a.ipa).stat().st_size,
    "minOSVersion": info.get("MinimumOSVersion", "17.0"),
}
app["versions"] = [entry] + [v for v in app.get("versions", []) if v["version"] != entry["version"]]
app["appPermissions"] = {
    "entitlements": [],
    "privacy": {k: v for k, v in info.items() if k.endswith("UsageDescription")},
}
SOURCE.write_text(json.dumps(src, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps(entry, indent=2))
