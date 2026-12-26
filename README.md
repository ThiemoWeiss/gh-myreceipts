# GH MyReceipts

An application for preparing Gospelhouse expense reimbursement requests.

## Bedienung

Diese Anleitung findest du auch in der App über „Hilfe“ im Menü, nach Themen aufklappbar.

Mit dieser App kannst du Auslagen für das Gospelhouse als Spende registrieren oder dir erstatten lassen. Reiche die Belege für deine Auslagen zusammen mit dem Antrag ein. Ordne die Auslagen einer Abrechnungsstelle (einem Standort) zu. Die App sieht grundsätzlich höchstens einen offenen Antrag pro Abrechnungsstelle vor; bereits vorhandene doppelte Zuordnungen bleiben jedoch bestehen.

1. Wähle eine Abrechnungsstelle und gib Name, Vorname und gegebenenfalls E-Mail und IBAN ein.
2. Klappe „Antragsdaten“ und „Belege“ bei Bedarf unabhängig voneinander ein oder aus.
3. Füge im Bereich „Belege“ bis zu zehn Belege hinzu und gib jeweils Belegnummer, Datum, Beschreibung und Betrag ein.
4. Wähle das PDF-Symbol für eine Vorschau oder „Einreichen“, um den Antrag zu speichern und den Druckdialog zu öffnen.

Das obere Feld „Belegnummer“ und die Felder ab „Zahlungsfreigabe“ bleiben im PDF unausgefüllt.

### Offene Anträge und Belege

Anträge werden lokal im Browser gespeichert. Über das Menü mit den drei waagerechten Strichen wechselst du zwischen offenen Anträgen, eingereichten Anträgen, Einstellungen, Datensicherung und Hilfe; standardmäßig sind die offenen Anträge ausgewählt. „Kontakt“, „Impressum“ und „Über“ sind noch nicht verfügbar. Mit dem Pluszeichen bei den Abrechnungsstellen kannst du weitere Anträge anlegen, sofern kein offener Antrag ohne Abrechnungsstelle besteht und noch nicht alle Abrechnungsstellen einen offenen Antrag haben. Ist die vorgegebene Abrechnungsstelle bereits belegt, tippe auf eine andere freie Abrechnungsstelle; der Antrag wird sofort angelegt. Alternativ kannst du abbrechen. Ist nur noch eine Abrechnungsstelle frei, wird sie ohne Nachfrage verwendet. Ohne Vorgabe bleibt die Abrechnungsstelle bei mehreren freien Stellen zunächst leer. Nachträglich kannst du eine bereits belegte Abrechnungsstelle auswählen; auch vorhandene Duplikate bleiben erhalten. Der Papierkorb neben einer Abrechnungsstelle löscht den zugehörigen offenen Antrag nach Bestätigung.

Die IBAN wird in Viererblöcken und einem abschließenden Zweierblock angezeigt und in das PDF übernommen. Gib zuerst zwei Buchstaben und danach 20 Ziffern ein; Leerzeichen werden ergänzt. Das gilt auch für die IBAN-Vorgabe in den Einstellungen. Vor dem Einreichen prüft die App bei einer angegebenen IBAN Länge, Aufbau und Prüfziffer; das prüft nicht, ob das Konto existiert. IBANs mit anderer Länge oder Buchstaben nach den ersten beiden Zeichen werden nicht akzeptiert. Vorhandene gespeicherte Werte bleiben unverändert, müssen aber gegebenenfalls vor dem Einreichen korrigiert werden. Bei Spendenverzicht darf die IBAN leer bleiben.

Mit dem Pluszeichen in der Zeile „Belege“ fügst du einen Beleg hinzu und öffnest ihn zur Eingabe. Änderungen werden automatisch gespeichert. Tippe auf die Belegzeile, um die Eingabe ein- oder auszuklappen. Beim Öffnen eines anderen Belegs klappt die Eingabe ebenfalls zu. Das Papierkorbsymbol löscht den jeweiligen Beleg. Der automatisch berechnete Gesamtbetrag bleibt auch bei zugeklapptem Belegbereich sichtbar.

