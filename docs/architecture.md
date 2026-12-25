# GH MyReceipts — Architecture

Status: draft. This is a lean architecture description inspired by arc42, not a complete arc42 document.

## 1. Requirements and quality goals

GH MyReceipts helps a user prepare a reimbursement request matching the supplied Gospelhouse paper form. The initial solution is an installable PWA; it does not electronically submit requests or serve as a tamper-resistant expense ledger.

Key qualities:

1. **Privacy:** request data, IBANs, and signatures stay on the device, except for explicitly initiated printing.
2. **Correctness:** validate required fields, calculate totals, and produce a usable PDF.
3. **Practicality:** support multiple local drafts and a print layout similar to the supplied form.
4. **Quality assurance:** use test-driven development, PR checks, and manual print checks for relevant changes.
5. **Accessibility across devices:** support Android; target iPhone and iPad, identified as untested until verified. Offline use after setup is desirable but not mandatory for version 1.

The first milestone is narrower: one reimbursement request, one receipt, German UI, and PDF generation, without request persistence, submission status, or automatic printing.

## 2. Constraints

- Repository: public `ThiemoWeiss/gh-myreceipts`; deployment: GitHub Pages over HTTPS.
- Feature branches for features; all changes to `main` require a pull request and successful CI checks. Run automated tests and a build on every PR, with successful test results linked in the PR.
- No requirement for a second person's approval; published code changes still require careful review.
- UI languages: German (Germany) and English (US), with English and language switching added after the first milestone.
- Documentation: architecture and agile plan in US English; user documentation in each available UI language; code comments in English.
- The first full request format permits at most ten receipt entries. Payment approval and subsequent sections are not filled by the app initially.
- The repository copy of `Gospelhouse-Antrag-Kostenerstattung.pdf` in `public/reference/` is the reference for the PDF's appearance. No exact pixel-level tolerance has yet been agreed. Its upper "Belegnummer" field must not be filled; the form says receipts must be submitted as loose attachments.
- The form lists the billing offices GH AA, GH DON, GH FLB, GH GD, GH NÖ, GH SHA, GH WÜ, and GH Zentrale; exactly one is selected per request.
- The selected application stack is React, TypeScript, and Vite, with Vitest and React Testing Library for testing. The PDF library is pdf-lib; supported browser versions are not yet selected.

## 3. System context

The user interacts with the PWA on their device. GitHub Pages serves the application code over HTTPS; the app is intended to process request data locally. On submission, the app generates a PDF and opens the print dialog; the user explicitly initiates printing.

The app must not send requests, IBANs, or signatures to GitHub Pages or another service. Serving the app still involves ordinary network connections to the hosting provider. Printing necessarily transfers the document to the selected printer.

The app stores a locally normalized JPG or PNG signature copy in settings and records the applicable copy with submitted requests. PNG alpha is preserved; JPGs use multiply blending over the form, which may darken nonwhite backgrounds. The local backup exports and imports requests and preferences as a JSON file, with an explicit choice about including signature graphics. Stored submitted PDFs can contain a signature regardless of that choice. The app warns that backups contain sensitive personal data and that the operating system or a cloud-synchronized destination can copy an exported file beyond the device. The app cannot guarantee the behavior of external synchronization.

## 4. Proposed building blocks

These are responsibilities, not selected libraries or a required code structure:

- **Interface:** request editing, preferences, language selection, submission, backup controls, and topic-based user help.
- **Request logic:** receipt limits, required fields, numbering starting over for each request, totals, and request status transitions.
- **Local persistence:** settings, requests, and an optional copied signature. Not required in the first milestone.
- **PDF generation:** produce a locally generated document resembling the provided form.
- **Browser and device integration:** file selection, local import/export, installation, and user-initiated printing.
- **Delivery and checks:** source control, build, automated tests, PR reporting, and HTTPS deployment.

No backend or electronic delivery service is part of the current proposal.

