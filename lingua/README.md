# LINGUA

> Nicht möglichst viel lernen. Sondern jeden Tag ein bisschen mehr beherrschen.

LINGUA ist eine Sprachlern-App (Web-App / PWA) für tägliches, systematisches Lernen: neue Wörter → Spaced Repetition → Wortgruppen → Redewendungen & Sätze → aktive Anwendung. Sie läuft vollständig im Browser, offline-fähig, ohne Server und ohne Konto.

```bash
cd lingua
npm install
npm run dev        # Entwicklung
npm test           # Unit-Tests (vitest)
npm run build      # Typprüfung + Produktions-Build nach lingua/dist
npm run preview    # Build lokal ansehen
```

Der Build verwendet relative Pfade (`base: './'`) und funktioniert daher unter jedem Unterpfad, z. B. GitHub Pages `/…/lingua/`.

## Was enthalten ist

| Bereich | Umfang |
|---|---|
| Onboarding | Name, Ziel- und Muttersprache, Niveau A1–C2, Wörter pro Tag, Lernzeit, Lerntage pro Woche, Zielniveau, Lernziel, Zieldatum, Erinnerung → persönlicher Plan mit Prognose. Alles später in den Einstellungen änderbar oder per Assistent neu einrichtbar. |
| Dashboard | Begrüßung, Sprache, Lerntag, Tagesziel als Ring, fällige / überfällige Einträge, Lernserie, sicher beherrschte Wörter, Weg zum Zielniveau, Wochen- und Monatsziel, Lernstufe und ein klarer Startknopf. |
| Tageseinheit | Mischt automatisch Wiederholungen (die vergessensgefährdetsten zuerst) und neue Einträge in Dreiergruppen: kennenlernen → abfragen → Wiederholungen dazwischen. Falsche Antworten kommen in derselben Einheit noch einmal. |
| Übungstypen | Karteikarte, Übersetzung DE → Zielsprache, Rückübersetzung, Multiple Choice, Schreiben / Diktat, Lückentext, Satzbau, aktive Satzübersetzung, Hörverständnis, Grammatik, freie Abfrage (Verbformen, Plural, Artikel, Adjektivformen), Dialoge, Fragen beantworten, freies Schreiben. Welche Übung kommt, hängt vom Lernstand des Eintrags ab. |
| Antwortprüfung | Groß-/Kleinschreibung, Akzente (wahlweise tolerant), Umlaut-Umschreibung (ae/oe/ue/ss), fehlender Artikel = ok, falscher Artikel = Fehler, Tippfehler-Toleranz nach Wortlänge (Damerau-Levenshtein), alternative Antworten, Wortdiff mit Erklärung, „Ich lag richtig“-Korrektur. Fehler werden gespeichert und gezielt wiederholt. |
| Vier Lernstufen | Vokabeln → Wortgruppen → Sätze & Redewendungen → aktive Anwendung. Freischaltung nach gelernten **und** gefestigten Einträgen sowie der Trefferquote in Wiederholungen (mind. 30 Antworten). Manuelles Öffnen ist möglich und wird gekennzeichnet. |
| Wortschatz | Suche (beide Sprachen), Filter nach Art, Thema und Lernstand, Sortierung, Favoriten, Problemwörter, eigene Vokabeln (mit Dublettenprüfung), zusätzliche akzeptierte Antworten, Notizen, eigene Wortlisten zum gezielten Lernen, Fortschritt pro Eintrag zurücksetzen. |
| Fortschritt | Kennzahlen, Lernaktivität (14/30/90 Tage), Wortschatzentwicklung, Monatsübersicht, Fortschritt pro Bereich, Prognose (Tempo vs. Plan vs. Zieldatum), Meilensteine. Jedes Diagramm auch als Tabelle. Keine Ranglisten. |
| Begleiter „Lume“ | Optionale stilisierte Flamme mit fünf Stimmungen (ruhig, freudig, stolz, verschlafen, ermutigend). Ein Satz pro Tag und Situation, keine Pop-ups. |
| Erinnerungen | Tägliche Erinnerung zur eingestellten Uhrzeit über die Notifications-API und zusätzlich als wiederkehrender Kalendertermin (.ics). |
| Daten | Export/Import als JSON (validiert, mit Schema-Version und Migration), dauerhafter Speicher anfragbar, Kurs zurücksetzen, alles löschen. |
| Design | Hell- und Dunkelmodus (eigene Paletten, kein Invertieren), Designsystem-Seite unter Einstellungen → Über LINGUA → *Designsystem ansehen*. |

## Inhalte

