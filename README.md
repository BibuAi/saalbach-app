# Pistenradar – Saalbach Hinterglemm

Inoffizielle iOS-App für den **Skicircus Saalbach Hinterglemm Leogang Fieberbrunn** – gebaut mit Expo (React Native), heller Look in Saalbach-Rot.

## Features

- **Heute**: Live-Status als Tick-Ring (ein Strich pro Lift), offene Pisten-km nach Farbe, Liftschluss-Countdown, Wetter Berg/Tal, Neuschnee, Webcams, Bereiche
- **Pisten-Navigation**: schnellster Weg zu Ort, Gipfel, Talstation oder Hütte über das echte Pisten-/Liftnetz (OSM + EU-DEM-Höhen). Gesperrte Lifte/Pisten werden live umfahren, Lifte, die bei Ankunft schon zu sind, ebenso. **Heimweg** mit einem Tipp
- **Karte**: helle Apple-Karte mit Pisten (blau/rot/schwarz, gesperrt gestrichelt), Liften mit Live-Status, Hütten; Satellit-3D, Route als rote Linie
- **Lifte & Pisten**: alle Lifte nach Bereich, Pistennummern, Hütten mit Entfernung; Detailseiten mit Höhenprofil und Trasse
- **Tracker**: GPS + Barometer, Abfahrten/Liftfahrten automatisch erkannt (inkl. Mittelstationen), Tiefenmeter, Topspeed; Skitag mit Höhenprofil und **3D-Flug**; Saisonstatistik
- Wetter (5 Tage, Höhenlineal mit Nullgradgrenze), Webcams, Skiline (Login direkt bei skiline.cc)

## Installieren mit AltStore / SideStore

1. AltStore → **Quellen** → **+**
2. URL einfügen:

   ```
   https://raw.githubusercontent.com/BibuAi/saalbach-app/main/altstore/source.json
   ```

3. **Pistenradar** → **Installieren**. Updates kommen automatisch.

## Entwickeln mit dem Dev-Server (ohne Build)

```sh
npm install
npx expo start
```

QR-Code mit der Kamera scannen → öffnet in **Expo Go** (App Store, SDK 58). Änderungen sind sofort am iPhone sichtbar, funktioniert auch unter Windows.

In Expo Go läuft der Tracker nur bei geöffneter App (Hintergrund-GPS gibt es nur in der installierten IPA). Zum Testen ohne Skigebiet: Tracker → „Demo-Skitag erzeugen“.

`npx expo start --web` zeigt eine Web-Vorschau (Karte als vereinfachter Pistenplan).

Vor dem Commit: `npx tsc --noEmit` und `npx expo lint`.

## Release

Tag pushen: `git tag -a v2.1.0 -m "Neu: …" && git push --tags`. GitHub Actions macht `expo prebuild`, baut die unsignierte IPA, legt das Release an und trägt die Version in `altstore/source.json` ein. Screenshots aus dem Simulator: Workflow „Screenshots“ manuell starten.

## Daten

- `python tools/build_geodata.py` erzeugt `src/data/resort.json` (Karte) und `src/data/graph.json` (Routing-Graph) aus OpenStreetMap (Overpass) und EU-DEM-Höhen (OpenTopoData).
- Live-Status: Intermaps · Wetter: Open-Meteo (CC BY 4.0) · Geometrie: © OpenStreetMap-Mitwirkende (ODbL) · Höhen: EU-DEM

Die native SwiftUI-Version 1 liegt im Branch `native-swift`.