Beim Antippen einer leeren Beschreibung zeigt die App Belegtexte aus lokal gespeicherten eingereichten Anträgen an. Beim Tippen oder bei bereits gefülltem Feld werden passende Texte angezeigt; Groß- und Kleinschreibung wird ignoriert. Gleiche Texte erscheinen nur einmal, wobei auch äußere Leerzeichen beim Vergleich ignoriert werden. Tippe auf einen Vorschlag, um ihn zu übernehmen, oder schreibe frei weiter. Du kannst die Liste auch mit den Pfeiltasten und Enter bedienen und mit Escape schließen. Gelöschte oder zurückgezogene Anträge liefern keine Vorschläge mehr, sofern derselbe Text nicht in einem anderen eingereichten Antrag steht.

Ein neuer Beleg erhält zunächst das heutige Datum im Datumsformat des Antrags. Du kannst es ändern. Bei der Zifferneingabe ergänzt die App die Trennzeichen automatisch, zum Beispiel `23122026` zu `23.12.2026`. Bereits gespeicherte Belegdaten werden nicht geändert. Beim Antippen eines leeren Betrags oder `0,00` wird der gesamte Wert zum Überschreiben markiert; das Währungszeichen steht neben dem Feld.

Die automatische Belegnummerierung ist zunächst aktiviert und beginnt pro Antrag bei 1. Neue Belege erhalten die nächste Nummer nach der höchsten vorhandenen positiven ganzzahligen Nummer; andere Nummern werden dabei nicht berücksichtigt. Du kannst jede Nummer ändern. Gelöschte Belege hinterlassen Lücken. Mit „Belege neu nummerieren“ kannst du nach Bestätigung alle Nummern des aktuellen Antrags in ihrer Reihenfolge ab 1 überschreiben.

Gleiche Belegnummern werden angezeigt, verhindern aber nicht die PDF-Erzeugung. Äußere Leerzeichen werden beim Vergleich ignoriert; `1` und `01` gelten als unterschiedlich.

### Einreichen und Zurückziehen

„Einreichen“ ist verfügbar, sobald mindestens ein vollständiger Beleg mit gültigem Betrag vorhanden ist. Beim Einreichen prüft die App Name, Abrechnungsstelle und alle Belege; bei Erstattung ist auch die IBAN erforderlich. Unklare Datumsangaben bleiben nach einer Warnung zulässig. Anschließend wird der Antrag lokal als eingereicht gespeichert, ein PDF erzeugt und der Druckdialog geöffnet. Das Drucken startest du ausdrücklich im Dialog; ein elektronischer Versand findet nicht statt.

Das eingereichte PDF bleibt zusammen mit den Antragsdaten lokal erhalten. Nach dem Einreichen öffnet sich die PDF-Vorschau als Dialog. Schließe ihn, bevor du im Formular oder Menü weiterarbeitest; du kannst das PDF im Dialog drucken oder herunterladen. Eingereichte Anträge sind schreibgeschützt und erhalten keine geänderten Vorgaben. Über das PDF-Symbol kannst du das gespeicherte PDF erneut öffnen. Falls der Browser den Druckdialog nicht öffnet, verwende „PDF drucken“ oder die Druckfunktion der Vorschau.

Unter „Eingereichte Anträge“ kannst du nach Abrechnungsstelle, Einreichungsdatum oder Belegdatum gruppieren und die Gruppen auf- oder absteigend sortieren. Die Gruppen und Anträge sind zunächst zugeklappt. Tippe auf einen Antrag, um seine Daten direkt darunter aufzuklappen; das Papierkorbsymbol daneben löscht ihn nach Bestätigung. Innerhalb einer Gruppe stehen die neuesten Einreichungen zuerst; Anträge ohne bekanntes Einreichungsdatum stehen zuletzt. Ein Antrag mit mehreren Belegdaten erscheint unter jedem dieser Daten. Fehlende oder ungültige Belegdaten stehen in einer eigenen Gruppe.

Für neue Einreichungen speichert die App das lokale Tagesdatum. Bei älteren Einreichungen kannst du ein fehlendes Einreichungsdatum nachtragen; bis dahin erscheint der Antrag in der Gruppe „Einreichungsdatum unbekannt“. Prüfe die Eingabe vor der Bestätigung: Nach dem Speichern kann das Datum nicht geändert werden. Beim Zurückziehen wird es verworfen; bei einer erneuten Einreichung wird das aktuelle Datum gespeichert.

