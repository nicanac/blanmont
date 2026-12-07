# Private messages (`/messages`)

Members write to each other in private, one conversation per pair of members. The same page lists every
review the member left on a trace (« Mes avis parcours »).

## Pages

| Route | What |
|---|---|
| `/messages` | Inbox: conversations, most recent first, with the unread count. Tab `?vue=avis`: the member's trace reviews (`/feedback` where `memberId` is theirs), each linking to its trace. |
| `/messages/nouveau` | Pick a member (search by name, accents ignored). |
| `/messages/<memberId>` | The conversation with that member. Opening it marks it read. `?trace=<traceId>` attaches the trace to the next message: the « Répondre en privé » icon under another member's review on `/traces/<id>` opens this. |

Members only: a visitor is sent to `/login?redirect=…`. The account menu shows « Messages » with the
unread count (`useUnreadMessages`, refreshed every minute, on navigation and when the tab comes back);
the mobile menu button shows a dot.

## Storage (RTDB, Admin SDK only)

The rules deny every client, so the browser never reads these nodes: everything goes through the server
actions in `app/actions/messages.ts`, which always act as the session member.

```json
// /messages/{conversationId}/{pushId}   conversationId = the two member ids, sorted, joined by "__"
{ "senderId": "member_julie", "text": "Le passage à Huppaye est boueux ?", "createdAt": "2026-12-07T09:00:00.000Z",
  "traceId": "trace_mehaigne", "traceName": "Boucle Méhaigne" }

// /inbox/{memberId}/{otherMemberId}      the member's side of the conversation
{ "lastText": "Le passage à Huppaye est boueux ?", "lastSenderId": "member_julie",
  "lastAt": "2026-12-07T09:00:00.000Z", "unread": 2 }
```

- A send is one multi-path update (message + both inbox lines); the recipient's `unread` goes up with
  `ServerValue.increment(1)`, the sender's is set to 0.
- `traceId` / `traceName` are optional; the name is copied from the catalogue at send time, never taken
  from the browser.
- A thread loads its newest 100 messages (`THREAD_PAGE_SIZE`). The open conversation fetches new ones every
  10 s while the tab is visible (no client listener: the RTDB stays closed to browsers).
- Messages are plain text, at most 2 000 characters, rendered as text (no HTML).

## Notifications

Each message sends a web push to the recipient's devices that kept the **Messages privés** topic
(`prive`, `app/lib/push/topics.ts`), titled with the sender's name, opening the conversation. Devices
subscribed before this topic existed must turn it on in their notification settings. These pushes are not
written to the back-office push history.

## Not done yet

- No delete or edit of a sent message, no blocking a member, no admin moderation view.
- `/feedback` has no `.indexOn: ["memberId"]` in the deployed rules: the « Mes avis » query falls back to
  a scan of `/feedback` until the index is added (same as `traceId` today).
