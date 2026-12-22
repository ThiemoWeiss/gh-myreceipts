# GH MyReceipts

An application for preparing Gospelhouse expense reimbursement requests.

## Bedienung

1. Wähle eine Abrechnungsstelle und gib Name, Vorname und gegebenenfalls E-Mail und IBAN ein.
2. Klappe „Antragsdaten“ und „Belege“ bei Bedarf unabhängig voneinander ein oder aus.
3. Füge im Bereich „Belege“ bis zu zehn Belege hinzu und gib jeweils Belegnummer, Datum, Beschreibung und Betrag ein.
4. Wähle „PDF erzeugen“, um eine Vorschau und einen Download des PDFs zu erhalten.

Das obere Feld „Belegnummer“ und die Felder ab „Zahlungsfreigabe“ bleiben im PDF unausgefüllt.

### Offene Anträge und Belege

Offene Anträge werden lokal im Browser gespeichert. Mit „Neuen Antrag erstellen“ kannst du weitere Anträge anlegen und über die Liste zwischen ihnen wechseln.

Ein neuer Beleg öffnet sich zur Eingabe. Änderungen werden automatisch gespeichert. Tippe auf die Belegzeile, um die Eingabe ein- oder auszuklappen. Beim Öffnen eines anderen Belegs klappt die Eingabe ebenfalls zu. Das Papierkorbsymbol löscht den jeweiligen Beleg. Der automatisch berechnete Gesamtbetrag bleibt auch bei zugeklapptem Belegbereich sichtbar.

Die automatische Belegnummerierung ist zunächst aktiviert und beginnt pro Antrag bei 1. Neue Belege erhalten die nächste Nummer nach der höchsten vorhandenen positiven ganzzahligen Nummer; andere Nummern werden dabei nicht berücksichtigt. Du kannst jede Nummer ändern. Gelöschte Belege hinterlassen Lücken. Mit „Belege neu nummerieren“ kannst du nach Bestätigung alle Nummern des aktuellen Antrags in ihrer Reihenfolge ab 1 überschreiben.

Gleiche Belegnummern werden angezeigt, verhindern aber nicht die PDF-Erzeugung. Äußere Leerzeichen werden beim Vergleich ignoriert; `1` und `01` gelten als unterschiedlich.

### Einstellungen

Über das Zahnradsymbol „Einstellungen“ gelangst du auf eine eigene Seite. Unter „Erscheinungsbild“ kannst du zwischen „Systemeinstellung“, „Hell“ und „Dunkel“ wählen. Standard ist die Systemeinstellung; die Änderung gilt sofort für die gesamte App und wird lokal gespeichert.

Dort werden auch Vorgaben für Name, E-Mail, IBAN, Spendenverzicht und Abrechnungsstelle lokal gespeichert. Wähle offene Anträge aus und übernimm die Vorgaben mit „Vorgaben übernehmen“. Mit „Zurück zum Antrag“ kehrst du zum Formular zurück.

Für das Datum stehen `TT.MM.JJJJ` (Standard) und `JJJJ-MM-TT` zur Auswahl; die Einstellungen zeigen Beispiele mit dem aktuellen Datum. Die Vorgabe gilt für neue Anträge und für ausgewählte Anträge nach „Vorgaben übernehmen“. Dabei werden auch die übrigen Vorgaben übernommen. Eindeutig gültige Datumsangaben werden ins gewählte Format umgewandelt; unvollständige, ungültige oder anders geschriebene Angaben bleiben unverändert. Die App warnt davor und markiert die betroffenen Belege und Datumsfelder rot, erlaubt aber die PDF-Erzeugung mit diesen unveränderten Angaben. Gültige Daten erscheinen im PDF im Format des jeweiligen Antrags.

Für „Antragsdaten“ und „Belege“ kannst du unabhängig festlegen, ob sie standardmäßig aufgeklappt sind. Die Vorgaben gelten beim Appstart und nach der Rückkehr aus den Einstellungen; beim Wechsel zwischen Anträgen bleibt der aktuelle Zustand erhalten.

