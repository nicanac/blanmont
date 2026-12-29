# Maillots — group orders, club stock and bank reconciliation

Status: v1 spec, 2026-11-26. Source: member feedback ("gestion des maillots avec la possibilité de lier cela à la banque du club pour gérer le stock, paiement pour une commande groupée, dates de commande / paiement / livraison attribuées automatiquement au membre, QR code ou communication structurée avec réconciliation automatisée").

## Decisions (2026-11-26, Nico)

| Topic | Decision | Why |
| --- | --- | --- |
| Bank link | Treasurer uploads the bank's **CODA** statement file; the app reconciles | Every Belgian bank exports CODA; no fees, no PSD2 contract |
| Order model | **Group-order campaigns + club stock** | Jerseys are made to order by Gobik; spare units stay in club stock |
| Who orders | **Logged-in members only** | Dates are attached to the member id and shown in the profile |
| Amount mismatch | **Exact amount only**; anything else goes to the unmatched list for manual resolution | Treasurer keeps control of every non-standard case |

## Flows

1. **Stock purchase**: member picks product/size/qty with stock ≥ qty, the stock is reserved at once, member pays, admin hands it over ("Remis").
2. **Group order**: admin opens a campaign (products, deadline, optional extra units for club stock). Members order until `closesAt` and pay. Admin closes, exports the size matrix (paid orders + extra stock), orders from Gobik ("Commandée chez Gobik"), marks it received ("Reçue": extra units are added to stock), then ticks each member off on the distribution checklist ("Remis").
3. **Payment**: each order gets a unique Belgian structured communication (OGM). The confirmation and the profile show an EPC (SEPA) QR code that carries IBAN, amount and the OGM, plus the OGM and IBAN as text with copy buttons.
4. **Reconciliation**: the treasurer uploads a CODA file in `/admin/commandes/banque`. Each new credit whose OGM matches a pending order **and** whose amount equals the order total marks the order paid, with `paidAt` = the bank value date. Every other credit lands in the unmatched list with a reason; the admin can assign it to an order by hand or ignore it. An admin can also mark an order paid by hand (cash).

## Member cart

The cart lives in the browser (`localStorage` key `blanmont-cart-v1`, helpers in `app/lib/shop/`), shared by the catalogue and `/checkout`, so it survives a reload and the login redirect. Lines are `{ productId, size, quantity }` only: price, stock and campaign state are always re-read server-side by `submitEquipmentOrderAction`. The shop pages read the equipment node uncached (`getEquipmentLive`), because stock moves with every order. Old links `/checkout?product=…&size=…&qty=…` still add that line to the cart once.

## Dates the member sees (all automatic, none typed)

| Label (FR) | Source |
| --- | --- |
| Commandé le | `order.createdAt` |
| Payé le | `order.paidAt` (bank value date, or the day of the manual mark) |
| Commandé chez Gobik le | `campaign.supplierOrderedAt` (campaign orders only) |
| Arrivé au club le | `campaign.receivedAt` (campaign orders only) |
| Remis le | `order.deliveredAt` |

## Data (Firebase RTDB, Admin SDK only, never the client SDK)

All money stays in euros on orders (existing `totalPrice`), **compare in cents** (`Math.round(eur * 100)`). Bank transactions store integer cents.

- `/equipment/{id}/stock/{size}` (exists): decremented by an RTDB **transaction** when a stock order is created (reject if it would go below 0), restored when a non-delivered stock order is cancelled, incremented by `campaign.extraStock` when the campaign becomes `received` (once).
- `/equipment-orders/{id}` (exists), new fields on `EquipmentOrder`:
  - `memberId: string` (from the session, never from the client; optional in the type for legacy orders)
  - `source: 'stock' | 'campaign'`, `campaignId?: string`
  - `paymentReference: string` (12 digits, no formatting)
  - `status`: add `'paid'` → `'pending' | 'paid' | 'confirmed' | 'delivered' | 'cancelled'` (`confirmed` stays for legacy orders only)
  - `paidAt?`, `bankTransactionId?`, `deliveredAt?`, `cancelledAt?`