Auch beim Nachtragen kannst du das Datum ohne Trennzeichen eingeben. Hier wird kein Datum vorgegeben, damit du das ursprüngliche Einreichungsdatum bewusst angibst.

Schlägt die PDF-Erzeugung oder -Speicherung fehl, entscheidest du, ob der Antrag offen bleiben oder ohne PDF eingereicht sein soll. Für einen eingereichten Antrag ohne PDF kannst du die Erzeugung erneut versuchen. Fehlgeschlagene Speicherung und Änderungen in anderen Tabs werden angezeigt; prüfe in diesem Fall den Antragsstatus und die lokale Speicherung.

Mit „Antrag zurückziehen“ wird der Antrag nach Bestätigung wieder bearbeitbar. Das gespeicherte PDF, das Einreichungs- und Unterschriftsdatum sowie die Unterschriftskopie des Antrags werden dabei entfernt; die Unterschriftsvorgabe in den Einstellungen bleibt erhalten. Bei einer erneuten Einreichung wird ein neues PDF mit den dann aktuellen Einreichungseinstellungen erzeugt. Enthält ein früher zurückgezogener oder importierter offener Antrag noch ein Unterschriftsdatum, fragt die App bei eingeschaltetem automatischem Datum, ob es aktualisiert werden soll. Eingereichte Anträge können nach Bestätigung auch gelöscht werden. Nach dem Druckdialog wird nicht nachgefragt, ob der Druck erfolgreich war.

### Einstellungen

Über das Menü gelangst du auf die Seite „Einstellungen“. Die Bereiche „Darstellung“, „Vorgaben für neue Anträge“ und „Einreichen“ fassen zusammengehörige Einstellungen zusammen; die Datensicherung hat einen eigenen Menüpunkt. Unter „Erscheinungsbild“ kannst du zwischen „Systemeinstellung“, „Hell“ und „Dunkel“ wählen. Standard ist die Systemeinstellung; die Änderung gilt sofort für die gesamte App und wird lokal gespeichert. Schalter zeigen Ein und Aus auch durch ihre Stellung an. Die Auswahl der offenen Anträge zur Übernahme bleibt eine Mehrfachauswahl mit Checkboxen.

Dort werden auch Vorgaben für Name, E-Mail, IBAN, Spendenverzicht und Abrechnungsstelle lokal gespeichert. Wähle im Bereich „Offene Anträge übernehmen“ mindestens einen Antrag aus und übernimm die Vorgaben mit „Vorgaben übernehmen“. Ohne Auswahl ist der Button inaktiv. Über das Menü kehrst du zum Formular zurück.

Mit der Diskette unter „Antragsdaten“ kannst du diese fünf Angaben aus einem offenen oder eingereichten Antrag nach Bestätigung als Vorgaben speichern. Auch leere Felder ersetzen vorhandene Vorgaben. Andere Einstellungen und bereits vorhandene Anträge bleiben dabei unverändert; offene Anträge kannst du bei Bedarf anschließend in den Einstellungen auswählen und die Vorgaben übernehmen. Ein gespeicherter eingereichter Antrag und sein PDF werden nicht verändert.

Für das Datum stehen `TT.MM.JJJJ` (Standard) und `JJJJ-MM-TT` zur Auswahl; die Einstellungen zeigen Beispiele mit dem aktuellen Datum. Die Vorgabe gilt für neue Anträge und für ausgewählte Anträge nach „Vorgaben übernehmen“. Dabei werden auch die übrigen Vorgaben übernommen. Eindeutig gültige Datumsangaben werden ins gewählte Format umgewandelt; unvollständige, ungültige oder anders geschriebene Angaben bleiben unverändert. Die App warnt davor und markiert die betroffenen Belege und Datumsfelder rot, erlaubt aber die PDF-Erzeugung mit diesen unveränderten Angaben. Gültige Daten erscheinen im PDF im Format des jeweiligen Antrags.

