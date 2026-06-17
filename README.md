# Wer weiß mehr? Tool

Neues Tool auf Basis des Quizshow-Tools.

## Start lokal

```bash
npm install
npm run dev
```

## Seiten

- `/host/RAUMCODE`
- `/player/RAUMCODE`
- `/obs/RAUMCODE`
- `/player-obs/RAUMCODE/SPIELERID`

## Supabase

Dieses Tool nutzt dieselbe `quiz_rooms` Tabelle, speichert Räume aber mit Prefix `WWM-`, damit es nicht mit dem ersten Quizshow-Tool kollidiert.

Falls die Tabelle noch nicht existiert, `supabase/schema.sql` im Supabase SQL Editor ausführen.


## v2 Layout-Fix

- Namensleisten unter den Kameras kompakter gemacht.
- Punkteanzeige passt jetzt auch bei dreistelligen Punktzahlen besser ins Feld.
- Antworttabellen und Punktesummen sind kompakter, damit unten nichts abgeschnitten wird.


## v3 Kameras höher / Tabellenkopf entfernt

- Tabellenkopf mit Kandidatenname + x/15 Antworten entfernt.
- Kamerazeile dadurch höher gemacht.
- Untere Bereiche entsprechend nach unten verschoben, damit alles weiter in 16:9 passt.


## v4 Host-Ansicht-Fix

- Host-Preview nutzt jetzt mehr verfügbare Fläche.
- Die feste Wide-Screen-Skalierung wurde entfernt.
- Punkteanzeige in den Namensleisten bekommt etwas mehr Platz.


## v5 Punkteanzeige/Host-Preview

- Kandidaten-Punktebadge unter den Kameras wird jetzt ausdrücklich sichtbar gehalten.
- Host-Preview nutzt noch etwas mehr verfügbare Breite/Höhe.


## v6 Host-Punkteanzeige

- Kandidaten-Punkteanzeige unter den Kameras hat jetzt eine eigene `.score-badge` Klasse.
- Dadurch wird sie in der Host-Preview zuverlässig sichtbar gehalten.


## v7 Lesbarkeit

- Antworttexte in den Tabellen größer gemacht.
- Antworttexte zusätzlich fetter gemacht.


## v8 Punkteanzeige/Punkteanimation

- Punktebadge unter den Kandidatenkameras ist jetzt exakt mittig im Badge.
- Beim Punkte-Zuteilen leuchtet die Kandidatenleiste auf.
- Es erscheint sichtbar ein `+X` über der Kandidatenleiste.
- Score-Badge bekommt einen Pop-/Glow-Effekt.


## v9 Punktebadge/Glow-Fix

- Punktezahl im Badge ist jetzt per Flexbox wirklich mittig.
- Gelber Glow ist nicht mehr dauerhaft aktiv, sondern nur während der Animation.


## v10 Teilnehmer-Reveal/Fit

- Nach „Allen zeigen“ sehen Teilnehmer jetzt alle drei Kandidaten-Tabellen.
- Teilnehmeransicht wird in FullHD/4K jetzt in den sichtbaren Browserbereich eingepasst, statt vertikal/horizontal zu scrollen.


## v13 Teilnehmer-Fit-Fix

- Der fehlerhafte zentrierte Scale aus v12 wurde entfernt.
- Teilnehmeransicht wird wieder sauber von oben links skaliert.
- Die vollständige 16:9-Szene bleibt sichtbar, ohne dass die Ansicht nach rechts aus dem Bild rutscht.


## v14 Teilnehmer-Fit per JavaScript

- Teilnehmeransicht skaliert jetzt per JavaScript anhand der echten `window.innerWidth`/`window.innerHeight`.
- Dadurch wird die Szene wie beim ersten Tool zuverlässig in den sichtbaren Browserbereich eingepasst.
- CSS-Rechenprobleme mit `min(calc(...))` werden umgangen.


## v15 Host-4K/Sounds

- Host kann zwischen FullHD- und 4K-Ansicht umschalten.
- In der 4K-Hostansicht stehen Steuerkarten rechts neben der Preview, damit weniger Platz verschwendet wird.
- Bewertungs-Sounds für Haken und X ergänzt.
- Punktevergabe-Sound ergänzt.


## v16 Host-4K-Workbench

- 4K-Hostansicht skaliert die Preview wieder als 1920er Szene, damit Kameras/Tabellen lesbar bleiben.
- Personen-/Kameraeinstellungen sind einklappbar.
- „Runde vorbereiten“ und „Gespeicherte Runden“ sind jetzt Tabs am selben Ort.
- Rechte Steuerleiste kompakter: Tabs oben, Live-Steuerung darunter.
- Sounds aus v15 bleiben enthalten.


## v17 Feedback/Sound/Testdaten

- Live-Steuerungsbuttons zeigen Zustände optisch an:
  - „Allen zeigen“ wird grün, wenn alle Antworten sichtbar sind.
  - „Eingabe sperren/freigeben“ zeigt den aktuellen Eingabezustand.
  - „Runde beenden“ wird grün, wenn keine Runde aktiv ist.
- Sound-Menü links ergänzt:
  - Sound an/aus
  - Lautstärke 0–200%
  - Haken/X/Punkte einzeln aktivierbar
  - Testbuttons für die Sounds
- Testantworten-Button ergänzt, um Bewertung/Bonus/Punktevergabe schnell zu testen.


## v18 Eingabe/Antwortformat

- Beim Runde-Beenden wird die Spielereingabe automatisch gesperrt.
- Sobald der Timer gestartet wird und die Eingabe frei ist, wird das Antwortfeld beim Kandidaten automatisch fokussiert.
- Beim Abschicken und Bearbeiten wird der erste Buchstabe jeder Antwort automatisch großgeschrieben.
