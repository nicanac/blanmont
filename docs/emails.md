# E-mails

Everything about the e-mails around the site: which ones exist, when they leave, who sends them, how the
sending is set up, and what to check when one does not arrive. The officer's view (in French) is in
[admin-guide.md](admin-guide.md) §3; the environment variables are specified in [database.md](database.md) §2.

State checked on 2027-01-01. What could not be checked from the code is listed in
[Not verified](#not-verified).

## The short version

- The site sends **two** e-mails by itself: the password link and the end-of-ride list.
- Both go out over SMTP through **Resend**, from the domain `blanmont.nicode.eu`.
- A **second mail service**, a send-only mail server on the club's own server, sends whatever Resend refuses.
- **Firebase** sends the password link only when the site could not.
- Every e-mail is written in the journal, and the dashboard (`/admin`) shows those that did not leave.
- Every other « e-mail » button opens the officer's or the member's own mail program.
- Nothing else sends an e-mail: orders, membership forms, contact messages and polls show up in the back
  office or as a phone notification.

## Every e-mail

### Sent by the site

| E-mail | When | To | Subject | Code |
|---|---|---|---|---|
| **Password link** | A member asks for it: « 1re connexion » or « Oublié ? » on `/login`, « Recevoir un nouveau lien » on an expired link (`/auth/action`), « Mot de passe actuel oublié ? » on `/profile` | That member only, no copy | « Choisissez votre mot de passe – Club de Blanmont » | `app/lib/auth/site-password-email.ts` |
| **End of ride** (« Carré Vert à vérifier ») | 1. « Terminer la sortie » in Pointage Express (`/admin/pointage-express`). 2. Otherwise the evening timer, at 18:00 UTC (19:00 in Brussels in winter, 20:00 in summer), for each ride of the day, and for yesterday's rides that are still not mailed | Admins, road captains and the `ADMIN_EMAILS` addresses, in Bcc. The visible « To » is the club's reply address, which gets a copy | « Carré Vert à vérifier : ‹place›, ‹date› » | `app/lib/event-end-mail.ts`, `app/lib/event-end-mail-server.ts` |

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

« Transmettre des photos » on `/galerie` is not one of them: it opens the contact form, so the message lands in
`/admin/contacts`. The form takes no attachments.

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
  G -- refused or no answer --> K[Site sends the same e-mail through the second service]
  K -- accepted --> H
  K -- refused or not set up --> I[Firebase sends its own e-mail]
  E -- no --> I
  I --> J[Link opens a Google page, then /login]
```

- The screen gives the same answer for a member and for a stranger, so nobody can test who is a member.
- The site sends at most one link per minute and five per hour to one address. The counter is in memory and
  restarts with the site.
- The link's host is always `NEXT_PUBLIC_SITE_URL`, never the host of the request: a forged header cannot send
  a code to another site.
- The link works once. How long it stays valid is Firebase's choice, and its documentation gives no figure.

## So that no e-mail is lost

1. **Resend** gets the message first.
2. **The second service** gets the same message when Resend refuses it, is over its limit, or does not answer. When
   Resend takes some recipients and turns others down, the second service gets only those.
3. **Firebase** sends its own password e-mail when both failed. It also goes through Resend (see below), so it helps
   against a wrong key on the site, not against a Resend outage or a full quota.
4. **The next evening**, the timer tries again each ride of the day before whose e-mail never left.
5. **The dashboard** shows what is still lost under « E-mails du site », with the button that repairs it: « Donner un
   mot de passe » or « Renvoyer la liste ». The line goes away once the e-mail leaves, or the member signs in.

If a service takes a message and the line drops before it answers, the second one sends it again: a message received
twice is better than one never received.

« Sent » means that the service accepted the message. An address that does not exist, or a spam folder, shows only in
the service's own log.

### The limits

| Service | Free plan | Beyond |
|---|---|---|
| Resend | 100 a day (midnight to midnight UTC), 3,000 a month | The message is refused with an error, and leaves through the second service |
| The club's own server | No daily limit: one message every 13 seconds, about 6,600 a day | The rest waits in its queue, which survives a restart. When a mail server says « not now », it tries again for 2 days |

Resend's [paid plan](https://resend.com/pricing) ($20 a month, 50,000 e-mails) has no daily limit. Resend documents the
refusal for its API; its answer over SMTP is not documented, but any refusal triggers the second service.

Busiest day expected: on 31 December 2026, the busiest day of the first week, the journal counted 10 password links.
If every member of a 100-member club asks for a link on the day of a ride, that makes about 120 messages: more than
Resend's free day. The rest leaves through the second service. The dashboard shows the day's count from 70% of the limit
(`MAIL_DAILY_LIMIT`, 100 by default). It counts this site only, not another project on the same Resend account.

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

### The second service

A mail server (Postfix) that only sends, on the same server as the site. It is not open to the internet, asks for a
password, and accepts one sender: `no-reply@blanmont.nicode.eu`. It signs each message with its own DKIM key
(selector `vps`), which was made there and never leaves it.

What to know:

- « E-mail parti par le service de secours » in the journal means that this server **took** the message. Its own log
  says what the recipient's mail server answered. When an address refuses a message for good, a notice without its
  content goes to `MAIL_REPLY_TO`.
- It has no history as a sender, so its first messages can land in spam. On 2027-01-01 a bare-text test went to
  Gmail's spam, and the real password e-mail to the inbox, with SPF, DKIM and DMARC all passing. Not tried: Outlook.
  Resend stays the first service for that reason.
- It shares the site's server: an outage of that server stops both, and then nobody can ask for a link either.

To replace it with a provider (any SMTP server except Resend's): add the domain `blanmont.nicode.eu` there, copy its
DNS records next to the others (a single `_dmarc`), turn click tracking off because it rewrites the password link, put
its values in `SMTP_BACKUP_*` and redeploy.

Rehearsed on the live site on 2027-01-01: with Resend unreachable, the password link left through the second service and
was in Gmail's inbox a few seconds later. To do it again: in Dokploy, change only `SMTP_HOST` to
`smtp.resend.invalid` (the key stays untouched), reload the app (no build needed, about 15 seconds), ask for a password
link with your own address, and read the journal. Then put `smtp.resend.com` back and reload again.

### DNS (zone `nicode.eu`, at Hostinger)

| Name | Type | Role |
|---|---|---|
| `resend._domainkey.blanmont` | TXT | DKIM: signs the e-mails as coming from the domain |
| `send.blanmont` | CNAME to Resend | Return path: SPF and bounces |
| `rsend.blanmont` | CNAME to Resend | Points to Resend's own sending servers; its public documentation does not describe this name |
| `vps._domainkey.blanmont` | TXT | DKIM of the second service |
| `blanmont` | TXT `v=spf1 ip4:… ~all` | SPF of the second service: the address of the club's server. Resend does not use it: its SPF is under `send.blanmont` |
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
| `SMTP_BACKUP_HOST`, `SMTP_BACKUP_PORT`, `SMTP_BACKUP_SECURE`, `SMTP_BACKUP_USER`, `SMTP_BACKUP_PASS` | the same five for the second service; without the first one, there is no second service |
| `MAIL_DAILY_LIMIT` | messages a day the first service allows, for the dashboard (100 when not set) |
| `MAIL_FROM` | `Club de Blanmont <no-reply@blanmont.nicode.eu>`, the sender for both services |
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
| `activity-logs` | One line per e-mail. See [What the journal says](#what-the-journal-says) |

No e-mail text and no password link is stored.

### Evening timer

A crontab line on the VPS calls `/api/cron/event-end-mail` with `Authorization: Bearer <CRON_SECRET>`. It answers
200 (sent, or nothing to send), 401 (wrong secret), 500 (a send failed) or 503 (mail or secret not set).
« Terminer la sortie » and the timer share one marker, so a ride is mailed once; a failed send releases it, and the
timer tries that ride again the next evening.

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
   tant que… » and in the practice club. Use `personal: true` for a message meant for one person. Add its `kind`
   to `app/lib/mail/journal.ts`: the second service, the journal line and the dashboard then come for free.
3. Decide what happens when `sent` is false.
4. Count the recipients against Resend's daily limit.
5. Add the e-mail to this page and to the tests.

Tests: `tests/lib/{mail-send,mail-backup,mail-journal,email-sheet,site-password-email,password-email,event-end-mail,event-end-mail-server,member-invitation}.test.ts`.
Whole path on a local copy with emulators: `scripts/e2e/first-login.emulator.mjs`.

## When an e-mail does not arrive

1. Look at « E-mails du site » on the dashboard. No block there means that every e-mail left.
2. Ask the member to look in their spam, and compare the address with their record.
3. Read the journal (`/admin/logs`), with the table below.
4. Open Resend → Emails: delivered, bounced, or not there.
5. Read the production log for `[password-email]` or `[event-end-mail]`.
6. Meanwhile, give the member a password (admin guide, method B).

**A member received the old plain e-mail:** every send by the site was refused and Firebase took over. The
« E-mail non parti » line of the journal says why, in its details.

### What the journal says

| Action | Meaning |
|---|---|
| `mail:sent` | Resend accepted the e-mail. `missed` in the details: addresses it turned down |
| `mail:sent_by_backup` | The second service sent it; `error` in the details says why Resend did not |
| `mail:sent_by_firebase` | Firebase sent its own password e-mail |
| `mail:failed` | No service of the site could send it |
| `auth:activation_requested` | The password link left, whoever sent it |
| `auth:activation_rejected` | The address is on no member record: no e-mail |
| `auth:activation_rate_limited` | Asked again too soon: no new e-mail |
| `auth:activation_email_failed` | The site and Firebase both failed: the member saw an error |
| `admin:event_end_mail_sent` | Who pressed « Terminer la sortie » |

## Changing something

- **Resend key:** create the new one, put it in Dokploy **and** in Firebase's SMTP settings, redeploy, test, then
  delete the old one.
- **Key of the second service:** only in Dokploy.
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