Für „Antragsdaten“ und „Belege“ kannst du unabhängig festlegen, ob sie standardmäßig aufgeklappt sind. Die Vorgaben gelten beim Appstart und nach der Rückkehr aus den Einstellungen; beim Wechsel zwischen Anträgen bleibt der aktuelle Zustand erhalten.

Unter „Darstellung“ kannst du die standardmäßig eingeschalteten Belegtextvorschläge abschalten und auswählen, ob ein Text mit der Eingabe beginnen muss (Vorgabe) oder sie enthalten darf. Die Einstellung gilt sofort für offene Anträge. Die Vorschläge werden nur auf dem Gerät aus den vorhandenen eingereichten Anträgen ermittelt; eine eigene Historie wird nicht angelegt.

Neue Anträge erhalten die gespeicherten Vorgaben automatisch. Nach der Übernahme in einen offenen Antrag musst du eine zuvor erzeugte PDF-Vorschau erneut erzeugen.

Die automatische Belegnummerierung lässt sich dort für neue Anträge ein- oder ausschalten. Für vorhandene Anträge gilt die Änderung erst, wenn du sie auswählst und „Vorgaben übernehmen“ betätigst; dabei werden auch die übrigen Vorgaben übernommen. Bei ausgeschalteter Automatik bleibt die Nummer neuer Belege zunächst leer.

Datum und Unterschrift lassen sich unabhängig voneinander einstellen. Für die PDF-Vorschau und das Einreichen offener Anträge gelten jeweils die aktuellen Einstellungen; eine Übernahme in einzelne Anträge ist dafür nicht nötig. Das automatische Unterschriftsdatum ist zunächst eingeschaltet, die Unterschrift ausgeschaltet. Ist „Unterschrift beim Einreichen einfügen“ ausgeschaltet, sind die Signaturdetails inaktiv; eine bereits gespeicherte Grafik bleibt erhalten. Schalte die Funktion ein und wähle eine JPG- oder PNG-Datei; die App speichert eine lokal aufbereitete Kopie. Vorhandene PNG-Transparenz bleibt erhalten; ein weißer PNG-Hintergrund wird nicht automatisch entfernt. Bei JPGs lässt eine Überblendung den Formularhintergrund durchscheinen; bei farbigem oder ungleichmäßigem Hintergrund kann das Ergebnis abweichen. Richte die Grafik im Formularausschnitt durch Verschieben oder mit den Versatzfeldern in Millimetern aus und ändere die Größe per Regler oder Prozentwert. Eine neue Grafik übernimmt zunächst die bisherigen Werte. Prüfe die Platzierung und das Aussehen in der PDF-Vorschau.

Eingereichte Anträge und PDFs behalten ihre zum Einreichen verwendeten Einstellungen und Grafiken. Das Entfernen der Vorgabe entfernt keine Kopien aus eingereichten Anträgen oder gespeicherten PDFs. Bei fehlender oder nicht lesbarer Grafik fragt die App vor dem Einreichen, ob du ohne Unterschrift fortfahren möchtest. Können die aktuellen Einstellungen nicht gelesen werden, werden Vorschau und Einreichen nicht mit Ersatzwerten fortgesetzt.

Ist das automatische Datum eingeschaltet, zeigt die Vorschau bei einem offenen Antrag das gespeicherte frühere Unterschriftsdatum oder, falls keines vorhanden ist, das aktuelle Datum.

Wenn gespeicherte Vorgaben nicht gelesen oder Änderungen nicht gespeichert werden können, erscheint eine Warnung und die Bearbeitung der Vorgaben wird gesperrt. Ungültige gespeicherte Vorgaben werden nicht überschrieben.

### Datensicherung

Unter „Datensicherung“ im Menü kannst du offene und eingereichte Anträge einschließlich gespeicherter PDFs und Einreichungsdaten sowie Einstellungen als JSON-Datei exportieren und wieder importieren. Die Datei enthält persönliche Daten und IBANs **unverschlüsselt**. Wähle den Speicherort sorgfältig: Das Betriebssystem oder eine Cloud-Synchronisierung kann die Datei auf andere Geräte oder Server kopieren. Browserdaten können gelöscht werden oder verloren gehen; eine Sicherung garantiert keine dauerhafte Aufbewahrung.