Der italienisch–deutsche Kurs umfasst **rund 2.290 Wörter von A1 bis B1** (A1 ≈ 660, A2 ≈ 800, B1 ≈ 830), nach Themen geordnet. Die ersten 245 davon sind von Hand voll ausgearbeitet (Genus, Artikel, Plural, unregelmäßige Formen, Präsens-Konjugation, Aussprache in deutscher Umschrift mit betonter Silbe, Beispielsatz, Grammatikhinweis). Die übrigen stehen in einer kompakten Wortliste (`src/content/it/vocab/`), aus der Plural, Adjektivformen, Präsens regelmäßiger Verben und die Aussprache-Umschrift regelbasiert erzeugt werden; unregelmäßige Formen sind von Hand angegeben. Dazu kommen 29 Wortgruppen, 14 Redewendungen, 40 Situationssätze, 9 Grammatikthemen mit je 8–10 Übungen, 6 Dialoge, 10 Fragen zum freien Antworten und 4 Schreibaufgaben. Ein Test prüft die Inhalte automatisch (eindeutige IDs, Artikel und Genus bei Nomen, sechs Verbformen, Aussprache bei jedem Wort, Mindestumfang je Niveau, Komponenten auflösbar, Dialoglücken im Text).

**Tagesziel:** Die eingestellte Zahl (1–40) bedeutet genau so viele *neue Vokabeln* pro Tag – zusätzlich zu den fälligen Wiederholungen. Wortgruppen, Redewendungen und Sätze kommen ab Stufe 2/3 *obendrauf* und verbrauchen das Ziel nicht. „Kenne ich schon“ zählt nicht als gelernt; stattdessen rückt sofort das nächste Wort nach. Wer mehr will, startet nach Erreichen des Ziels mit einem Tipp eine weitere Runde mit derselben Anzahl neuer Vokabeln.

## Architektur

```
src/
  domain/     reine Logik, ohne React – testbar
    types.ts      Datenmodell (LearnItem, ItemProgress, CourseState, Profile …)
    srs.ts        FSRS-4.5-Scheduler (+ Kurzzeitformel für Wiederholungen am selben Tag)
    evaluate.ts   Antwortprüfung
    course.ts     Kennzahlen, Lernstufen, Serien, Prognose, Meilensteine
    exercises.ts  Übungswahl je Lernstand
    session.ts    Zusammenstellung einer Lerneinheit
    plan.ts       Lernplan aus dem Onboarding
    companion.ts  Texte und Stimmung des Begleiters
  content/    Sprachpakete (it/ …) + Sprachregister
  db/         Zustand-Store mit IndexedDB-Persistenz, Schema, Migration, Import/Export
  audio/      Sprachausgabe (Web Speech API)
  lib/        Datum (Lerntag beginnt um 4 Uhr), Erinnerungen, IndexedDB
  ui/         Designsystem-Komponenten, Diagramme, Shell, Router, Icons
  pages/      Bildschirme
  test/       Unit-Tests
```

- **Spaced Repetition:** FSRS-4.5 mit Standardgewichten, Zielerinnerung 90 %. Lernschritte: „Nicht gewusst“ → 2 Minuten, „Schwierig“ bei neuen Einträgen → 8 Minuten. *Gefestigt* ab 4 Tagen Stabilität, *sicher beherrscht* ab 21 Tagen, *Problemwort* ab 4 Rückfällen.
- **Speicher:** Ein einziges versioniertes Dokument (`AppData`) mit einem `CourseState` pro Sprache, entprellt in IndexedDB geschrieben (Fallback localStorage). Weitere Sprachen haben eigene, unabhängige Lernstände.
- **Erweiterbarkeit:** Neue Sprache = neues Paket unter `content/<lang>/` und Eintrag in `PACKS`. Accounts/Cloud-Sync können später den Persistenz-Adapter in `db/store.ts` ersetzen; das Export-Format ist bereits das Austauschformat.

## Ehrliche Grenzen

Nichts davon wird in der App vorgetäuscht, alles ist dort auch gekennzeichnet:

- **Erzeugte Aussprache:** Für die Wörter der kompakten Liste wird die Umschrift aus der Schreibung abgeleitet. Offenes und geschlossenes e/o lässt sich daraus nicht ablesen und wird nicht unterschieden; diese Wörter haben außerdem keinen Beispielsatz, Lückentext-Übungen entfallen für sie.
- **Inhalte** gibt es derzeit nur für Italienisch (für Deutschsprachige). Französisch, Spanisch, Englisch, Portugiesisch und Deutsch sind als Sprachen angelegt und funktionieren mit eigenen Vokabeln, haben aber noch keinen eingebauten Kurs.
- **Spracherkennung** (Sprechen üben) ist nicht integriert.
- **Freies Schreiben** bekommt Feedback zum verwendeten Wortschatz und einen Mustertext zur Selbsteinschätzung, aber keine KI-Korrektur.
- **Erinnerungen:** Eine Web-App ohne Server kann keine Push-Nachrichten senden, wenn sie geschlossen ist. Die Benachrichtigung erscheint, solange LINGUA geöffnet oder im Hintergrund ist; der Kalendertermin funktioniert immer.
- **Sprachausgabe** nutzt die Stimmen des Geräts. Fehlt eine italienische Stimme, werden Hör- und Diktatübungen ausgeblendet, und die App sagt das.
- **Konten / Synchronisation** gibt es noch nicht; Geräte lassen sich per Export/Import abgleichen.
