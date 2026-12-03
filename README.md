# World Flight Experience

Simulation einer vollständigen Passagierreise zwischen zwei beliebigen Flughäfen der Welt –
von der Flugplanung über Check-in, Sicherheitskontrolle und Boarding bis zum 3D-Flug über
den Globus, der Landung und dem Logbuch.

## Start

```bash
npm install
npm run dev        # Entwicklungsserver (http://localhost:5173)
npm run build      # Produktions-Build nach dist/
npm run typecheck  # TypeScript-Prüfung
```

## Ablauf

1. **Planung** – Flughafensuche (Name, Stadt, IATA, ICAO; ~4.000 Linienflughäfen), Flugzeugwahl
   (A320, A350, A380, B737, B777, B787), Abflugzeit. Distanz, Großkreisroute, Flugzeit,
   Ortszeiten und Zeitverschiebung werden berechnet.
2. **Check-in** – Passagierdaten, interaktive Sitzplatzwahl, Gepäck, Sicherheitskontrolle,
   Bordkarte mit QR-Code (IATA-BCBP-Format).
3. **Boarding** – Aufruf, Kontrolle der Bordkarte, Fluggastbrücke, Begrüßung, Sicherheitsvorführung,
   Türen schließen.
4. **Flug** – 3D-Globus (Three.js) mit Tag/Nacht nach Simulationszeit, realen Pisten, Kameramodi
   (Globus, Verfolgen, Chase, Frei), Live-Dashboard, Vertikalprofil, Flight Log,
   Zeitsteuerung 1×–500× (driftfrei, auch bei Tab-Wechsel).
5. **Ankunft & Logbuch** – Landesequenz, Zusammenfassung, Statistiken und Flughistorie
   (LocalStorage) mit Wiederholungsfunktion.

## Architektur

| Modul | Datei |
| --- | --- |
| AirportDatabase / AirportSearch | `src/data/airportDatabase.ts`, `src/features/planner/AirportSearch.tsx` |
| FlightPlanner | `src/sim/FlightPlanner.ts`, `src/features/planner/FlightPlannerScreen.tsx` |
| CheckInSystem / SeatSelection | `src/features/checkin/*` |
| BoardingSystem | `src/features/boarding/BoardingSystem.tsx` |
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
