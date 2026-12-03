# World Flight – Focus & Learn

Lern-Timer im Gewand eines Fluges: Du lernst genau so lange, wie ein Flug von A nach B dauert.
Wähle Start und Ziel (oder lass dir Ziele passend zu deiner Wunsch-Lernzeit vorschlagen), such dir
einen Sitzplatz aus, löse dein Ticket ein – und das Flugzeug hebt sofort ab. Die Lernzeit läuft in
Echtzeit vom Startlauf bis zur Landung, Pausen sind jederzeit möglich.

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
   Sitzplatzwahl, Bordkarte mit QR-Code und Einlöse-Animation.
3. **Lernflug** – 3D-Globus mit Tag/Nacht, Live-Flugdaten, verbleibende Lernzeit, Pause/Weiter
   (Leertaste), Beenden. Die Zeit läuft driftfrei, auch bei Tab-Wechsel.
4. **Ankunft & Logbuch** – Zusammenfassung, gesamte Lernzeit, Strecken und Länder (LocalStorage).

Zum Ausprobieren lässt sich die Zeit mit `?speed=60` in der URL beschleunigen.

## Architektur

| Modul | Datei |
| --- | --- |
| AirportDatabase / AirportSearch | `src/data/airportDatabase.ts`, `src/features/planner/AirportSearch.tsx` |
| FlightPlanner | `src/sim/FlightPlanner.ts`, `src/features/planner/FlightPlannerScreen.tsx` |
| Ticket / SeatSelection / Profil | `src/features/ticket/*`, `src/store/profileStore.ts` |
| Lernzeit-Vorschläge | `src/sim/studyRoutes.ts` |
| FlightRouteCalculator | `src/sim/FlightRouteCalculator.ts` |
| FlightSimulationEngine | `src/sim/FlightSimulationEngine.ts`, `src/sim/flightProfile.ts` |
| GlobeVisualization / AircraftModel | `src/globe/*` |
| FlightDashboard / TimeController / LandingSequence | `src/features/flight/*` |
| FlightHistory / StatisticsDashboard | `src/store/historyStore.ts`, `src/features/logbook/*` |

Die Flugphysik ist ein vereinfachtes, deterministisches Leistungsmodell je Flugzeugtyp
(Steig-/Sinkraten, Geschwindigkeitsprofile, 3°-Gleitpfad). Es werden **keine Live-Flugdaten**
verwendet oder vorgetäuscht.

## Datenquellen

- Flughäfen und Pisten: [OurAirports](https://ourairports.com/data/) (Public Domain),
  aufbereitet mit `npm run data:airports` (`scripts/build-airports.mjs`).
- Erdtexturen: NASA Blue Marble / Black Marble (Public Domain).
