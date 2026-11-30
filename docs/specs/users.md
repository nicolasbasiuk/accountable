# Spec: Sign-in and users

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Decisions

Questions settled in the design, and the answers:

| Concern | Answer |
|---|---|
| Whose name shows for the initials and "Added by" | One made from their email (U5). Supabase's display name isn't used: Add user in its dashboard asks only for an email and a password |
| Where other people's names come from | The backend has only the publishable key, so it can't list Supabase's users. It keeps each person's name and email from their own sign-in, each time they use the app (U5) |
| Who added the sample data | "Sample data", shown where a person's name would be, on this computer and on Supabase alike (S5) |
| Changes of stage | They record who made the move, as activities record who added them, so every timeline entry names someone (U6) |
| What counts as a change | A change saved to the record itself. A link lost because another record was deleted (X1) isn't one, and Undo (P8) is a change by whoever undid it |
| Where who added it shows | The record's page and every timeline entry, wherever it appears. Not the tables or the pipeline's cards, which have no room for it |

## Requirements

- **U1** Signed out, every address shows the sign-in screen, and every API route answers 401, except `/health` and, with a local file, the made-up teammates' routes (U8). Signing in opens the page at that address, so a link to a record works for someone who was signed out.
- **U2** Sign-in takes an email and a password, checked by Supabase Auth. A wrong one says "The email or password is wrong." and keeps the email. If Supabase can't be reached, it says so and offers Try again. There's no way to sign up or reset a password in the app; under the form it says "To get an account, ask whoever looks after Accountable for your team." Sign-ups are turned off in Supabase (R11), so the publishable key can't make an account either.
- **U3** Once signed in, you stay signed in after a refresh and a restart, in every tab of that browser, and the sign-in renews itself. If it ends anyway, the next request that's refused shows the sign-in screen, and signing in again goes back to the same page. Someone removed in Supabase can't sign in again, and is signed out within the hour.
- **U4** Sign out, in the menu (U7), signs out every tab of that browser and shows the sign-in screen. Nothing that was loaded stays in the browser, so the next person to sign in there sees only what they load themselves.
- **U5** A person's name is made from their email: the part before the @, split at dots, dashes and underscores, each word starting with a capital, so `anna.kowalska@firm.example` is Anna Kowalska. Initials are the first letters of the name's first and last words, as capitals, such as AK, or one letter for a one-word name. The backend saves each person's name and email whenever they use the app, so their name shows on what they added for everyone. If their email changes in Supabase, their name follows once their sign-in renews. Someone removed in Supabase keeps their name on what they added.
- **U6** Each organization, contact, deal and activity records who added it and who last changed it, and each change of stage who made the move. Who added it never changes. Who last changed it is whoever last saved a change to it: an edit, marking a follow-up done or not done, a deal's move or its Undo (P8), and a contact's status set by C4 or put back by P8. Where it shows:

| Where | Shows |
|---|---|
| An organization's, contact's or deal's page (O2, C2, D7) | "Added by Anna Kowalska", and "Last changed by Ben Carter" when the last change was someone else's |
| Every timeline entry, in every timeline (A8) | Who added the activity, or who made the move |
| Follow-ups and Recent activity on the dashboard (B5, B6) | Who added each one, or who made the move |

  What came with the sample data shows "Sample data" where the name would be, such as "Added by Sample data" (S5). A record in a local file made before this change shows no one, until `npm run seed` replaces it (R4).
- **U7** Your initials, in a circle at the right of the top bar on every page, open a menu: your name and email, then Theme with Light, Dark and System (G10), then Sign out (U4). A screen reader names the button "Account menu, Anna Kowalska". Enter, Space and Down open it, the arrows move through it, and Escape closes it.
- **U8** Under `npm run dev` and the tests, which use a local file (R4), the sign-in screen lists the three made-up teammates (S5) instead of asking for an email and password, and choosing one signs in as them, with no password. Sign out goes back to the list. This sign-in exists only with a local file: against Supabase the screen never offers it and the server never accepts it, and with a local file the server never accepts Supabase's sign-in. Everything else, including the menu and who added what, works as it does on Supabase.

## Screens

- **Sign-in:** the mark and "Accountable" above one panel in the middle of the page, with no sidebar or top bar. The panel says "Sign in", then Email, Password, the Sign in button and the line about getting an account. With a local file, the panel lists the teammates instead, each a button with their initials and name. It follows the theme (G10).
- **Menu:** opens under the initials, lined up with their right edge. Your name, with your email under it in the secondary text color, then Theme and its three choices with the current one ticked, then Sign out.
