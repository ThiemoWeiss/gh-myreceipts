# GH MyReceipts — Agile Project Plan

Status: draft. The order below is proposed; it does not prescribe sprint length or delivery dates.

## Goal

Help Gospelhouse users prepare an expense reimbursement request in the prescribed paper form. The application is not intended to be a tamper-resistant expense ledger. Digital submission, legal compliance for digital workflows, and receipt text recognition are outside the initial scope.

## Working agreements

- Develop each feature on a feature branch. All changes to `main` require a pull request and successful CI checks.
- Use test-driven development: write a failing test first, implement the change, then run the relevant tests.
- Run automated tests and a build for every pull request. Link the successful test results in the pull request.
- Review changes carefully; approval by a second person is not mandatory.
- Manually check a printed output when changes affect the PDF or printing.
- Document delivered functionality in every currently available UI language. Maintain the project plan and architecture documentation in US English and write code comments in English.
- Do not act on assumptions without explicit permission; ask when a requirement is unclear.

## Cross-cutting requirements

- Build an installable PWA and deploy it using HTTPS on GitHub Pages.
- Use React, TypeScript, and Vite, with Vitest and React Testing Library for testing.
- The public repository is planned as `ThiemoWeiss/gh-myreceipts`. Do not commit real request data, IBANs, signatures, or secrets; use synthetic test data.
- The app must not transmit requests, IBANs, or signatures off the device, except when the user explicitly starts printing. Do not send requests electronically.
- Warn users that an exported backup contains personal data and that a device or cloud-synchronized destination may copy it beyond the device. The app cannot guarantee what the operating system does with exported files.
- Support Android. iPhone and iPad are targets but must be identified as untested until device testing is available.
- Offline operation after initial setup is desirable, but not a release requirement for version 1.

## Proposed milestones

### 1. First vertical slice: one receipt and a PDF

Deliver a German-language interface that captures one reimbursement request and one receipt and generates a PDF resembling the supplied form.

Status: implemented and manually verified.

Acceptance:
- The form captures the details needed for a reimbursement request and one receipt, including the selected billing office.
- The PDF presents the captured details in the form layout; sections starting with payment approval remain unfilled.
- The reference is the user-supplied `Gospelhouse-Antrag-Kostenerstattung.pdf` in `public/reference/`. Its upper "Belegnummer" field must not be filled, and it states that receipts must be submitted as loose attachments.
- Automated tests and build pass; a representative PDF is checked in a manual printout.
- User documentation is available in German.
- There is no request persistence, submission status, or automatic print dialog in this milestone. English and language switching follow later.

### 2. Open requests and receipt management

Status: implemented.

The user reports successful manual testing of the version 0.8.1 receipt-entry and request-creation changes, including on a Samsung Galaxy S23.

- Store data locally and allow multiple open requests.
- Allow creating a new request only when no open request lacks a billing office and at least one office has no open request. If the default is occupied, offer a cancellable selection of unoccupied offices; selecting one immediately creates the request. Assign the only remaining office automatically; without a default and with several offices available, leave the office blank. Later manual changes, preference adoption, or withdrawal may create duplicates.
- Add, edit, and delete receipt entries, with a maximum of ten entries per request. A backup merge may temporarily exceed this limit; adding receipts and generating a PDF remain blocked until the count is reduced.
- Add receipts from the section heading, initializing each new receipt with the current local date. Insert date separators while entering digits, and select zero amounts for replacement.
- Suggest unique descriptions from locally stored submitted requests while editing an open request. Filter case-insensitively by prefix or substring, including an existing description on focus; allow disabling suggestions in settings. Default to prefix matching with suggestions enabled.
- Navigate between open requests, submitted requests, settings, backup, and the topic-based help through the app menu. Provide disabled placeholders for contact, legal notice, and about; confirm deletion of an open request using the trash control next to its office.
- Group applicant details and receipts in independently collapsible sections; keep the receipt total visible when collapsed.
- Require a receipt number, date, description, and amount for each entered receipt.
- Calculate the total automatically. Accept positive, negative, and zero amounts with two decimal places.
- Provide optional automatic receipt numbering per request, starting at 1 and continuing after the highest existing positive integer. Allow manual changes and confirmed renumbering from 1; warn about duplicate trimmed numbers without blocking PDF generation.

### 3. Preferences and languages

Status for version 1.x.x: English (US) and language switching are deferred. The complete 1.x.x UI remains German.

Status preferences: applicant defaults and selected-open-request adoption are implemented for automated verification.