The in-app help renders the German user guide from the README at build time, using its `Bedienung` and `Development` headings to delimit the guide and its level-three headings for collapsible topics. Missing delimiters produce an explicit error. The bundled help makes no separate request for its content; this does not add offline support to the app.

## 5. Main flows

### First milestone

The user enters one reimbursement request and one receipt in German and generates a PDF. No request persistence or submission state is required.

### Submission flow

1. The user edits an open request with up to ten receipts.
2. The app checks the required request and receipt fields. On submission, a provided IBAN must have two letters, 20 digits, and valid check digits; existing stored values are not migrated. IBAN display and PDF output use four-character groups.
3. On submission, the request is stored as submitted with the local calendar date; the PDF is generated, stored locally, and displayed for printing. The applicant-signature date and JPG/PNG signature are independently optional.
4. The user starts printing explicitly. The browser cannot reliably confirm that paper was printed or distinguish every dialog outcome.
5. On PDF-generation or PDF-storage failure, the user decides the request status. Storage errors and concurrent changes are reported. After the print dialog, status changes are available through a separate action rather than an automatic prompt.
6. A submitted request can be withdrawn and corrected; withdrawal discards the stored PDF, submission date, applicant-signature date, and request's signature copy without changing the signature in settings. A submitted request can also be deleted after confirmation. For older open or imported requests that still have an applicant-signature date, the user chooses whether to retain or update it when automatic dating is enabled.

Submitted requests can be grouped by billing office, submission date, or receipt date. Groups are initially collapsed, their order is selectable, and requests within them are ordered by submission date, newest first. PDF previews open in a modal dialog that must be closed before form or menu interaction resumes. A request appears in each of its distinct receipt-date groups. Invalid receipt dates are grouped as unknown. Earlier submissions without a submission date can be assigned one once, after confirmation; it cannot subsequently be edited.

### Preferences and backup

Settings can provide applicant details and other defaults. The user chooses which open requests receive changes to applicant defaults; submitted requests are not changed. Submission date and signature settings instead apply directly to previews and submissions of all open requests and are captured with each submission. If settings cannot be read, the app does not silently use fallback submission options. Backup export includes settings and open and submitted requests, including stored PDFs; the user chooses whether to include signature graphics.

Users can copy the five applicant fields from an open or submitted request into local defaults after confirmation, including empty values. Other settings, requests, and submitted PDFs remain unchanged; stale or unreadable settings and storage failures are reported rather than overwritten.

Imports validate a versioned JSON format and stage changes before writing. Existing settings remain unless unreadable settings are explicitly replaced. A request conflicting by ID or billing office can be skipped or replaced; requests with different IDs can also be added separately. Adding or replacing is blocked when it would increase the number of open requests for an already occupied office, while existing duplicates remain intact. The user selects a match when multiple requests share the billing office; exact ID matches take priority. Two open requests can be merged, retaining existing fields and receipt IDs; submitted requests cannot be merged. Merged requests may temporarily exceed ten receipts, but PDF generation remains blocked until they are reduced. Storage snapshots detect intervening changes, and failed saves trigger rollback attempts with explicit failure reporting.

Automatic receipt numbering is stored with each request and defaults to on when migrating existing data. The preference applies to new requests and to existing requests selected for adoption. Backup format version 2 introduced both settings; version 1 imports migrate them to on.

The app-wide appearance setting supports system, light, and dark modes. System is the default and follows device changes. Backup format version 3 includes appearance; versions 1 and 2 import with the system default. Existing local settings retain precedence during import, and older app versions cannot read version 3 backups.

Settings use labeled switches for on/off options and checkboxes for the staged selection of open requests. Signature controls are disabled when signature inclusion is off; the stored graphic and placement remain intact.

