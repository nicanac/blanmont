# Back office grammar: « Quartier Général »

Every admin page (`/admin/**`) follows the dashboard (`app/admin/components/AdminDashboard.tsx`): a working sheet, dense and calm, not a cover. Class strings live in `app/admin/components/admin-ui.ts`; use them instead of re-typing classes.

## Anatomy of a page

1. **Command bar**: `AdminPageHeader` (index pages) or `AdminPageHeader variant="compact" backHref=…` (new / edit / detail / import). Ink top rule, wide uppercase title, actions on the right, key figures in one line (`legend`), sheet name in the margin.
   - `icon`: the sidebar icon of the section. `badge` only when its label adds information (« 3 à payer »), never a repeat of the title.
   - `description`: one short sentence, or nothing. Counts go in `legend`, not in a sentence.
   - The page tutorial opens from the icon button (`onOpenTutorial`); keep it.
2. **Body**: `space-y-6`. When the page has one main list and secondary blocks, use the dashboard split: `grid grid-cols-1 lg:grid-cols-12 gap-6 items-start`, main `lg:col-span-8`, side `lg:col-span-4`. Otherwise full width.
3. **Panels**: `AdminSection`.
   - `tone="band"`: the main working surface (ink top rule, white sheet, wide uppercase title). One or two per page.
   - `tone="card"` (default): secondary blocks (hairline frame on paper): figures, settings groups, side links.
   - `tone="plain"`: a heading row inside a band or card (form sub-groups).
   - `flush`: the content (a table) runs to the frame.
   - `aside`: the block links (`adminTextLinkClass` for the main one, `adminQuietLinkClass` for the others) or a `Badge size="sm"`.
4. **Lists** are ledgers, not a card per row: `adminLedgerClass` rows, `py-3 text-xs`, like « Feuille de route » on the dashboard:
   - date or key in `font-narrow font-bold uppercase tracking-wider tabular-nums`;
   - main line `font-bold text-ink`, second line `text-ink-3`;
   - status as `<Badge size="sm">` (success / warning / paper / danger);
   - the edit action as a text link « Modifier » (`adminTextLinkClass`); destructive actions stay the shared icon buttons with their confirmation.
5. **Tables**: `adminTheadClass`, `adminThClass`, `adminTbodyClass`, `adminRowClass`, `adminTdClass`; `text-xs`, figures `tabular-nums`, keep `SortableTh`, `TablePagination` and the `table-stack` phone layout.
6. **Filters and search** sit in the list's own band, as a toolbar row under its heading (or in `aside`), not in a separate card.
7. **Empty state**: one `text-xs text-ink-3` line with a route-red link to the next action.

## Remove

- Map bands, display-size titles, decorative icon tiles (tinted squares holding an icon), gradient or shadow halos.
- « Comment ça marche » / explainer boxes and paragraphs that repeat the tutorial.
- Figures printed twice (header and body): keep them in the command bar `legend`.
- Long descriptions under every block: one line at most.

## Keep

Every action, field, filter, export, confirmation, empty and error state, keyboard path and accessible name. French copy, Carte IGN tokens only (the design-system guard test fails on stock colours, raw hex, `font-mono`, 9–11 px literals and blur).