- `/equipment-campaigns/{id}`: `{ id, title, equipmentIds: string[], closesAt, status: 'open' | 'closed' | 'ordered' | 'received', supplierOrderedAt?, receivedAt?, extraStock?: Record<equipmentId, Record<size, number>>, createdAt, updatedAt? }`
- `/bank-transactions/{id}`: `{ id, importedAt, valueDate (YYYY-MM-DD), amountCents, counterpartyName, counterpartyIbanLast4, communication (≤ 140 chars), reference?, status: 'matched' | 'unmatched' | 'ignored', reason?: 'no-reference' | 'unknown-reference' | 'not-pending' | 'amount-mismatch', orderId?, manual?: boolean }`. `id` = first 20 hex of sha256(`bankRef|valueDate|amountCents|counterpartyAccount`) so a re-imported file adds nothing. Only credits are stored. Full counterparty IBAN is **not** stored (privacy).
- `/settings/payment`: `{ beneficiary, iban, bic?, ogmPlacement: 'structured' | 'unstructured', cashEnabled, cashInstructions, paymentDeadlineDays (0-90, 0 = none), pickupPlace, contactName, contactEmail, contactPhone, updatedAt }`, edited on `/admin/commandes/paiements`. Schema and defaults: `app/lib/payments/settings.ts` (`PaymentSettingsSchema`, `toPaymentInfo`); records saved before 2026-12 (account only) read with the defaults. The account is all or nothing (beneficiary and IBAN both set, IBAN checked with ISO 13616 mod-97, or both empty = no bank transfer, no QR).
- `/counters/payment-reference`: integer, incremented by RTDB transaction.

Mock mode (`isMockMode`) keeps in-memory stores like `MOCK_EQUIPMENT_ORDERS`, so tests run without Firebase.

RTDB security rules: `database.rules.json` (in the repo since v0.35.0) denies every client read and write at the root, so the new paths are server-only; check it is deployed (`firebase deploy --only database`).

## Status transitions

Orders: `pending → paid | cancelled`, `paid → delivered | cancelled` (cancelling a paid order shows "remboursement à faire hors application"), `confirmed → delivered | cancelled` (legacy), `delivered` is final. Cancelling a non-delivered stock order restores stock.

Campaigns: `open → closed → ordered (sets supplierOrderedAt) → received (sets receivedAt, adds extraStock once)`. Member orders on a campaign are refused when `status !== 'open'` or now > `closesAt`. The size matrix counts **paid** orders + `extraStock`; unpaid orders are listed as a warning.

## Payment reference (OGM / communication structurée)

- Base = `'1'` + 9-digit zero-padded counter value (prefix 1 = boutique). Check = base mod 97, 0 becomes 97, two digits. Reference = base + check (12 digits).
- Display: `+++123/4567/89002+++`.
- Parse: find any 12 digits in free text (with or without `+++`, `***`, `/`, spaces), keep the first one whose check digits are valid.

## EPC QR payload (EPC069-12 v2)

Lines joined by `\n`: `BCD`, `002`, `1` (UTF-8), `SCT`, BIC (may be empty), beneficiary (≤ 70 chars), IBAN (upper case, no spaces), `EUR` + amount with 2 decimals (0.01 to 999999999.99), purpose (empty), structured remittance = the 12-digit OGM (with `ogmPlacement: 'unstructured'`: structured remittance empty and `+++123/4567/89012+++` in the unstructured field), then trailing empty fields omitted. Max 331 bytes. QR error correction **M**. Render with the existing `app/lib/qrcode.ts`.

Risk: Belgian apps differ on OGM in the structured field. The field choice is one constant; test with KBC, BNP Paribas Fortis, ING and Belfius before go-live.

## CODA parsing (v2, 128-char records, read as latin1)

