# WEALTH – persönliches Vermögens-Cockpit

Private Finanz- und Vermögensverwaltung als installierbare Web-App (PWA) für Desktop, iPhone und iPad.
Deutsch, Euro, Datumsformat TT.MM.JJJJ. Alle Daten bleiben lokal und verschlüsselt auf dem Gerät. Kein App-Passwort – die App öffnet sich direkt.

## Funktionen

Überall (Seitenleiste bzw. oben rechts auf dem Handy) gibt es **„+ Ausgabe“**: Betrag, Kategorie antippen, speichern – fertig. Ebenso **„+ Einnahme“**. In beiden wählst du oben **Einmalig** oder **↻ Jeden Monat**.

**Regelmäßig (Einnahmen & Ausgaben › Regelmäßig):** zwei Listen – Einnahmen und Ausgaben. Pro Eintrag: was, wie viel, wie oft (monatlich, alle 3 Monate, halbjährlich, jährlich, einmalig), ab wann (Datum = Tag im Monat) und welches Konto. Mit „Automatisch als Buchung eintragen“ legt WEALTH die Buchung am Fälligkeitstag selbst an (beim Öffnen der App; verpasste Monate werden nachgetragen, höchstens 24). Gelöschte Einzelbuchungen werden nicht neu angelegt, pausierte nicht nachgebucht. Kommt die echte Bankbuchung per CSV-Import (gleiches Konto, gleicher Betrag, ±7 Tage), ersetzt sie die automatische. **Nichts ist vorgeplant:** Monatsrechnung und Auswertungen nutzen nur diese Einträge (jährliche/vierteljährliche anteilig). Ältere Installationen mit vorbelegten Werten (BAföG, Miete …) bekommen einen Hinweis zum Entfernen.

**Budgets je Kategorie:** in der Ausgaben-Tabelle eine Kategorie antippen → „Budget festlegen“, oder unter Budget › Kategorien.

| Bereich | Inhalt |
| --- | --- |
| Übersicht | Nettovermögen mit liquide/investiert und allen Konten, Schnellaktionen (Ausgabe eintragen, Ausgaben-Tabelle, Kontostände, Sparrate), Ausgaben des Monats vs. Plan mit Top-Kategorien, Sparplan des Monats, Ziele, Vermögensverlauf (ab zwei Wochen Daten) mit Zerlegung der Veränderung |
| Einnahmen & Ausgaben | **Monat** (alle Einnahmen und Ausgaben des Monats nebeneinander, Ergebnis „Übrig“, was aus „Regelmäßig“ noch kommt) · **Kategorien** (Tabelle je Kategorie, Monat mit Plan/Rest, Jahresmatrix, Sparen & Invest getrennt) · **Buchungen** (Filter, Massenbearbeitung, Kategorie-Vorschläge) · **Regelmäßig** (Einnahmen und Ausgaben mit Rhythmus, Tag und Konto; was im Monat übrig bleibt) · **Budget** (variable Budgets, Kategorien, Regeln, Rücklagen) · **Auswertung** (Monat/Jahr, Budget vs. Ist, wiederkehrende Zahlungen, Preiserhöhungen, Sparquoten-Rechner) · **Import** (CSV) |
| Konten | Kompakte Kontokarten mit Stand, Mindest-/Zielbestand und „Kontostand aktualisieren“; Details (Buchungen, Import-Status, Bearbeiten, Archivieren) aufklappbar |
| Investments | Positionen mit Wert, eigenen und fremden Einzahlungen, Einstand, G/V €/%, Anteilen, Ø-Kaufkurs, Kursaktualisierung; Deka (Sparrate der Eltern) separat; Entwicklung, Performance (Modified Dietz), Steuern inkl. Vorabpauschale |
| Planung & Ziele | **Sparplan** (Phasen 0–3, Pufferregel, „Sparrate buchen“) · **Ziele** (Fortschritt, voraussichtliches Datum, nötige Rate) · **Zinseszins** · **Langfrist** (Phase 4) · **Unabhängigkeit** (Kapitalbedarf bei 2,5–4 % Entnahme) |
| Weekly Review | Sonntags-Check in 10 Punkten, automatische Zusammenfassung und Auffälligkeiten, Verlauf |
| Einstellungen | Beträge verbergen, Sicherung/Wiederherstellung, tägliche Wiederherstellungspunkte, Export (Excel, PDF, CSV), Bankanbindungs-Status, Annahmen |

Alte Links (`#/ziele`, `#/fi`, `#/cashflow/analyse`, `#/cashflow/ruecklagen`) funktionieren weiter.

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
