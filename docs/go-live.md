# Going live on sortitionusa.org

How production moves from `sortition.us` to `sortitionusa.org`, where the
organization's Squarespace site is until then. Squarespace moves to
`store.sortitionusa.org` and keeps the shop. Delete this page once it's done.

The `go-live` branch holds production's new addresses and the old site's
redirects. Merge it on the day and not before: once it is on `main`, the next
production deploy moves the sites.

## Before the day

### DNS

The domain is registered with Squarespace, which also hosts its DNS. The sites
need it on Cloudflare.

- [x] Add `sortitionusa.org` as a zone to **production's Cloudflare account**,
      the one `sortition.us` is in.
- [x] Copy every record from Squarespace's DNS settings, checking them against
      that list rather than trusting Cloudflare's scan, which can miss some.
      Google Workspace's `MX` and `google._domainkey` carry the organization's
      email. Leave the bare domain's and `www`'s Squarespace records **DNS
      only**, and write them down, for undoing this.
- [x] Switch the domain's nameservers to Cloudflare's, then check that the
      site still loads and that mail arrives and sends.
- [x] Wait for the zone's certificate to be active (SSL/TLS → Edge
      Certificates).
- [ ] Add a proxied wildcard, `*` as an `AAAA` to `100::`, for the accounts
      host and the chapters.
- [x] Add `store` as a `CNAME` to `ext-cust.squarespace.com`, **DNS only**:
      proxied, chapters' `*.sortitionusa.org/*` route would answer it. Connect
      `store.sortitionusa.org` in Squarespace, with any record it asks for to
      verify it, but leave `sortitionusa.org` the primary domain.

### Services

- [x] Cloudflare: turn on image transformations for the zone, or every portrait
      is broken.
- [x] Cloudflare: add `sortitionusa.org` to the hostnames of production's
      Turnstile widget, or the contact, invite, join, subscribe and donation
      forms refuse everyone.
- [ ] Resend: verify `sortitionusa.org` and publish a DMARC record
      ([environments.md](../apps/chapters/docs/environments.md#2-resend)), or
      nobody can sign in. Check that production's Resend key may send from it.
      NOTE: Our current free plan maxes out at 3 domains. So replace sortition.us
      when we are ready, or sign up for the nonprofit discount and upgrade to a paid
      plan.
- [x] GitHub: the `CLOUDFLARE_API_TOKEN` on `chapters-production` and
      `website-production` needs its zone permissions on `sortitionusa.org`,
      DNS and Dynamic URL Redirects included for the website's
      ([README.md](../apps/website/README.md#staging-and-production)).

### The site

- [ ] Decide where the old site's news goes. It redirects to Squarespace until
      then
      ([README.md](../apps/website/README.md#the-old-sites-addresses)).
- [ ] Stop production showing the sandbox bar (`packages/astro`'s
      `src/layouts/SandboxBar.astro`), which says the real site is
      `sortitionusa.org`; staging and previews keep it.
- [ ] Write the donation form's thank-you (`/donate?thanks`), which still
      says `[add detail]`.

## On the day

Between steps 3 and 4, `sortitionusa.org` sends visitors to the old site at
`store.sortitionusa.org`, and their browsers may remember it, so do them one
right after the other.

1. [ ] Merge `go-live` to `main`, then `main` to `env/production`, and wait for
       the deploy. `sortition.us` stops answering until step 6.
2. [ ] Check that `https://accounts.sortitionusa.org` answers.
3. [ ] In Squarespace, make `store.sortitionusa.org` the primary domain.
4. [ ] In Cloudflare, delete the bare domain's and `www`'s Squarespace records,
       and add the bare domain as a proxied `AAAA` to `100::`.
5. [ ] Run the "Bootstrap environment" workflow for production, which adds
       `www` and its redirect.
6. [ ] On the `sortition.us` zone, change the `store.sortition.us` redirect to
       `https://store.sortitionusa.org/shop`. Below it, add two Single
       Redirects matching a wildcard pattern, 302 and keeping the query string:

       | Request URL                 | Target URL                             |
       | --------------------------- | -------------------------------------- |
       | `http*://sortition.us/*`    | `https://sortitionusa.org/${2}`        |
       | `http*://*.sortition.us/*`  | `https://${2}.sortitionusa.org/${3}`   |

7. [ ] In Squarespace, change the shop page's snippet to load from
       `https://sortitionusa.org`.
8. [ ] Bring in anyone who joined on Squarespace since the last import: export
       those contacts, then import the file on
       `https://sortitionusa.org/admin/people` and check its preview before
       confirming. The import makes everyone in the file a member, and
       Squarespace's contacts also hold everyone who subscribed to the
       newsletter, here or there, so export only those who joined. Importing
       someone who is a member already is harmless: the import only adds.

Then check, on a phone as well:

- [ ] Signing in, with the email arriving outside spam. Everyone is signed out
      by the move, since a session belongs to its domain.
- [ ] Joining, the contact form, and a donation.
- [ ] A chapter's site, and its photos.
- [ ] The shop: its header and footer, the cart, and a real order.
- [ ] Old addresses: `/learn`, `/latestnews`, `/store`, `/store-1`, `sortition.us`, a
      chapter's `sortition.us` address, and `www.sortitionusa.org`.
- [ ] A `sortition.us` address with a query, such as `/contact?a=b`, arrives with
      it once, not lost or doubled: sign-in links already mailed depend on it.
- [ ] Mail to and from an `@sortitionusa.org` address.

### Undoing it

In Squarespace, make `sortitionusa.org` the primary domain again; in
Cloudflare, put back the bare domain's and `www`'s records. That restores the
old site within minutes. The sites go back to `sortition.us` by turning off its
two wildcard redirects and reverting the merge on `env/production`.

## After

- [ ] Make the `sortition.us` redirects 301 once nothing is going back.
- [ ] On Squarespace, take down the pages the new site replaces, above all its
      own Join and Donate.
- [ ] Once its Join is down, import Squarespace's contacts once more, as in
      step 8 of the day, for anyone who joined there in between.
- [ ] Write to everyone paying Squarespace monthly (supporter memberships
      from `/members-1`, chapter sponsorships and donations) asking them to
      start again at `https://sortitionusa.org/donate`, and cancel each on
      Squarespace once they have. Their cards can't be moved over, and they go
      on being charged there until then, so nothing is lost by waiting for the
      move; Squarespace can't close until each has ended.
- [ ] When the shop moves to Fourthwall, point both store addresses there, and
      close Squarespace once its orders, monthly payments and remaining pages
      are done with, and the mailing list has moved: it is still Squarespace's
      contacts, which joining and `/subscribe` add to
      (`packages/accounts`' `src/squarespace/contacts.ts`).