Positions are 1-based, inclusive. Lines may end with `\r`. Reject a file that has no record `0` or has records of the wrong length ("Fichier CODA invalide"). Max upload 1 MB (Next's server-action body limit).

- `21` movement part 1: 3-6 sequence, 11-31 bank reference, 32 sign (`0` credit, `1` debit), 33-47 amount (15 digits, **3 implied decimals**), 48-53 value date DDMMYY, 62 communication type (`1` = structured), 63-115 communication. If structured and 63-65 is `101` or `102`, the OGM is 66-77.
- `22` part 2: 11-63 communication (continued).
- `23` part 3: 11-47 counterparty account, 48-82 counterparty name, 83-125 communication (continued).
- `21` pos. 7-10 detail number, pos. 125 globalisation code: a `0000` record with a code other than `0` followed by details (same sequence, detail > `0000`) is the bank's total and is dropped; the details are the credits.
- Join 21/22/23 by sequence number. Free communication = 21[63-115] + 22[11-63] + 23[83-125], trimmed; scan it for an OGM when the structured field is absent. Skip debits and every other record type.

## Reconciliation (pure function, exact amount)

For each new credit, in file order: no reference → `no-reference`; no order with that `paymentReference` → `unknown-reference`; order not `pending` → `not-pending`; amount ≠ order total in cents → `amount-mismatch`; else **matched** (order → `paid`, `paidAt = valueDate`, `bankTransactionId`). Two credits for one order in one file: the first matches, the second is `not-pending`. Manual assign (admin) accepts any amount, sets `manual: true`; it claims the credit before paying the order and releases it if the order cannot be paid. A credit whose id is already an order's `bankTransactionId` (import stopped midway, or run twice at once) is matched without paying again; each transaction record is written create-only right after its order.

## Routes

| Route | Who | What |
| --- | --- | --- |
| `/le-club/equipement` | public | the catalogue: live stock per size, open-campaign banner, product sheet (size, quantity, "Ajouter au bon de commande"), cart bar pinned at the bottom. Visitors can fill the cart; the login is asked at payment time |
| `/checkout` | member (redirect to `/login?redirect=…` otherwise) | review the cart lines (quantity, remove), choose "Retrait du stock" or the open campaign (offered only when it covers every line), phone/notes, "Commander et payer": one order and one payment for the whole cart; name/email from the session; after submit the cart is emptied and the page shows the payment card (EPC QR, OGM, IBAN) and a link to `/profile/commandes` |
| `/profile/commandes` | member | own orders, the date timeline, payment card while pending |
| `/admin/equipements/previsions` | section `equipements` | what to order from Gobik, statistics, past supplier orders (see « Stock forecast ») |
| `/admin/commandes` | admin | existing list + payment status, OGM, dates, "Marquer payé", "Remis", "Annuler" |
| `/admin/commandes/campagnes` + `/[id]` | admin | campaigns list/create; detail: status stepper, size matrix + CSV, unpaid warning, distribution checklist |
| `/admin/equipements/inventaire` | section `equipements` | count the shelf: every article and size on one sheet (see « Stock count ») |
| `/admin/commandes/campagnes/historique` | sections `commandes` + `equipements` | recreate the orders placed before the site (see « Past orders ») |
| `/admin/commandes/banque` | section `commandes` | CODA upload, import summary, unmatched credits with assign/ignore; one line with the account members pay to (or a warning) and a link to Paiements |
| `/admin/commandes/paiements` | section `commandes` | the whole payment setup (account, OGM placement in the QR, cash, deadline, pickup place, contact) with a live preview of the member payment card and its 1,00 € test QR |

## Security

Member actions use `getSessionUser()` and take `memberId` from the session; admin actions call `requireAdminSession()`. Prices and stock are read server-side. Every input goes through Zod. The CODA upload is admin-only, ≤ 1 MB, parsed in memory, never stored as a file.

## Out of scope (v1)

Ponto/PSD2 sync, Payconiq, membership dues, refunds, e-mail notifications, non-CODA bank formats, stock movement ledger, partial payments.

## Stock forecast (`/admin/equipements/previsions`, December 2026)

Section `equipements`. Tells what to order from Gobik so that no size runs out. Only recorded data: without any sale the page says so and proposes nothing. Calculation: `app/lib/shop/stock-forecast.ts` (pure).

**Units out, per article and size** = paid campaign orders + stock orders of the site (cancelled ones excluded) + units that left before the site sold them. The last ones are deduced, never typed: `max(0, bought - stock orders - stock on the shelf)`, where bought = received supplier orders + `extraStock` of received campaigns. When the shelf and the site account for more than was bought, the difference shows as « sans achat enregistré »: a past order is missing or the stock needs a recount.

**Pace** = units out / years since the first known day of the article, one year at least.

**Target** = the smallest quantity that covers the demand of `coverMonths` + `leadWeeks` in `serviceLevel` % of cases (Poisson law: sales of one size are few and scattered). **To order** = target - stock - incoming, where incoming = supplier orders not received + `extraStock` of campaigns not received. A size is urgent (« À commander ») when what is held only covers the delivery time. « Commander avant » is the day the first size gets there at the current pace.

Settings (`/settings/stock-forecast`): defaults 6 months, 8 weeks, 95 %, 5 units per model. The 5 units are Gobik's reorder minimum ([Custom Works FAQ](https://gobik.com/en/pages/faq-custom-works)); Gobik publishes no delivery time, so 8 weeks is a guess and the page shows the measured mean once an order has both dates.

**Supplier orders** (`/equipment-purchases/{id}`): orders for the club stock, outside the campaigns. Typed, imported from a CSV (`app/lib/shop/purchase-import.ts`: Date, Référence, Article, Taille, Quantité, Reçue le) or recorded from the proposal. The id comes from the day and the reference (or the content), so importing a file twice adds nothing. Recording never changes the stock; « Reçue » on an order on its way adds its units once. Do not record a campaign there: it is already counted.

**« Ne pas compter »** on a group order of the ledger (`uncounted: true` on the campaign) leaves its extras and its members' orders out of the forecast: a test campaign marked received adds its pieces to the stock, and once the shelf is counted they look like pieces that went out. Reversible; the stock and the orders do not change.

Limits: a size that was out of stock for months sold less than it could have, so its need is underestimated; seasons are not modelled; the proposal is as good as the stock count of the catalogue.

## Stock count (`/admin/equipements/inventaire`, December 2026)

Section `equipements`. The admin types the pieces found on the shelf, size by size, and saves once. Logic: `app/lib/shop/stock-count.ts` (pure).

- **Pieces already ordered from the stock but not handed over** are still on the shelf and already off the catalogue: the screen adds them to what it shows and takes them off what it saves.
- Each article is one transaction, written only when its stock is still the one the page showed; otherwise it is named and left alone.
- A link can carry a count: `?compte=MaiCXPRO.XL.2~CoupeVent.XL.1` (article, size, pieces). Sizes it does not name are proposed at 0, what the catalogue does not know is listed, and nothing is saved before the button.

## Article photos

An article shows the photo uploaded in the back office, else the one of the club's 2027 price list, found by its order code: `public/images/catalogue-2027/<code>.jpg` (`equipmentPhotoUrl` in `app/utils/equipment.ts`), else the drawn placeholder. To replace a photo, upload one on the article, or overwrite the file. A new file also needs its code in `CATALOGUE_PHOTO_CODES`. Files are 800 × 1000 with the garment inside the middle square, because the shop crops to 4:5 and the back office to a square.

## Past orders (`/admin/commandes/campagnes/historique`, December 2026)

Sections `commandes` and `equipements`. Recreates the supplier orders placed before the site took orders, as if members had placed them here. One CSV line per article (columns: `HISTORY_COLUMNS` in `app/lib/shop/history-import.ts`, which plans everything and writes nothing); the page shows the plan, the admin confirms.

| In the file | On the site |
| --- | --- |
| `Commande` | one campaign: `received` when `Réception` is a day or `oui` (day unknown), else `ordered` |
| Lines of one member in one order | one order, `source: 'campaign'` (split when the status or the days differ) |
| Member `STOCK` | `extraStock` of the campaign |
| Empty `Commande` | an order with `source: 'stock'`: the member was served from the shelf |
| `Statut` | `payée`, `remise` or `annulée` (then `Payée le` is the day of the refund) |

- **The stock never moves**: these pieces came and went before it was counted. A campaign still `ordered` adds its `extraStock` when the admin marks it received, like any other.
- An article the catalogue lacks is added (no photo, sizes XS to XXL, stock 0), and so is a missing size. When two articles answer to one code, the admin chooses.
- Members are matched by name; a close spelling or an initial is only a suggestion to check. Without a member the order keeps the name alone.
- A line without a certain size, price or day is refused and listed.
- Everything is written in one atomic update, with ids computed from the content: importing twice adds nothing. Records carry `imported: true`; « Tout retirer » removes them, except a campaign whose step has changed since.
- No payment reference is given and nothing is sent. The amounts do count in the treasury figures, on the day the order was paid or, when unknown, placed.
- `missingOrders` reads the numbering (« Commande 3 – 2026 » without a 2) and the forecast says which orders are absent.

The club's files hold names and payment notes: never put them, or anything drawn from them, in the repository.

## Design

Figma file `VaK6xKOuQMDETLpTNPLyou`, page "50 · Maillots & paiements". UI copy in French; Carte IGN design system (`design-system/README.md`).