Beim Import bleiben vorhandene Vorgaben unverändert. Trifft ein gesicherter Antrag auf dieselbe Antrags-ID oder Abrechnungsstelle, kannst du ihn auslassen oder den vorhandenen Antrag ersetzen. Bei unterschiedlicher ID kannst du ihn auch als weiteren Antrag hinzufügen, sofern dadurch kein zusätzlicher offener Antrag für eine bereits belegte Abrechnungsstelle entsteht. Auch Ersetzen ist gesperrt, wenn dadurch ein solcher zusätzlicher offener Antrag entstünde. Bereits vorhandene Duplikate bleiben erhalten; beim Import kannst du sie nicht um weitere offene Anträge derselben Abrechnungsstelle ergänzen. Bei mehreren passenden Anträgen wählst du den zu vergleichenden Antrag aus; eine übereinstimmende ID hat Vorrang. Zwei offene Anträge können zusammengeführt werden: Dabei bleiben vorhandene Antragsdaten und Belege mit gleicher ID erhalten; andere Belege werden ergänzt. Eingereichte Anträge können nicht zusammengeführt werden. Die Entscheidungen werden erst nach Abschluss aller Konflikte gespeichert. Ein Import kann vorher abgebrochen werden.

Enthält ein zusammengeführter Antrag mehr als zehn Belege, entferne überzählige Belege, bevor du ein PDF erzeugst. Weitere Belege können erst unterhalb der Grenze hinzugefügt werden.

Kann die App lokale Anträge oder Vorgaben nicht lesen, bleiben die ursprünglichen Daten erhalten. Beim Import kannst du ausdrücklich entscheiden, ob sie durch die Sicherung ersetzt werden sollen. Falls Änderungen nicht gespeichert werden können, warnt die App; du kannst die aktuellen Anträge exportieren. Der Import ist bis zum erfolgreichen Speichern gesperrt. Bearbeite Daten während eines Imports nicht in anderen Tabs.

Du kannst beim Export wählen, ob lokale Unterschriftsgrafiken in der Sicherung enthalten sein sollen. **Gespeicherte eingereichte PDFs können unabhängig von dieser Auswahl eine Unterschrift enthalten.** Vorhandene Vorgaben bleiben beim Import unverändert. Offene importierte Anträge verwenden für Vorschau und Einreichen die aktuellen Einstellungen; eine im Antrag enthaltene Grafik wird nicht automatisch zur Unterschriftsvorgabe. Ist dort das Einfügen eingeschaltet, aber keine Grafik verfügbar, erscheint vor dem Einreichen eine Warnung.

Ein kurzer Test auf einem iPhone SE mit iOS 27.2.1 zeigte laut Benutzer keine relevanten Abweichungen. Eine umfassende Prüfung auf iPhone und iPad steht noch aus.

Sicherungen aus früheren unterstützten Versionen bleiben importierbar. Fehlen die neuen Einstellungen, sind Belegtextvorschläge mit Anfangssuche eingeschaltet; außerdem gelten zunächst das Datumsformat `TT.MM.JJJJ` und aufgeklappte Bereiche. Fehlt das Erscheinungsbild, gilt die Systemeinstellung; bei Sicherungen aus Version 0.4.0 ist auch die automatische Belegnummerierung zunächst aktiviert. Für frühere eingereichte Anträge wird kein nachträgliches Unterschriftsdatum angenommen. Neue Sicherungen können von älteren App-Versionen nicht importiert werden.

### Zum Startbildschirm hinzufügen

Öffne die veröffentlichte App im Browser. Unter Android findest du im Browsermenü je nach Browser „Installieren“ oder „Zum Startbildschirm hinzufügen“. Auf iPhone und iPad kannst du in Safari über „Teilen“ und „Zum Home-Bildschirm“ eine Verknüpfung anlegen. Bezeichnungen und Ablauf hängen von Browser und Betriebssystem ab. Die neue Startbildschirm-Einbindung wurde noch nicht auf Android oder Apple-Geräten geprüft. Offline-Nutzung ist derzeit nicht eingerichtet.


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
