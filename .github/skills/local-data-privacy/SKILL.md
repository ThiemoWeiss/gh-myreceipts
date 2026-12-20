---
name: local-data-privacy
description: Design and verify local handling of requests, signatures, settings, and backups without sending personal data off-device.
---

# Local data and privacy

- Keep request data, IBANs, and signatures on the device, except for printing explicitly initiated by the user. Do not add electronic submission.
- Inspect data flows introduced by a change, including network requests, logs, dependencies, and backup handling. Use synthetic data for tests.
- Store the selected signature as a local copy. Do not assume the original file remains accessible or that removing it removes the copy.
- For backup export, let the user choose whether to include the signature and warn about sensitive data and possible external synchronization.
- Do not claim that browser storage cannot be deleted or that the app can prevent operating-system or cloud synchronization.
- Surface storage and export failures and report any behavior that cannot be verified.
