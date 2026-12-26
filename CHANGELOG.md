# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.14.0] - 2026-12-25

### Added
- Provide topic-based in-app help using the German user documentation

### Changed
- Explain the app's purpose, receipt requirement, and billing-office assignment in the help introduction

## [0.13.0] - 2026-12-25

### Added
- Suggest locally stored submitted receipt descriptions with configurable case-insensitive prefix or substring matching

### Changed
- Export backup format version 8 with receipt-suggestion preferences; older backups remain importable

## [0.12.0] - 2026-12-25

### Added
- Provide a web app manifest and home-screen icons for Android and Apple devices

### Changed
- Group settings, replace on/off checkboxes with switches, and retain checkboxes for staged request selection
- Disable signature details while signature inclusion is off without deleting the saved graphic
- Use current signature and date settings for open-request previews and submissions; clear submission date and signature copies on withdrawal
- Move backup to its own menu page and require PDF previews to be closed before continuing

## [0.8.1] - 2026-12-23

### Changed
- Move receipt creation to the section heading and remove the numbering-status text
- Default new receipt dates to today and add automatic date separators
- Select zero amounts for replacement and show the currency beside the input
- Avoid preselecting an occupied billing office for a new request; block creation while an open request is unassigned or all offices are occupied
- Prevent backup import from adding further open-request duplicates for an occupied office

## [0.8.0] - 2026-12-23

### Added
- Local submission, PDF retention, print dialog, and withdrawal for correction
- Selection among multiple billing-office conflicts during backup import
- Collapsible submitted-request groups by billing office, submission date, or receipt date, with group sorting
- Inline expandable submitted-request details and per-request confirmed deletion
- Local submission dates and one-time entry of missing dates for older submissions

### Changed
- Allow multiple open requests for the same billing office
- Export backup format version 6 with submitted requests, PDFs, and submission dates; retain older backup imports

## [0.7.0] - 2026-12-22

### Added
- Configurable date formats for new and selected open requests, with non-blocking warnings and field highlighting for unclear dates
- Independent default expansion settings for applicant details and receipts

### Changed
- Export backup format version 4 and retain import support for versions 1 through 3

## [0.6.0] - 2026-12-22

### Added
- App-wide system, light, and dark appearance settings

### Changed
- Rename the configuration view to settings and use an accessible gear icon
- Group applicant details and receipts in matching collapsible sections, keeping the total visible
- Export backup format version 3 with appearance settings; retain version 1 and 2 import support

## [0.5.0] - 2026-12-21

### Added
- Configurable per-request automatic receipt numbering and confirmed renumbering from 1
- Non-blocking warnings for duplicate receipt numbers

### Changed
- Export backup format version 2 with numbering settings; retain version 1 import support

## [0.4.0] - 2026-12-21

### Added
- Local JSON backup export and import for open requests and preferences, with privacy warnings
- Interactive choices to skip, replace, or merge conflicting requests
- Explicit recovery choices for unreadable locally stored requests or preferences

### Changed
- Allow merged requests to exceed ten receipts temporarily; PDF generation remains blocked until reduced
- Warn when request changes cannot be saved and allow their export without overwriting newer stored data

## [0.3.0] - 2026-12-21

### Added
- Local applicant preferences for name, email, IBAN, donation waiver, and billing office
- Selection of open requests that receive preference changes
- Separate configuration view and collapsible applicant details
- Compact, expandable receipt entries with an icon-only delete button

### Fixed
- Apply saved preferences to new requests without assigning a billing office twice
- Discard outdated PDF previews when request data or preferences change
- Report unreadable or unsavable preferences without silently overwriting them

## [0.2.0] - 2026-12-21

### Added
- Multiple open reimbursement requests
- Local browser persistence for open requests
- Add, edit, and delete receipt entries
- Limit of ten receipts per request
- Automatic total calculation for positive, negative, and zero amounts

## [0.1.0] - 2026-12-21

### Added
- German reimbursement form for one applicant and one receipt
- Billing-office selection
- Donation-waiver and reimbursement fields
- PDF generation based on the supplied Gospelhouse reference form
