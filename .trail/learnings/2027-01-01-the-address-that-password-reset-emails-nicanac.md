---
title: Google refuses to change the address that password reset emails open, in the console as well as through the API
author: Nicanac
date: 2027-01-01
branch: nicanac/docs/auth-action-url
id: l-592f4f90
scope: repo
status: active
src: agent
touches:
  - docs/admin-guide.md
  - app/lib/auth/password-email.ts
  - app/auth/action/page.tsx
  - app/lib/auth/site-password-email.ts
  - app/lib/mail/send.ts
---

## Decided
- The site's domain is authorized in Firebase, so a reset can return to our login page. The page Firebase's email opens stays Firebase's own, because Google blocks that setting for this project.
- So the site sends the password email itself once it has a mail server, with a one-time code made by Firebase and a link to our own page. Firebase's email stays as the fallback, because a member locked out with no email at all is worse than a plain one.

## Tried and ruled out
- Changing the address with the project's service account, with the project owner's login, and by hand in the console: all three refused, and the setting stayed as it was. So it is a limit on the project, not missing rights. Google's public pages we read do not explain it.

## Watch out
- The club's mailer puts the reply address in "To" and members in hidden copy. A password email must not go that way: whoever reads the club mailbox could take over any account.
- The link's host comes from the site's configured address, never from the request: a forged host would send a member's code to another site.
- Our page does not handle the "undo my email change" or "confirm my new email" links: it would show the new-password form. Handle them before it receives every Firebase email.
- The list of authorized domains is replaced whole on each change: read it first and send every existing domain back.

In the code:
- Identity Toolkit Admin v2, `projects/blanmont-c11e3/config`: PATCH `updateMask=authorizedDomains` works; `updateMask=notification.sendEmail.callbackUri` answers 400 `EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`; the console shows "An error occurred updating action URL" (2027-01-01, Spark plan).
- `app/auth/action/page.tsx` handles `resetPassword` and `verifyEmail`; `recoverEmail` and `verifyAndChangeEmail` fall through to the `ready` state.
- `app/lib/auth/site-password-email.ts` sends through `sendMail({ personal: true })` and builds the link from `SITE_URL`; `app/lib/auth/password-email.ts` tries it first and then asks Firebase (`PASSWORD_RESET`).
