# Spec: Deleting

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Requirements

- **X1** Deleting asks first, names the record and says what happens to the others, with numbers. Parts that don't apply are left out.

| Deleted | What happens | What it says |
|---|---|---|
| Organization | Its contacts and deals stay, with no organization | "4 contacts and 3 deals are kept, with no organization." |
| Contact | Their deals stay, with no main contact. Activities logged on the contact are deleted. Activities on deals stay | "2 deals are kept, with no main contact. 5 activities are deleted, 1 with a follow-up still to do." |
| Deal | Its activities and changes of stage are deleted, so they leave its contact's timeline too | "6 activities are deleted, 2 with a follow-up still to do." |
| Activity | Only the activity | "Its follow-up is deleted too." |