Neue Anträge erhalten die gespeicherten Vorgaben automatisch. Ist die vorgegebene Abrechnungsstelle bereits einem anderen offenen Antrag zugeordnet, bleibt sie beim neuen Antrag oder bei der Übernahme in einen anderen Antrag leer; die übrigen Vorgaben werden übernommen. Wähle dann eine freie Abrechnungsstelle. Nach der Übernahme musst du eine zuvor erzeugte PDF-Vorschau erneut erzeugen.

Die automatische Belegnummerierung lässt sich dort für neue Anträge ein- oder ausschalten. Für vorhandene Anträge gilt die Änderung erst, wenn du sie auswählst und „Vorgaben übernehmen“ betätigst; dabei werden auch die übrigen Vorgaben übernommen. Bei ausgeschalteter Automatik bleibt die Nummer neuer Belege zunächst leer.

Wenn gespeicherte Vorgaben nicht gelesen oder Änderungen nicht gespeichert werden können, erscheint eine Warnung und die Bearbeitung der Vorgaben wird gesperrt. Ungültige gespeicherte Vorgaben werden nicht überschrieben.

### Datensicherung

Unter „Einstellungen“ → „Datensicherung“ kannst du Anträge und Einstellungen als JSON-Datei exportieren und eine solche Datei wieder importieren. Die Datei enthält persönliche Daten und IBANs **unverschlüsselt**. Wähle den Speicherort sorgfältig: Das Betriebssystem oder eine Cloud-Synchronisierung kann die Datei auf andere Geräte oder Server kopieren. Browserdaten können gelöscht werden oder verloren gehen; eine Sicherung garantiert keine dauerhafte Aufbewahrung.

Beim Import bleiben vorhandene Vorgaben unverändert. Neue Anträge werden ergänzt. Trifft ein gesicherter Antrag auf dieselbe Antrags-ID oder Abrechnungsstelle, kannst du ihn auslassen, den vorhandenen Antrag ersetzen oder beide zusammenführen. Beim Zusammenführen bleiben die vorhandenen Antragsdaten und Belege mit gleicher ID erhalten; andere Belege werden ergänzt. Die Entscheidungen werden erst nach Abschluss aller Konflikte gespeichert. Ein Import kann vorher abgebrochen werden.

Enthält ein zusammengeführter Antrag mehr als zehn Belege, entferne überzählige Belege, bevor du ein PDF erzeugst. Weitere Belege können erst unterhalb der Grenze hinzugefügt werden. Steht ein importierter Antrag mit mehreren vorhandenen Anträgen gleichzeitig in Konflikt, wird der Import abgebrochen; löse die Konflikte vor einem erneuten Versuch auf.

Kann die App lokale Anträge oder Vorgaben nicht lesen, bleiben die ursprünglichen Daten erhalten. Beim Import kannst du ausdrücklich entscheiden, ob sie durch die Sicherung ersetzt werden sollen. Falls Änderungen nicht gespeichert werden können, warnt die App; du kannst die aktuellen Anträge exportieren. Der Import ist bis zum erfolgreichen Speichern gesperrt. Bearbeite Daten während eines Imports nicht in anderen Tabs.

Eine Unterschrift wird noch nicht unterstützt und ist deshalb nicht Bestandteil der Sicherung. iPhone und iPad sind bisher nicht auf Geräten getestet.

Sicherungen aus Version 0.4.0 bis 0.6.0 bleiben importierbar. Fehlen die neuen Einstellungen, gelten zunächst das Datumsformat `TT.MM.JJJJ` und aufgeklappte Bereiche. Fehlt das Erscheinungsbild, gilt die Systemeinstellung; bei Sicherungen aus Version 0.4.0 ist auch die automatische Belegnummerierung zunächst aktiviert. Neue Sicherungen können von älteren App-Versionen nicht importiert werden.


## Development

Requirements: Node.js 22.13 or later within the 22.x release line, and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run lint
```

See the [agile project plan](docs/agile-project-plan.md) and [architecture](docs/architecture.md) for the agreed goals and open decisions.
