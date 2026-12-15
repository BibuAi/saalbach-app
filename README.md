# Pistenradar – Saalbach Hinterglemm

Inoffizielle iOS-App für den **Skicircus Saalbach Hinterglemm Leogang Fieberbrunn**. Sie soll besser sein als die offizielle App: schneller, mit echtem Tracker und modernem Liquid-Glass-Design.

## Features

- **Live-Status** aller Lifte, Pisten und Hütten (geöffnet/geschlossen), alle 5 Minuten aktualisiert
- **3D-Pistenkarte**: Pisten nach Schwierigkeit, Lifte nach Live-Status, Hütten. Stile *Karte*, *Satellit 3D* (echtes Gelände), *Topo*. Lifte und Pisten antippen für Details
- **GPS-Tracker** mit Barometer: Abfahrten, Höhenmeter, Pisten-km, Topspeed, Skizeit. Erkennt automatisch, **welchen Lift** du fährst. Läuft im Hintergrund und setzt nach einem App-Neustart fort
- **3D-Flyover**: Kamerafahrt über echtes Satellitengelände entlang deines Skitags
- Höhenprofil, Saisonstatistik, teilbare **Story-Karte**
- **Wetter** Tal (1003 m) und Berg (Schattberg, 2020 m): Neuschnee, 0°-Grenze, 7-Tage-Prognose
- **Webcams** (Panomax, feratel, Livestreams)
- **Skiline**: In-App-Login für deine Skipass-Höhenmeter
- Liquid Glass ab iOS 26, läuft ab iOS 17

## Installieren mit AltStore / SideStore

1. AltStore (oder SideStore) öffnen → **Quellen** → **+**
2. Diese URL einfügen:

   ```
   https://raw.githubusercontent.com/BibuAi/saalbach-app/main/altstore/source.json
   ```

3. In der Quelle **Pistenradar** → **Installieren**

Neue Versionen erscheinen automatisch als Update in AltStore.

## Entwicklung

Das Projekt wird mit [XcodeGen](https://github.com/yonaskolb/XcodeGen) erzeugt:

```sh
brew install xcodegen
xcodegen generate
open Pistenradar.xcodeproj
```

**Release:** Tag pushen (`git tag -a v1.1.0 -m "Neu: …" && git push --tags`). GitHub Actions baut dann die unsignierte IPA, legt ein Release an und trägt die Version in `altstore/source.json` ein.

**Kartendaten aktualisieren:** `python tools/build_geodata.py` (OpenStreetMap über Overpass) erzeugt `App/Resources/resort.json` neu.

## Datenquellen

- Live-Status: Intermaps (öffentliche Daten der Skicircus-Pistenkarte)
- Pisten- und Liftgeometrie: © OpenStreetMap-Mitwirkende, ODbL
- Topo-Karte: © OpenTopoMap, CC-BY-SA
- Wetter: [Open-Meteo.com](https://open-meteo.com), CC BY 4.0

Nicht verbunden mit den Saalbacher Bergbahnen, dem Tourismusverband oder Skiline.
