# Schreibmappe

Eine Schreibmappe im Stil einer Schreibmaschine – für iPad, iPhone und Desktop-Browser.
Reines HTML/CSS/JS ohne Build-Schritt und ohne Abhängigkeiten; alle Daten bleiben lokal (localStorage).

- **Wagen & Schiene:** Die Kapsel fährt bei jedem Anschlag auf der Schiene mit, bei ↵ gleitet sie zurück und das Blatt wird eine Zeile hochgeschoben.
- **Klang:** Anschlag, Leertaste, Rücktaste, Zeilenschaltung und Glocke werden live mit der Web-Audio-API erzeugt (keine Audiodateien).
- **Nachtlicht:** Die Kapsel gedrückt halten (≈ 0,5 s) schaltet das Licht um; ein Lichtkegel aus der Kapsel beleuchtet die Zeile.
- **Studio:** Kapsel- und Schienenfarbe, Papier, Tinte, Farbband, Schriftgröße, Ränder, Zeilenabstand, Klang, Glocke, Haptik, Briefmarken & Ränder, Backup, Papierkorb.
- **Box:** Alle Briefe; jede Seite ist A4 mit bis zu 3.000 Zeichen, ↵ auf einer vollen Seite spannt eine neue ein.
- **Teilen:** Text, PNG-Bild, Textdatei oder Drucken/PDF.

Lokal starten: `python3 -m http.server` in diesem Ordner, dann http://localhost:8000 öffnen.
