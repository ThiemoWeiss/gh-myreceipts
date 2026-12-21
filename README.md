# GH MyReceipts

An application for preparing Gospelhouse expense reimbursement requests.

## Bedienung

1. Wähle eine Abrechnungsstelle und gib Name, Vorname und gegebenenfalls E-Mail und IBAN ein.
2. Klappe die Antragsdaten bei Bedarf über „Antragsdaten“ ein oder aus.
3. Füge bis zu zehn Belege hinzu und gib jeweils Belegnummer, Datum, Beschreibung und Betrag ein.
4. Wähle „PDF erzeugen“, um eine Vorschau und einen Download des PDFs zu erhalten.

Das obere Feld „Belegnummer“ und die Felder ab „Zahlungsfreigabe“ bleiben im PDF unausgefüllt.

### Offene Anträge und Belege

Offene Anträge werden lokal im Browser gespeichert. Mit „Neuen Antrag erstellen“ kannst du weitere Anträge anlegen und über die Liste zwischen ihnen wechseln.

Ein neuer Beleg öffnet sich zur Eingabe. Änderungen werden automatisch gespeichert. Tippe auf die Belegzeile, um die Eingabe ein- oder auszuklappen. Beim Öffnen eines anderen Belegs klappt die Eingabe ebenfalls zu. Das Papierkorbsymbol löscht den jeweiligen Beleg. Der Gesamtbetrag wird automatisch berechnet.

### Konfiguration

Über „Konfiguration“ gelangst du auf eine eigene Seite. Dort werden Vorgaben für Name, E-Mail, IBAN, Spendenverzicht und Abrechnungsstelle lokal gespeichert. Wähle offene Anträge aus und übernimm die Vorgaben mit „Vorgaben übernehmen“. Mit „Zurück zum Antrag“ kehrst du zum Formular zurück.

Neue Anträge erhalten die gespeicherten Vorgaben automatisch. Ist die vorgegebene Abrechnungsstelle bereits einem anderen offenen Antrag zugeordnet, bleibt sie beim neuen Antrag oder bei der Übernahme in einen anderen Antrag leer; die übrigen Vorgaben werden übernommen. Wähle dann eine freie Abrechnungsstelle. Nach der Übernahme musst du eine zuvor erzeugte PDF-Vorschau erneut erzeugen.

Wenn gespeicherte Vorgaben nicht gelesen oder Änderungen nicht gespeichert werden können, erscheint eine Warnung und die Bearbeitung der Vorgaben wird gesperrt. Ungültige gespeicherte Vorgaben werden nicht überschrieben.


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