- Provide a settings view with an app-wide appearance choice: system (default), light, or dark.
- Group settings by purpose and use accessible switches for on/off options; keep checkboxes for selecting requests before applying defaults. Disable signature controls when signature inclusion is off without deleting the local graphic.
- Provide independent default expansion settings for applicant details and receipts. Apply them at startup and when returning from settings; keep manual changes when switching requests.
- Automatic receipt numbering is a default for new requests and can be adopted by individually selected open requests.
- Provide defaults for donation waiver, applicant name, email, IBAN, and exactly one billing office.
- Allow the user to save those five fields from an open or submitted request as defaults after confirmation, including empty values. Keep other settings and existing requests unchanged.
- The form lists these billing offices: GH AA, GH DON, GH FLB, GH GD, GH NÖ, GH SHA, GH WÜ, and GH Zentrale.
- Provide settings for automatic receipt numbering, automatic applicant-signature date on submission, currency symbol, and use of a locally copied JPG or PNG signature.
- Use the current submission date and signature settings for previews and submissions of all open requests; record the applied settings with submitted requests.
- Offer `YYYY-mm-dd` and `dd.mm.YYYY` for date input and display, previewed using the current date; default to `dd.mm.YYYY`.
- Store the date format per request; apply the default to new requests and selected open requests. Convert valid dates without changing their meaning, retain unclear text with a non-blocking warning, and use the request format in the PDF.
- Use `€` as the default currency symbol. Initially support one currency; the symbol is for display.
- Let users choose which open requests receive a configuration change; do not change submitted requests.
- Add English (US), language switching, and corresponding English user documentation.

### 4. Submission and correction

Status: submission, locally retained PDFs, withdrawal, deletion, and date and signature support are implemented. The user confirmed successful physical print checks for JPG and PNG signatures; the test device and browser were not specified. The user also reports satisfactory Firefox testing on a Samsung Galaxy S23 for earlier functionality; remaining device and browser coverage remains open.

- Validate name, billing office, and at least one receipt. Require IBAN for reimbursement. Format a provided IBAN in four-character groups and validate its 22-character structure and check digits before submission; retain existing stored values until edited.
- Add the donation-waiver option, which does not require IBAN.
- Mark the request submitted when the user initiates submission after validation, create the PDF, and immediately open the print dialog. Printing is explicitly started by the user.
- Apply the current configured date and signature behavior. If signature inclusion is enabled but the local copy is missing or unreadable, warn before submission and allow the user to submit without it.
- If PDF generation fails, let the user decide what happens to the request status. Do not prompt after the print dialog; provide a separate action to change the status.
- On withdrawal, remove the submitted PDF, submission date, applicant-signature date, and request's signature copy; retain the settings signature. If an older open or imported request still contains an applicant-signature date, ask whether to retain or update it on submission.
- Show PDF previews in a modal dialog that must be closed before continuing in the form or navigation.
- Leave payment approval and later sections unfilled. Do not electronically send the request.
- Group submitted requests by billing office, submission date, or receipt date in collapsible groups, with selectable group order and newest submissions first within each group. Allow one-time entry of missing submission dates.

### 5. Backup and platform verification

Status: local JSON export and import for requests, submitted PDFs, preferences, and optional signature graphics are implemented for automated verification; manual verification of the updated backup flow remains pending.

- Provide local export and import for settings and requests. At export, let the user choose whether to include locally stored signature graphics and warn about the risks.
- Ask whether each conflicting imported request is current; let the user skip it, replace the existing request, or merge receipts. Keep existing request fields and matching receipt IDs when merging. Do not write staged imports until all conflicts are resolved.
- Preserve existing duplicate open offices, but do not add more through backup import. Submitted requests do not occupy an open-request office.
- With explicit confirmation, allow unreadable stored requests or preferences to be replaced from a backup. Check for storage changes during import and report save or rollback failures.
- Verify the supported Android experience using available devices and browsers.
- The user reports a short iPhone SE test on iOS 27.2.1 without relevant deviations. Complete iPhone and iPad device verification remains open.
- Assess offline behavior and add support where feasible without presenting it as a version 1 requirement.
- Supply a web app manifest and Android and Apple home-screen icons. Device testing of the new installation flow is pending; offline operation is not yet implemented.

The milestones are a proposed ordering, not a commitment to implement each as one pull request. Keep feature branches and PRs small enough for meaningful review.

## Future feature ideas

- Search and filter submitted requests.

## Questions to resolve before the affected work

- **PDF library:** pdf-lib is selected for the first vertical slice. It supports loading and modifying the supplied one-page PDF, browser-based output, MIT licensing, maintenance, and automated verification. jsPDF can create PDF documents but requires additional template-overlay integration for this workflow.
- **Minimum browser versions:** test Chrome and Firefox on Android 17 first. The user reports a short iPhone SE test; broader iPhone and iPad testing and supported versions remain open.
- **Backup import:** existing settings take precedence. For each request-ID or billing-office conflict, the user decides whether to skip or replace; requests with distinct IDs can also be added separately unless this would add another open request for an already occupied office. Select among multiple billing-office matches; exact ID matches take precedence. Only open requests can be merged, retaining existing request fields and receipt IDs.
- **Receipt numbering:** warn for duplicate receipt numbers but allow submission. A deleted receipt does not trigger automatic renumbering; renumbering is a separate manual action.
- **Numbering details:** automatic numbering defaults to on for existing and new requests. A new receipt uses one more than the highest existing positive integer; non-integer numbers are ignored. Duplicate comparison trims outer whitespace but otherwise compares exact text. Confirm before renumbering all receipts in an open request.
- **Submitted request PDF:** freeze submitted-request data and PDF output as-is. Configuration changes must not change them.
- **Local storage safeguards:** warn when browser data may be deleted or lost, and warn that export files contain personal data. Do not provide automatic export to cloud destinations.

Revisit priorities after each usable increment. Ordinary entry or PDF submission of more than ten receipts, receipt OCR, and a secure digital submission process are future topics, not commitments for the initial version.
