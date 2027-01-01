# E-mails

Everything about the e-mails around the site: which ones exist, when they leave, who sends them, how the
sending is set up, and what to check when one does not arrive. The officer's view (in French) is in
[admin-guide.md](admin-guide.md) §3; the environment variables are specified in [database.md](database.md) §2.

State checked on 2027-01-01 (v0.172.0). What could not be checked from the code is listed in
[Not verified](#not-verified).

## The short version

- The site sends **two** e-mails by itself: the password link and the end-of-ride list.
- Both go out over SMTP through **Resend**, from the domain `blanmont.nicode.eu`.
- **Firebase** sends the password link only when the site could not.
- Every other « e-mail » button opens the officer's or the member's own mail program.
- Nothing else sends an e-mail: orders, membership forms, contact messages and polls show up in the back
  office or as a phone notification.

## Every e-mail

### Sent by the site

| E-mail | When | To | Subject | Code |
|---|---|---|---|---|
| **Password link** | A member asks for it: « 1re connexion » or « Oublié ? » on `/login`, « Recevoir un nouveau lien » on an expired link (`/auth/action`), « Mot de passe actuel oublié ? » on `/profile` | That member only, no copy | « Choisissez votre mot de passe – Club de Blanmont » | `app/lib/auth/site-password-email.ts` |
| **End of ride** (« Carré Vert à vérifier ») | 1. « Terminer la sortie » in Pointage Express (`/admin/pointage-express`). 2. Otherwise the evening timer, at 18:00 UTC (19:00 in Brussels in winter, 20:00 in summer), for each ride of the day | Admins, road captains and the `ADMIN_EMAILS` addresses, in Bcc. The visible « To » is the club's reply address, which gets a copy | « Carré Vert à vérifier : ‹place›, ‹date› » | `app/lib/event-end-mail.ts`, `app/lib/event-end-mail-server.ts` |

The end-of-ride e-mail leaves once per ride; « Renvoyer la liste » sends it again. It is skipped when nobody is
ticked and nobody answered the poll. It changes no attendance.

### Sent by Firebase

| E-mail | When | Status |
|---|---|---|
| **Password reset** | The site's own send failed, or `SMTP_HOST` / `MAIL_FROM` is missing | Active as a fallback. Plain text, and its link opens a Google page, then `/login?motdepasse=choisi` |
| Address verification, address change, multi-factor, e-mail-link sign-in | Never: the site calls none of them | Not used. E-mail-link sign-in is switched off in the project |

### Written by the site, sent from someone's own mailbox

These are `mailto:` links. Nothing leaves before the person presses Send in their own mail program, and the site
keeps no record of it.

| Button | Where | To | Text already written |
|---|---|---|---|
| « Inviter à se connecter » | After creating a member, on the member's record, on a membership form | The member | Subject and full text: the sign-in link, the address to type, the steps (`app/lib/auth/member-invitation.ts`) |
| « Écrire à l'affilié » | `/admin/affiliations/[id]` | The applicant | Subject and text: amount, account number, payment reference |
| Reply to a contact message | `/admin/contacts` | The sender | Subject (« Re: … ») |
| Write to a trial rider | `/admin/prospects` | The rider | Subject |
| Trial rider's or buyer's address | Dashboard, `/admin/commandes` | The rider or the member | Nothing |
| Payment contact | Order instructions | The club's payment contact, set in the payment settings | Nothing |
| Photo contact | `/galerie` | A fixed club address, written in `app/galerie/GalleryNotices.tsx` | Subject |

### What sends no e-mail

| Event | What happens instead |
|---|---|
| A member record is created | Nothing: the officer uses « Inviter à se connecter » |
| An officer gives a password (`/admin/members/[id]/reset-password`) | Nothing: the officer passes it on, by phone for instance |
| A member changes their password on `/profile` | Nothing |
| Contact form, trial request, membership form | Saved, shown in the back office |
| Shirt order, payment | Shown on the member's page and in the back office |
| Poll opened, new trace, ride review, club message, private message | Web push to the devices that accepted it ([pwa.md](pwa.md), [messaging.md](messaging.md)) |
| Report through the feedback tool | A GitHub issue; GitHub may e-mail whoever follows the repository |

## How the password link travels

```mermaid
flowchart TD
  A[Member asks for a link] --> B{Address on a member record?}
  B -- no --> C[Same answer on screen, no e-mail, journal line]
  B -- yes --> D[Login account created or repaired in Firebase Auth]
  D --> E{SMTP_HOST and MAIL_FROM set?}
  E -- yes --> F[Firebase Admin SDK creates a one-time code, sends nothing]
  F --> G[Site sends its e-mail through Resend]
  G -- accepted --> H[Link opens /auth/action on the site, member signed in]
  G -- refused --> I[Firebase sends its own e-mail]
  E -- no --> I
  I --> J[Link opens a Google page, then /login]
```

- The screen gives the same answer for a member and for a stranger, so nobody can test who is a member.
- The site sends at most one link per minute and five per hour to one address. The counter is in memory and
  restarts with the site.
- The link's host is always `NEXT_PUBLIC_SITE_URL`, never the host of the request: a forged header cannot send
  a code to another site.
- The link works once. How long it stays valid is Firebase's choice, and its documentation gives no figure.

**The fallback is not independent.** Firebase's own e-mail also goes through Resend (see below). It helps when
the site's key or settings are wrong. It does not help when Resend is down, over its quota, or has suspended the
domain: then the member sees an error and an officer gives them a password (admin guide, method B).

## The setup

### Resend (the service that delivers)

| Setting | Value |
|---|---|
| Domain | `blanmont.nicode.eu` |
| SMTP server | `smtp.resend.com`, port 465, TLS from the first byte |
| User | `resend` |
| Password | A Resend API key with sending rights only. Never in the repository |
| Open and click tracking | Keep both off (the default): click tracking rewrites the password link |

Free plan, from Resend's own pages ([quotas](https://resend.com/docs/knowledge-base/account-quotas-and-limits),
[SMTP](https://www.resend.com/docs/send-with-smtp.md)): 100 e-mails per day and 3,000 per month, **each recipient
counting as one** (an end-of-ride e-mail to 15 people uses 15, plus 1 for the reply address), logs kept 30 days,
at most 3 domains. Resend may pause an account over 4% of bounces or 0.08% of spam reports.

### DNS (zone `nicode.eu`, at Hostinger)

| Name | Type | Role |
|---|---|---|
| `resend._domainkey.blanmont` | TXT | DKIM: signs the e-mails as coming from the domain |
| `send.blanmont` | CNAME to Resend | Return path: SPF and bounces |
| `rsend.blanmont` | CNAME to Resend | Points to Resend's own sending servers; its public documentation does not describe this name |
| `_dmarc.blanmont` | TXT `v=DMARC1; p=none` | DMARC: observes only, blocks nothing |

Deleting one of them can send the e-mails to spam or stop them. `blanmont.nicode.eu` has no MX record: it receives
no mail, so anything written to `no-reply@` is lost. Replies to both e-mails go to `MAIL_REPLY_TO`, which must be a
real mailbox.

### Production variables (Dokploy, app « blanmont », Environment)

| Variable | Value |
|---|---|
| `SMTP_HOST` | `smtp.resend.com` |
| `SMTP_PORT` | `465` |
| `SMTP_SECURE` | `true` |
| `SMTP_USER` | `resend` |
| `SMTP_PASS` | the Resend API key |
| `MAIL_FROM` | `Club de Blanmont <no-reply@blanmont.nicode.eu>` |
| `MAIL_REPLY_TO` | a real club mailbox |
| `NEXT_PUBLIC_SITE_URL` | the address every link and picture of the e-mails starts with |
| `ADMIN_EMAILS` | extra addresses that receive the end-of-ride e-mail |
| `CRON_SECRET` | lets the evening timer call the site |

A change applies after a redeploy. Without `SMTP_HOST` or `MAIL_FROM`, Firebase sends the password link and
`/api/cron/event-end-mail` answers 503.

### Firebase

The site uses Firebase **Authentication** (accounts and password codes) and the **Realtime Database**. It does not
use Firestore, and no mail extension.

- **Authentication → Settings → Authorized domains**: `blanmont.nicode.eu` is in the list, so a Firebase link can
  return to the site.
- **Authentication → Templates → SMTP settings**: Firebase's own e-mails go through Resend too, as
  « Club de Blanmont ». It holds its own copy of a key: replacing the key in Dokploy does not replace it here.
- **Authentication → Templates → Password reset**: the custom action URL is refused by Google for this project
  (`EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`, 2027-01-01), so this link always opens Google's page.

What the database keeps about e-mails:

| Path | Content |
|---|---|
| `members/<id>/email` | The address, which is also the sign-in name |
| `attendance/<eventId>/endMail` | `{ at, by, recipients }`: end-of-ride e-mail sent, when, by whom, how many addresses |
| `activity-logs` | See [What the journal says](#what-the-journal-says) |

No e-mail text and no password link is stored.

### Evening timer

A crontab line on the VPS calls `/api/cron/event-end-mail` with `Authorization: Bearer <CRON_SECRET>`. It answers
200 (sent, or nothing to send), 401 (wrong secret), 500 (a send failed) or 503 (mail or secret not set).
« Terminer la sortie » and the timer share one marker, so a ride is mailed once; a failed send releases it.

## The design

Both e-mails are built by `app/lib/mail/email-sheet.ts`: map band, title, one red button, facts, footer with « Écrire
au club » (`/contact`). The colours come from `design-system/tokens.json`, and a test compares them. There is a
night version, a phone width, and a plain-text version.

- The band is a picture, `public/email/entete.jpg`, printed by `node scripts/build-email-header.mjs` with the site
  running. Mail programs load no web font, so the lettering is part of the picture.
- The styles are inline and the layout uses tables, because Outlook and Gmail drop most of the rest. This is the one
  place where the « no inline styles » rule does not apply.

## Adding an e-mail

1. Write a pure function that returns `{ subject, text, html }`, with the helpers of `email-sheet.ts` (they escape
   their text).
2. Send it with `sendMail()` (`app/lib/mail/send.ts`), never with nodemailer directly: it stays silent in « Voir en
   tant que… » and in the practice club. Use `personal: true` for a message meant for one person.
3. Decide what happens when `sent` is false, and write a journal line.
4. Count the recipients against Resend's daily limit.
5. Add the e-mail to this page and to the tests.

Tests: `tests/lib/{mail-send,email-sheet,site-password-email,password-email,event-end-mail,event-end-mail-server,member-invitation}.test.ts`.
Whole path on a local copy with emulators: `scripts/e2e/first-login.emulator.mjs`.

## When an e-mail does not arrive

1. Ask the member to look in their spam, and compare the address with their record.
2. Read the journal (`/admin/logs`), with the table below.
3. Open Resend → Emails: delivered, bounced, or not there.
4. Read the production log for `[password-email]` or `[event-end-mail]`.
5. Meanwhile, give the member a password (admin guide, method B).

**A member received the old plain e-mail:** the site's send was refused and Firebase took over. The
`[password-email] site email not sent` line says why.

### What the journal says

| Action | Meaning |
|---|---|
| `auth:activation_requested` | The password link left. It does not say whether the site or Firebase sent it, nor whether it arrived |
| `auth:activation_rejected` | The address is on no member record: no e-mail |
| `auth:activation_rate_limited` | Asked again too soon: no new e-mail |
| `auth:activation_email_failed` | The site and Firebase both failed: the member saw an error |
| `admin:event_end_mail_sent` | End-of-ride e-mail sent with the button. The evening timer writes no journal line |

## Changing something

- **Resend key:** create the new one, put it in Dokploy **and** in Firebase's SMTP settings, redeploy, test, then
  delete the old one.
- **Domain (`cyclo-blanmont.be`):** add the domain in Resend with its DNS records, add it to Firebase's authorized
  domains, change `MAIL_FROM` in Dokploy and the sender in Firebase, change `NEXT_PUBLIC_SITE_URL`, redeploy, test.
- **Test after any change:** ask for a link with your own address. It must carry the map band, and its button must
  open the site.

## Not verified

| Point | How to check |
|---|---|
| Real delivery through Resend with the site's key, and the look in Gmail and Outlook | Send yourself a password link |
| Domain status, plan, tracking and key rights | Resend dashboard |
| Firebase's SMTP settings (seen only through the sender of an e-mail it sent on 2027-01-01) | Firebase console |
| The evening timer's line and its hour | `crontab -l` on the VPS, then `endMail` on the next ride |
| The photo contact address of `/galerie`: whether its mailbox exists | Write to it |
