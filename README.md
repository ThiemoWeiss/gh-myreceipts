# GH MyReceipts

An application for preparing Gospelhouse expense reimbursement requests.

## German usage

The first milestone provides a German form for one reimbursement request and one receipt:

1. Enter the applicant name, email address, and IBAN unless you waive reimbursement.
2. Select exactly one billing office.
3. Enter the receipt number, date, description, and amount.
4. Select "PDF erzeugen" to download a PDF based on the supplied Gospelhouse form.

The PDF leaves the upper "Belegnummer" field and all payment approval fields unfilled.

## Open requests

The application stores open requests locally in the browser:

1. Use "Neuen Antrag erstellen" to add another open request.
2. Switch between open requests in the request list.
3. Use "Beleg hinzufügen" to add up to ten receipts.
4. Edit receipt fields directly or remove a receipt with "Beleg löschen".
5. The total is calculated automatically and shown with two decimal places.

## Preferences

The "Konfiguration" panel stores applicant defaults locally:

1. Configure name, email, IBAN, donation waiver, and billing office.
2. Select one or more open requests.
3. Use "Vorgaben übernehmen" to apply the preferences only to those open requests.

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
