# WEALTH – persönliches Vermögens-Cockpit

Private Finanz- und Vermögensverwaltung als installierbare Web-App (PWA) für Desktop, iPhone und iPad.
Deutsch, Euro, Datumsformat TT.MM.JJJJ. Alle Daten bleiben lokal und verschlüsselt auf dem Gerät. Kein App-Passwort – die App öffnet sich direkt.

## Funktionen

| Bereich | Inhalt |
| --- | --- |
| Dashboard | Netto-/Gesamtvermögen, liquide/investiert, Verbindlichkeiten, Vermögensgruppen, Verlauf (1M–Max) mit Zerlegung in eigene Sparleistung, Einzahlungen Dritter, Zinsen, Kursgewinne, Kursverluste, Gebühren und sonstige Veränderungen, Sparplan des Monats, Ziele, Prognose 5/10/15 Jahre |
| Konten | Konten anlegen/bearbeiten/archivieren, Kontostand bestätigen, Mindest-/Zielbestand, letzte Aktualisierung und Importfehler |
| Einnahmen & Ausgaben | Monats-/Jahresübersicht, Ausgaben-Tabelle (je Kategorie eintragen, Monat mit Plan/Rest, Jahresmatrix Kategorie × Monat, Sparen & Invest getrennt), Budget vs. Ist mit Monatstempo, Buchungen (Filter, Massenbearbeitung, Kategorie-Vorschläge bestätigen), Plan & Budget (Einnahmen inkl. Minijob-Aktivierung, Fixkosten, Budgets, Kategorien, Regeln, Sparquoten-Rechner), Analyse (wiederkehrende Zahlungen, Preiserhöhungen, erhöhte Ausgaben, große Einzelausgaben), Rücklagen, CSV-Import |
| Investments | Positionen mit Wert, eigenen und fremden Einzahlungen, Einstand, G/V €/%, Anteilen, Ø-Kaufkurs, Kursaktualisierung; Deka (Sparrate der Eltern) separat; Entwicklung, Monats-/Jahresperformance (Modified Dietz), Steuerübersicht inkl. Vorabpauschale und Freistellungsaufträgen |
| Vermögensprognose | Zinseszinsrechner (3/5/7/10 % + eigene, Phasen, Inflation, TER, Steuern, Jahrestabelle), Sparplan-Phasen 0–3 mit Pufferregel und „Sparrate buchen“, Langfrist-Szenario (Phase 4) |
| Ziele | Fortschritt, Fehlbetrag, voraussichtliches Datum aus der Sparplan-Simulation, nötige Monatsrate bis zum Zieldatum |
| Finanzielle Unabhängigkeit | Kapitalbedarf bei 2,5/3/3,5/4 % Entnahme, brutto/netto, Inflation, Erreichbarkeit laut Plan |
| Weekly Wealth Review | Sonntags-Check in 10 Punkten, automatische Zusammenfassung und Auffälligkeiten, Verlauf |
| Einstellungen | Beträge verbergen, Sicherung/Wiederherstellung, tägliche Wiederherstellungspunkte, Export (Excel, PDF, CSV), Bankanbindungs-Status, Annahmen (Rendite, Inflation, Steuer, Basiszins) |

## Architekturentscheidungen

- **Local-first, kein Server.** Die App ist statisch (GitHub Pages). Es gibt keinen Backend-Dienst, der Finanzdaten sehen könnte. Folge: keine automatische Synchronisation zwischen Geräten – dafür gibt es die verschlüsselte Sicherungsdatei.
- **Kein App-Passwort (Wunsch des Nutzers).** WEALTH öffnet sich direkt. Schutz vor fremdem Zugriff bietet die Gerätesperre (Code/Face ID).
- **Verschlüsselung.** Die gesamte Datenbank wird mit AES-256-GCM verschlüsselt in IndexedDB gespeichert. Der Schlüssel ist ein zufälliger, nicht exportierbarer Geräteschlüssel (WebCrypto `CryptoKey`), der nur in diesem Browser existiert.
- **Nirgends ein Passwort:** Auch Sicherungsdateien sind einfache JSON-Dateien ohne Passwort – entsprechend sorgfältig aufbewahren.
- **Frühere Version:** Mit dem damaligen App-Passwort verschlüsselte Daten sind ohne dieses Passwort nicht lesbar; sie werden beim Start verworfen und die Einrichtung beginnt neu.
- **Autosave & Wiederherstellung.** Jede Änderung wird nach 350 ms verschlüsselt gespeichert. Täglich entsteht automatisch ein Wiederherstellungspunkt (30 Tage täglich, danach monatlich für 36 Monate), dazu manuelle Punkte.
- **Content-Security-Policy.** `connect-src 'self'`, keine externen Skripte, Schriften oder Tracker. Die Schrift Inter ist lokal eingebunden.
- **Keine Bankzugangsdaten.** Keine Speicherung von Passwörtern, PINs oder TANs; die App fragt sie nie ab.