Receipt-description suggestions are derived locally from currently submitted requests rather than maintained as a separate history. Suggestions are enabled by default and match case-insensitively by prefix or, optionally, substring. Duplicate descriptions are collapsed using case-insensitive comparison with surrounding whitespace ignored. Withdrawing or deleting a submitted request removes its contributions unless another submitted request contains them.

Date format is stored per request, with a default for new and individually selected open requests. A new receipt starts with the current local date; digit entry inserts separators according to the request format. Valid Gregorian dates are displayed and printed as `dd.mm.YYYY` or `YYYY-mm-dd`; unclear or invalid text is retained and produces a non-blocking warning. Merging receipts converts valid dates to the existing request's format. Independent app-wide section defaults apply at startup and on return from settings, not when switching requests. Backup format version 4 includes these settings; versions 1 through 3 migrate to German dates and expanded sections. Older app versions cannot import version 4 backups.

Backup format version 5 stores request status and the submitted PDF. Earlier backups migrate requests as open. Older app versions cannot import version 5 backups.

Backup format version 6 includes submission dates. Version 5 submissions without a date migrate with an unknown date; older app versions cannot import version 6 backups.

Backup format version 7 includes signature options, local graphics, placement, and applicant-signature dates. Earlier submitted requests without those options do not acquire a new applicant-signature date. Older app versions cannot import version 7 backups.

Backup format version 8 includes receipt-description suggestion settings. Earlier backups default to enabled prefix matching; older app versions cannot import version 8 backups.

## 6. Decisions and risks

- **Local browser storage:** browser data can be removed or evicted. A local backup reduces recovery risk but does not guarantee retention.
- **Signature:** the app uses a local copy rather than relying on continued access to the original JPG or PNG. A missing original does not invalidate the copy. If inclusion is enabled but the copy is missing or unreadable, warn before submission and allow the user to submit without it.
- **Print completion:** actual physical printing cannot be reliably verified by the PWA. The user controls printing and can change status separately.
- **External file synchronization:** a local export can still be synchronized by the device or a configured service; warn rather than claim this is technically preventable.
- **Public code:** test fixtures and logs must not contain real personal data or secrets. Do not introduce analytics or other data transfers that conflict with the privacy requirement.
- **Apple compatibility:** the user reports a short iPhone SE test on iOS 27.2.1 without relevant deviations. Comprehensive iPhone and iPad support remains unverified.
- **Home-screen integration:** a scoped web app manifest and local PNG icons support browser home-screen options, including an Apple touch icon. The new flow still needs device testing; no service worker or offline support is provided.
- **Digital processing:** legal and financial requirements for future electronic submission require separate investigation before that feature is designed.
- **PDF acceptance:** the first milestone requires field-exact placement on the supplied form, not only readable generated content.
- **PDF delivery:** preview remains available for open requests; submission stores the generated PDF and attempts to open the print dialog.
- **PDF library:** pdf-lib is selected. The npm package is MIT-licensed, has a smaller unpacked package footprint than jsPDF, and directly loads the existing template for field-exact browser-based overlay. jsPDF would require additional template integration.
- **Backup import:** existing settings take precedence. The user resolves request conflicts explicitly; merging is restricted to open requests and preserves existing fields and matching receipt IDs.
- **Duplicate receipts:** duplicate receipt numbers produce a warning but do not block submission.
- **Deleted receipts:** deleting a receipt leaves numbering gaps; renumbering is explicit and manual.
- **Receipt numbering:** new automatic numbers follow the highest existing positive integer in the request. Non-integer numbers are ignored. Duplicate detection trims outer whitespace and otherwise compares exact text; confirmed renumbering replaces all numbers in receipt order.
- **Submitted output:** submitted-request data and generated PDF output are preserved unchanged when settings change.
- **Browser storage:** the UI warns about browser data loss and export contents containing personal data.

## 7. Open decisions

- Confirm the Chrome and Firefox test matrix on Android 17.
- Assign an iPhone/iPad tester and supported versions when devices are available.
- Define the detailed controls and testing approach for local data access and export warnings.
