---
title: The address that password reset emails open can only be changed by hand in the Firebase console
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
- The site's domain is authorized through the API, but the address the emails open is set by hand in the console, because Google refuses that change through the API for this project.
- Moving that address to our own page is safe for now, because password reset is the only email the app asks Firebase to send. An admin changing a member's email does not trigger a notice.

## Tried and ruled out
- Setting the address with the project's service account: refused by Google, and the setting stayed as it was. The same account could change the authorized domains, so access rights in general are not the cause.

## Watch out
- All Firebase email templates share this one address. Our page does not handle the "undo my email change" or "confirm my new email" links: it would show the new-password form. Handle them before members can change their own email.
- The list of authorized domains is replaced whole on each change: read it first and send every existing domain back.

In the code:
- Identity Toolkit Admin v2, `projects/blanmont-c11e3/config`: PATCH `updateMask=authorizedDomains` works; `updateMask=notification.sendEmail.callbackUri` answers 400 `EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED` (2027-01-01).
- `app/auth/action/page.tsx` handles `resetPassword` and `verifyEmail`; `recoverEmail` and `verifyAndChangeEmail` fall through to the `ready` state.
- `app/lib/auth/password-email.ts` is the only sender (`PASSWORD_RESET`).
