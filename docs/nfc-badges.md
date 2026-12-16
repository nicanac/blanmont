# NFC badges (pointage by tag)

A member's badge is an NFC tag (NTAG213, left unlocked) that carries the signed pointage link
`/admin/pointage-express?memberId=…&sig=…`. A captain taps it with Chrome on Android in Pointage
Express and the member is ticked present; the pass QR code carries the same link as a fallback.
Brain plan: the club rollout plan in the brain, `projects/blanmont-app/nfc-badges-plan.md`.

## Signature and revocation

- `sig` = first 16 bytes of HMAC-SHA256 (`POINTAGE_TAG_SECRET`) over the member id, in base64url
  (`app/lib/pointage-tag-server.ts`). Without the secret every tag scan is refused (fail closed).
- **Epoch.** `members/{id}/tagEpoch` (absent = 0) is part of the signed text when it is above 0.
  Epoch 0 signs exactly what tags written before this feature carry, so existing tags keep working.
  Revoking a lost badge bumps the epoch: every older tag and the old pass QR code of that member are
  refused (`403 tag-invalid`), the pass shows a new signature. Rotating `POINTAGE_TAG_SECRET` still
  revokes every badge of the club at once.
- The attendance route reads `tagEpoch` on each tag tick (`app/lib/badge.ts`).
- `members/{id}/badge` = `{ issuedAt, epoch }`: the last tag written for the current epoch. The members
  bar counts « Badges NFC » (a badge of an older epoch does not count).

## Who does what

| Action | Where | Who |
|---|---|---|
| Write my own tag | `/profile/pass` | the member, Chrome on Android |
| Revoke my badges (« Badge perdu ? ») | `/profile/pass` | the member |
| Write a tag for a member, revoke theirs | « Badge NFC » card of `/admin/members/{id}/edit` | the `members` section (a captain's Android phone for members who cannot write) |
| Scan | Pointage Express | the captain, Chrome on Android |

An iPhone cannot write a tag from the site and has no scan mode (it only opens a tag's link). The writer
always offers « Copier le lien de l’étiquette » next to (or, without Web NFC, instead of) the write button:
the member pastes the signed link as a URL record in a native NFC app (NFC Tools…). Otherwise a captain or an
admin writes the badge. A tag written that way is not counted in « Badges NFC » (the site never sees the write).

## After a write

The writer reads the tag back (`verifyNfcUrl` in `app/lib/web-nfc.ts`): « écrite et relue » when it holds the
same member and signature, otherwise a warning to test it (some phones need the tag moved away and back
before a scan sees it). The badge is counted as issued once the write itself succeeded.

## Server actions (`app/actions/badge.ts`)

`getBadgeInfoAction(memberId?)`, `markBadgeIssuedAction(epoch, memberId?)`, `revokeBadgeAction(memberId?)`.
No `memberId` (or the own id) = the session member; another id needs the `members` section. Revocations and
writes are logged in the activity log (`admin:badge_revoked`, `admin:badge_issued`).

## Limits

- The link is static: anyone who taps a tag with a phone can copy it. Only Carré Vert points are at stake.
- A pass cached for offline use keeps the old QR signature until it is next opened online after a revocation.
