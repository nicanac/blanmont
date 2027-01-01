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
---

## Decided
- The site's domain is authorized in Firebase, so a reset can return to our login page. The page the email opens stays Firebase's own, because Google blocks that setting for this project.

## Tried and ruled out
- Changing the address with the project's service account, with the project owner's login, and by hand in the console: all three refused, and the setting stayed as it was. So it is a limit on the project, not missing rights. Google's public pages we read do not explain it.

## Watch out
- To land members on our own page, the site would have to send the email itself with a link built from a code the Admin SDK generates. That needs a working mail server in production.
- Our page does not handle the "undo my email change" or "confirm my new email" links: it would show the new-password form. Handle them before it receives every Firebase email.
- The list of authorized domains is replaced whole on each change: read it first and send every existing domain back.

In the code:
- Identity Toolkit Admin v2, `projects/blanmont-c11e3/config`: PATCH `updateMask=authorizedDomains` works; `updateMask=notification.sendEmail.callbackUri` answers 400 `EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`; the console shows "An error occurred updating action URL" (2027-01-01, Spark plan).
- `app/auth/action/page.tsx` handles `resetPassword` and `verifyEmail`; `recoverEmail` and `verifyAndChangeEmail` fall through to the `ready` state.
- `app/lib/auth/password-email.ts` is the only Firebase sender (`PASSWORD_RESET`); `app/lib/mail/send.ts` is the site's own SMTP sender.
