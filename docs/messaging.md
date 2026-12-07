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

## Motion (Awwwards pass, 2026-12-07)

Concept card (kept here, not in `DESIGN.md`, which has its own docs flow):

```
Idea:        a conversation is a route ridden by two members, one message at a time
Metaphor:    the IGN sheet — a Route Red line, waypoints stamped where someone spoke
Signature:   on send, the route plots from the last waypoint to the new message and its waypoint stamps
Emotion:     the calm of a map being read, then the small thud of a stamp
Motion verb: routes plot (ease-plot), markers stamp (ease-stamp); nothing bounces, nothing slides in from off-screen
Screenshot:  a thread where a thin red route weaves between the bubbles, crossing in the gaps, the newest waypoint pulsing
```

- **Thread.** The conversation sits at the bottom of the log, next to the composer. Every message has a waypoint in the gutter on its writer’s side (yours on the right, filled; theirs on the left, a ring). One SVG route joins them: it runs down the gutter while the same member writes, and crosses in the gap above a message when the other one answers. It is recomputed from the waypoints’ positions (`ResizeObserver`), never stored. On open the whole route plots once; a new message (sent, or arrived through the 10 s poll) rises from its tail corner, the route extends to it and its waypoint stamps. The newest waypoint pulses slowly: the idle state.
- **Thread header.** The correspondent’s name unfolds like a folded map sheet (adapted from React Bits `FoldText`, GSAP, no crease gradient: the Carte IGN system has no gradient text); the avatar stamps.
- **Inbox.** The sheet keeps one figure, the unread count (the tabs already count conversations and reviews); it rolls in like a bike computer’s odometer (the React Bits `Counter` the gallery already uses). A route links the conversation avatars like stops on a sheet; rows rise in 40 ms apart; an unread conversation’s stop is ringed in Route Red. Hover stamps the avatar (it is not a colour swap); the active tab’s underline plots in. At rest the inbox stays still, by choice: it is a list to act on, and the thread’s breathing waypoint is the one idle motion.
- **Picker.** The next sheet of « Messages » (same sheet header), then the same row treatment as the inbox, nothing else: it is a working screen.
- **Not used.** View transitions between the inbox and a thread: the root `loading.tsx` (heartbeat loader) suspends those navigations, so the old and new avatar never meet in one commit. The heartbeat stays the page transition.
- **Reduced motion.** The route and waypoints are drawn at rest, every number shows its value, the name is printed flat, nothing pulses.

## Not done yet

- No delete or edit of a sent message, no blocking a member, no admin moderation view.
- `/feedback` has no `.indexOn: ["memberId"]` in the deployed rules: the « Mes avis » query falls back to
  a scan of `/feedback` until the index is added (same as `traceId` today).
