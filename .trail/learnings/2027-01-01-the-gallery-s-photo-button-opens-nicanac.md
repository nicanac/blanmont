---
title: "The gallery's photo button opens the contact form because the club has no confirmed mailbox"
author: Nicanac
date: 2027-01-01
branch: nicanac/fix/gallery-photo-link
cost: { minutes: 1, tokens: 0 }
id: l-9fb40aa9
scope: repo
status: active
src: agent
touches:
  - CHANGELOG.md
  - VERSION
  - package.json
  - app/admin/components/AdminDashboard.tsx
  - app/admin/components/dashboard/sections/MailHealthSection.tsx
  - app/admin/lib/dashboard-data.ts
  - app/admin/lib/dashboard-layout.ts
  - app/api/cron/event-end-mail/route.ts
  - app/lib/auth/password-email.ts
  - app/lib/auth/site-password-email.ts
---

## Decided
- Nico chose to send « Transmettre des photos » to the site's contact page. The address it used was on a domain that does not exist, and no club mailbox is confirmed. A form message is saved in the back office, so nothing bounces.
- The card's text tells members to add a share link, because the form takes no attachments.
In the code: `app/galerie/GalleryNotices.tsx` (`SendPhotosCard`), test in `tests/views/GalleryView.test.tsx`, e-mail inventory in `docs/emails.md`.

## Tried and ruled out
- Reading the shop's contact e-mail setting (`contactEmail` in `app/lib/payments/settings.ts`) for the button: offered and not picked; photos would have reached whoever handles payments.
- A fixed mailbox in the code: Nico gave none when asked, and it would be visible on the public gallery page.

## Watch out
- The domain `cc-blanmont.be` does not exist (checked 2027-01-01), so never write an address on it. It still appears in download file names and test fixtures, where it is only a label.
