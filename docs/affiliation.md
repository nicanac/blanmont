# Bulletin d'affiliation (yearly membership form)

The paper « Bulletin d'affiliation » of the club, online: a new member fills it on `/affiliation`, the
secretary and the treasurer handle it on `/admin/affiliations`, and the admins set the form up on
`/admin/affiliations/formulaire`.

## Flow

1. **Setup** (`/admin/affiliations/formulaire`, section `affiliations`): season, open or closed, title and
   introduction, which fields of the applicant and of the family members are shown, required and how they
   are labelled, people per bulletin, the four tariffs (single, under 16, sympathisant, family base + per
   extra member), jersey option, payment account and note, extra questions (free text, checkbox, list),
   consent text. Saved whole in `settings/affiliation`; while never saved the 2027 default (the 2026 paper
   form moved one year) is served.
2. **Bulletin** (`/affiliation`, public): the form is built from the setup. A « Décompte » beside it shows
   the live estimate. `POST /api/affiliation` validates with the same schema as the page
   (`app/lib/affiliation/request-schema.ts`), computes the estimate itself (never the client's) and stores
   `affiliation-requests/{id}` with status `new`. Closed season → 403. A honeypot field drops bots.
3. **Review** (`/admin/affiliations`): list by season and status, CSV export (one line per person). The
   detail page shows the bulletin, the estimate, the answers; the treasurer types the confirmed total
   (`new` → `confirmed`), marks it `paid`, and writes to the applicant with a prefilled e-mail.
4. **Members**: « Créer les membres » creates one member record per chosen person (`p0` applicant,
   `p1`… family). Mobile becomes the phone, the emergency phone the ICE contact (shared by the family),
   the FFBC number the licence; cotisation is `paid` if the request is paid, else `pending`. A person whose
   e-mail is already a member's, or an admin or owner address, is skipped with the reason. Once everyone
   has a member, the request is `converted`.
5. **Invitation**: the site writes nothing to the new member by itself. Each created person gets « Inviter
   à se connecter », a `mailto:` with the e-mail already written (`app/lib/auth/member-invitation.ts`): it
   leaves from the officer's own mailbox, opens the « 1re connexion » tab and ends on the weekend poll. The
   same button is on the member's record and in the message shown after a manual creation. A person without
   an address of their own has no button: they cannot sign in.

## Pricing rules (`app/lib/affiliation/pricing.ts`)

- Several people and the family tariff on: base + supplement × (people − 1). Otherwise one tariff each.
- One person: sympathisant if chosen, else under-16 if the age reached on 31 December of the season is
  below `youthAge`, else single.
- Jerseys: price × count, at most one per person.
- A parent's consent is required when someone on the bulletin is under `minorAge` today.
- The total is an estimate: the treasurer confirms it before payment (paper form rule).

## Statuses

`new` (À traiter) → `confirmed` (Total confirmé) → `paid` (Payée) → `converted` (Membres créés), or
`rejected` (Refusée). `converted` is only set by the conversion.

## Access

Section `affiliations` (Gestion du Club). Suggested defaults: Secrétaire and Trésorier.
