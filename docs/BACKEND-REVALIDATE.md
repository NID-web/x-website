# Refreshing the website when CMS content changes

For the CMS backend. The website (the Next.js front end) builds every page from the CMS ahead of
time and serves those copies. It refreshes them in two ways:

- **On a timer**: every 300 seconds, a visit to a page fetches its CMS content again in the
  background.
- **On request**: when the CMS calls the endpoint below, the affected pages refresh right away.

The timer works without anything from the backend. The endpoint is what makes an edit show within
seconds instead of minutes. The front end's side of this is in `docs/STAGE-0-NOTES.md` §133.

---

## The endpoint

```
POST https://<website host>/api/revalidate
Authorization: Bearer <CMS_REVALIDATE_SECRET>
Content-Type: application/json
```

- **Host**: the website's own domain, not the CMS's: `beta.nid.edu` during the soft launch,
  `www.nid.edu` after the domain switch. Make it a backend setting, not a constant.
- **Secret**: a long random string that both servers hold. The front end reads it from
  `CMS_REVALIDATE_SECRET`; the backend sends it in the `Authorization` header exactly as above.
  Generate it once (`openssl rand -hex 32`) and share it privately. Never put it in the admin UI's
  browser code: the call must come from the backend server.

## Which event to send

The body is one JSON object. `slug` is the document's slug as the public API serves it
(`/public/content/<slug>`); `contentType` is the type a list endpoint filters by
(`/public/content-items?contentType=<type>`: `news`, `event`, `workshop`, `faculty`,
`lab_and_facilities`, `discipline`, `collaboration`…).

| What happened in the CMS | Body |
|---|---|
| A **published** page's content was edited and saved | `{"event":"update","slug":"about-nid"}` |
| A **published list record** was edited (a news item, event, faculty member, lab, discipline…) | `{"event":"update","slug":"<slug>","contentType":"news"}` |
| A page or record was **published** | `{"event":"status","slug":"<slug>"}`, plus `"contentType"` for a list record |
| A page or record was **unpublished** | same as published |
| A page or record was **deleted** | same as published |
| A page or record **expired** (its expiry date passed) | same as published, sent when the expiry takes effect |
| A page or record was **renamed** (its slug changed) | `{"event":"status","slug":"<new slug>","previousSlug":"<old slug>"}`, plus `"contentType"` for a list record |
| A page's **title** changed | `{"event":"status","slug":"<slug>"}` (titles appear in menus and links on other pages) |
| The **menu**, footer, **site config**, contact details or partner logos changed | `{"event":"chrome"}` |
| Anything else, or you are unsure what changed (a bulk import, a migration, a manual "refresh site" button) | `{"event":"all"}` |

**Why `status` and `update` differ.** `update` refreshes only the pages that show that document.
`status` refreshes **every** page, because publishing, unpublishing, deleting or renaming a page
adds or removes links to it across the site (menus, cards, related links). Send `status` for those,
not `update`, or other pages go on linking to a page that is gone.

Editing a draft that is not published needs no call: nothing on the website changed.

## How to call it

**Fire and forget, with a 5-second timeout.** Send the request after the change is saved
(committed to the database), never before, and never make the editor's save wait for it or fail
because of it. If the call times out or fails, log it and move on: the 300-second timer refreshes
the page anyway. No retry loop is needed.

```bash
curl -X POST "https://beta.nid.edu/api/revalidate" \
  --max-time 5 \
  -H "Authorization: Bearer $CMS_REVALIDATE_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"event":"update","slug":"about-nid"}'
```

The same call from Node (the backend's language):

```ts
async function revalidate(body: Record<string, string>) {
  try {
    const res = await fetch(`${process.env.WEBSITE_URL}/api/revalidate`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.CMS_REVALIDATE_SECRET}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.warn("revalidate", res.status, await res.text());
  } catch (err) {
    console.warn("revalidate failed", err);
  }
}

// after the save has committed, without awaiting it in the request handler:
void revalidate({ event: "update", slug: "about-nid" });
```

## Responses

| Status | Meaning |
|---|---|
| `200 {"revalidated":["cms:doc:about-nid",…],"expired":["cms:now:about-nid"],"opening":["/about","/"]}` | Accepted. `revalidated` is what was marked for refresh, `expired` the edited page that renders on its next load (absent when the CMS did not answer the website's check in time), `opening` the pages the website then opens so they render the change. For `update` and `status` the answer waits up to 3 seconds for that check; the pages are opened after the answer, so they do not count against your 5 seconds. |
| `400 {"error":"…"}` | The body is not one of the events above (the message says what is wrong: a missing `slug`, an unknown `event`, a slug with spaces…). Fix the call. |
| `401 {"error":"unauthorised"}` | Missing or wrong secret. |
| `503 {"error":"revalidation is not configured on this server"}` | The website server has no `CMS_REVALIDATE_SECRET` set. Tell the front-end team. |
| `405` | Not a POST. |

## Tell the editors: the page you edited shows the change on its next load; other pages within seconds

After an `update` or `status`, **the page you edited shows the change on its next load** (STAGE-0-NOTES
§210). That load waits while the page renders, a few seconds, longest for a faculty member's page
(about 8). **Other pages show it within seconds**: the website opens the pages that list that kind of
record, and Home, and they render the change in the background; visitors there are never kept
waiting. An `update` for a record (a person, a lab…) also refreshes the other pages that show its
card, from their second visit, so no extra call is needed for them. When the CMS is slow (no answer to
the website's check within 3 seconds), the edited page refreshes in the background too, and a reload
a little later shows it.

If the CMS fails before the page renders, visitors keep the last good page, and it refreshes within
300 seconds of the CMS coming back. A changed **title** reaches menus and links on other pages
within 300 seconds, unless `status` is sent. Without the webhook a change shows within about 10
minutes, on the second load.

---

## Two asks for the backend

**1. A "published slugs" endpoint.** Every `status` event makes the front end re-check which pages
are published, and today that means fetching every CMS-owned document, about 60 requests. One
endpoint listing every published document would make it one request:

```
GET /public/published
→ { "items": [ { "slug": "about-nid", "title": "About NID", "contentType": "page" }, … ] }
```

Only documents that are published, not deleted and not expired, the same rule `/public/content/<slug>`
applies today.

**2. Exempt the website server from the rate limit.** The public API allows 100 requests a minute.
A `status`, `chrome` or `all` event refreshes every page, and in testing one `all` refresh produced
a burst of HTTP 429 answers. Nothing broke: a page whose refresh is rate-limited keeps its previous
version and tries again later. But pages take longer to catch up, so editors wait longer to see a
change. Since the website and the CMS will run on NID's server, please exempt the website server's
address (or a header only it sends) from the limit.
