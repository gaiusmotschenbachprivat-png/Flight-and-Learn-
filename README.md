# World Flight – Focus & Learn

Lern-Timer im Gewand eines Fluges: Du lernst genau so lange, wie ein Flug von A nach B dauert.
Wähle Start und Ziel (oder lass dir Ziele passend zu deiner Wunsch-Lernzeit vorschlagen), such dir
einen Sitzplatz aus, löse dein Ticket ein – und das Flugzeug steht schon auf der Startbahn und hebt ab.
Die Lernzeit läuft in Echtzeit vom Startlauf bis zur Landung, Pausen sind jederzeit möglich.

**Live:** https://gaiusmotschenbachprivat-png.github.io/Flight-and-Learn-/

## Start

```bash
npm install
npm run dev        # Entwicklungsserver (http://localhost:5173)
npm run build      # Produktions-Build nach dist/
npm run typecheck  # TypeScript-Prüfung
```

## Ablauf

1. **Planung** – Flughafensuche (Name, Stadt, IATA, ICAO; ~4.000 Linienflughäfen), Flugzeugwahl,
   Zielvorschläge für 25 min bis 3 h Lernzeit.
2. **Ticket** – Name und Geburtsdatum werden einmalig eingegeben und dauerhaft lokal gespeichert.
   Fensterplatz wird automatisch vergeben (änderbar), Bordkarte mit QR-Code und Einlöse-Animation.
3. **Lernflug** – echte Vektorkarte im hellen Apple-Karten-Look (Globus beim Rauszoomen, Länder,
   Städte, Straßen, Wälder, echte Start- und Landebahnen) mit animiertem Comic-Flugzeug, Schatten,
   Kondensstreifen und Wolken. Kamera folgt dem Flugzeug (zoomt beim Steigen raus) oder zeigt die
   ganze Route. Verbleibende Lernzeit, Pause/Weiter (Leertaste), Beenden.
4. **Ankunft & Logbuch** – Zusammenfassung, gesamte Lernzeit, Strecken und Länder (LocalStorage).

Zum Ausprobieren lässt sich die Zeit mit `?speed=60` in der URL beschleunigen.

### Hintergrundbetrieb

- Die Flugzeit hängt an der echten Uhr (`Date.now()`), nicht an Animation-Frames. Tab wechseln,
  Handy sperren oder Browser schließen ist egal: Beim Zurückkommen steht der Flug genau dort, wo er
  nach der vergangenen Zeit sein muss (Stand wird laufend in LocalStorage gesichert).
- Restzeit im Tab-Titel, Landungs-Ton und Benachrichtigung (Erlaubnis wird beim Ticket-Einlösen erfragt).
- Installierbar als App (PWA, Service Worker mit Offline-Cache – auch für bereits geladene Kartenkacheln).
- Hinweis: Mobile Browser frieren JavaScript im Hintergrund ein – die Zeit läuft trotzdem korrekt weiter,
  die Landungs-Benachrichtigung kommt dann aber erst, wenn die App wieder geöffnet wird.

## Architektur

| Modul | Datei |
| --- | --- |
| AirportDatabase / AirportSearch | `src/data/airportDatabase.ts`, `src/features/planner/AirportSearch.tsx` |
| FlightPlanner | `src/sim/FlightPlanner.ts`, `src/features/planner/FlightPlannerScreen.tsx` |
| Ticket / SeatSelection / Profil | `src/features/ticket/*`, `src/store/profileStore.ts` |
| Lernzeit-Vorschläge | `src/sim/studyRoutes.ts` |
| FlightRouteCalculator | `src/sim/FlightRouteCalculator.ts` |
| FlightSimulationEngine | `src/sim/FlightSimulationEngine.ts`, `src/sim/flightProfile.ts` |
| Karte (MapLibre GL) / Kartenstil / Sprites | `src/map/MapRenderer.ts`, `src/map/appleStyle.ts`, `src/map/sprites.ts` |
| FlightView / TimeController / ArrivalOverlay | `src/features/flight/*` |
| Hintergrund (Ton, Benachrichtigung) | `src/lib/background.ts`, `public/sw.js` |
| FlightHistory / StatisticsDashboard | `src/store/historyStore.ts`, `src/features/logbook/*` |

Die Flugphysik ist ein vereinfachtes, deterministisches Leistungsmodell je Flugzeugtyp
(Steig-/Sinkraten, Geschwindigkeitsprofile, 3°-Gleitpfad). Es werden **keine Live-Flugdaten**
verwendet oder vorgetäuscht.

## Datenquellen

- Flughäfen und Pisten: [OurAirports](https://ourairports.com/data/) (Public Domain),
  aufbereitet mit `npm run data:airports` (`scripts/build-airports.mjs`).
- Karte: © [OpenStreetMap](https://www.openstreetmap.org/copyright)-Mitwirkende (ODbL), Vektorkacheln von
  [OpenFreeMap](https://openfreemap.org/) (kostenlos, ohne API-Schlüssel), Relief für die Übersicht:
  Natural Earth (Public Domain). Eigener heller Stil in `src/map/appleStyle.ts` – angelehnt an den Look
  von Apple Karten, aber keine Apple-Daten.
