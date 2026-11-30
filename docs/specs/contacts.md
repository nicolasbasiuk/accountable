# Spec: Contacts

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Requirements

- **C1** Fields: name (required), email, phone, job title, organization (optional), status (lead unless changed). An email must look like one. Two contacts can share a name or an email.
- **C2** The page shows their fields, organization, who added them and last changed them (U6), the deals where they're the main contact, and their timeline (A6).
- **C3** Add deal on the page opens the form with the contact and their organization already chosen.
- **C4** When a deal becomes Won, or is added as Won, its main contact at that moment becomes a customer. Nothing else changes a status except editing it, or undoing that move (P8).