## Bankanbindung – Ergebnis der Prüfung

- **GoCardless Bank Account Data (Nordigen):** Neue Registrierungen sind laut Anbieter nicht mehr möglich.
- **finAPI, Tink, Enable Banking, Salt Edge:** B2B-Angebote mit Vertrag und serverseitiger Integration. Das Client-Secret darf nicht ins Frontend.
- **Trade Republic, Deka:** Es gibt keine offizielle API für Depotdaten. Inoffizielle Lösungen (Reverse Engineering, Scraping) sind bewusst ausgeschlossen.

**Umsetzung:** Import der offiziellen CSV-Exporte plus manuelle Pflege. Jedes Konto funktioniert vollständig manuell.

- Sparkasse: CSV-CAMT und CSV-MT940, Windows-1252 oder UTF-8; vorgemerkte Umsätze werden übersprungen.
- Trade Republic: „Transaktionsexport“ seit April 2026, Beta. Cash und Wertpapiere werden getrennt; Käufe werden über die ISIN der Position zugeordnet.
- Deka und andere Banken: frei zuordenbare Spalten.
- Duplikaterkennung über Transaktions-ID oder Inhalts-Hash mit Vorkommenszähler. Gegenbuchungen auf dem anderen Konto (±4 Tage) und bereits gebuchte Sparplan-Raten werden erkannt.
- Umbuchungen zwischen eigenen Konten werden nie als Einnahme oder Ausgabe gezählt.
- Kategorie-Vorschläge aus Regeln bleiben korrigierbar, und es können neue Regeln gelernt werden.
- Letzte Aktualisierung und Importfehler werden je Konto angezeigt.

## Rechenmodelle

- **Kontostände:** Ein bestätigter Kontostand (Anker) gilt am Ende seines Tages. Spätere Buchungen werden addiert, frühere Werte rückwärts berechnet. Abweichungen erscheinen als „Sonstige Veränderung“.
- **Depots:** Bewertung je Position, ebenfalls mit Ankern; Käufe nach dem Stichtag werden addiert.
- **Monatsplan:** Aktive Einnahmen − Fixkosten − variable Budgets = Sparleistung (1.305 − 607,98 − 350 = 347,02 €). Der Minijob zählt erst nach Aktivierung. Die Deka-Rate der Eltern ist nicht Teil der eigenen Sparleistung.
- **Sparplan-Phasen:** Aktiv ist die letzte aktivierte Phase, deren Bedingungen (Datum, Kontostand, Einnahme aktiv) mit den gespeicherten Ständen erfüllt sind.
  - Pufferregel: Solange das Girokonto unter 500 € liegt, bleiben 100 € der Cash-Rate dort.
  - Ein Überschuss bleibt auf dem Cash-Konto.
- **Zinseszins:**
  - Einzahlung zu Monatsbeginn, monatliche Verzinsung mit r_m = (1+r_netto)^(1/12) − 1.
  - Netto-Rendite r_netto = (1+r)(1−TER) − 1.
  - Real = nominal / (1+Inflation)^t.
  - Optional Steuer am Ende: (Gewinn × 70 % − Pauschbetrag) × 26,375 %.
- **Performance:** Modified Dietz, Durchschnittskostenmethode für Einstand und realisierte Gewinne.
- **Vorabpauschale:** Wert 1.1. × Basiszins × 0,7, höchstens der Wertzuwachs; Käufe im Jahr anteilig. Basiszins 2023 2,55 %, 2024 2,29 %, 2025 2,53 %, 2026 3,20 %.
- **Alle Prognosen sind Modellrechnungen – keine Garantie, keine Anlage- oder Steuerberatung.**

## Entwicklung

```bash
npm ci
npm run dev        # Entwicklungsserver
npm test           # Unit-Tests (Domänenlogik, Import, Export)
npm run build      # Typprüfung + Produktions-Build nach dist/
```

Stack: React 19, TypeScript, Vite, Tailwind CSS 4, Recharts, zustand, jsPDF (lazy), fflate (XLSX).
Deployment: GitHub Actions → GitHub Pages bei Push auf `main`.

## Hinweise iPhone/iPad

In Safari öffnen → Teilen → „Zum Home-Bildschirm“. Installiert startet WEALTH wie eine App, funktioniert offline und ist besser vor der automatischen Löschung von Website-Daten durch Safari geschützt. Trotzdem regelmäßig eine Sicherung erstellen (Erinnerung einstellbar).
