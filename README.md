# Trip Planner

A free, open source planner for groups of friends and families who travel together: the annual reunion, the beach week, the cabin weekend. Pick the dates, pick the place, split the jobs and the money fairly, so the trip is about each other, not the logistics. All from one link. No accounts, no app to install.

It started with a few close groups of friends (from growing up together, and from serving in the Peace Corps together) who plan a get-together every year. The goal is to help people get together, and keep the harmony once they're there.

- **One link, no sign-in.** Start a trip and send the link to your group. Anyone with the link can see and edit it.
- **From "where should we go?" to "who owes what."** Vote on dates and on places to stay, then plan meals, packing, groceries and plans, then settle up and share a recap.
- **Phone first.** Made for opening from a group text, with a link preview and an icon for your home screen.
- **Fits the trip.** A rental, a hotel or a friend's place. Cooking together or eating out. Costs split by household (couples and families pay as one) or by person.
- **Money that adds up.** Split expenses evenly or by shares, see who owes who, pay with one tap (Venmo, Cash App, PayPal), and track the house rental in installments.

## What's in it

| Screen | What it does |
| --- | --- |
| Home | Before anything's booked: "When works?" (a dates poll) and "Where should we stay?" (a shortlist of places with prices per household and votes). Then it changes with the calendar. Before the trip: a countdown, your to-dos and what the group still needs. During: door code and wifi, tonight's dinner, today's plans. After: a trip recap (day by day: what you did and each night's dinner, plus the group favorite and what you spent) you can share as a picture, and who owes what. Plus the trip's playlists (Spotify and Apple Music) and a link to suggest songs |
| Agenda | One card per day: who's arriving, what's planned, and dinner (who's cooking, or where you're eating out, plus breakfast and lunch on eating-out trips). Plus Ideas (suggest things to do and vote them up) and Travel (who's driving or flying, and when) |
| Packing | Two views: Our packing (your household's checklist, with packed checkboxes and items only your household sees) and Everyone's list (who's bringing what, by category, with a Needs someone filter) |
| Groceries | One running list of what to buy, sorted automatically into store sections (Produce, Dairy & eggs, ...), checked off at the store. "I'm heading to the store" lets everyone add things while someone's shopping |
| Money | Settle up (who pays whom, plus payment history), Expenses (for everyone, or one household at a time with their part of each), and the House payment plan. Expenses can also be added in two taps from Home |
| Trip setup | Dates, where you're staying, type of trip (changes the banner), how you're eating, splitting by household or person, music, house info, households, edit PIN, copy a trip, backups |

## How it works

For the curious. In short: the website is just files, the trips live in a small online database, and the trip link is the key.

**1. The website is plain files.** HTML, CSS and JavaScript, hosted for free on GitHub Pages. There's no app server and nothing to install. Every line is in this repository.

**2. Trips live in a database, not on your phone.** That's how everyone in the group sees the same trip. The database is [Supabase](https://supabase.com) (hosted Postgres). Each trip is one row, and everything in it (dinners, packing items, expenses, votes) is a small JSON record tied to that trip.

**3. The trip link is the key.** Every link ends in a long random code after a `#`, like `…/#k3Jd9x…`. It's 128 bits of randomness, far too many combinations to guess.
- Browsers never send the part after `#` to the website's host, so GitHub never sees it.
- The page sends the code straight to the database, which keeps only a SHA-256 fingerprint of it. Even someone looking inside the database can't rebuild the links.
- The tables are locked. The page can only call a handful of database functions, like "get the trip with this code" or "save this record to the trip with this code." There is no "list all trips" function. This is enforced in the database itself ([`supabase/setup.sql`](supabase/setup.sql)), not just in the page.

**4. No accounts.** Having the link is the access. A trip can also set an **edit PIN**: without it, people can look but not change anything, and the door code, wifi and address are hidden. The PIN is stored as a bcrypt hash, and five wrong tries lock it for 15 minutes.

**5. Staying in sync.** Each phone checks for changes every few seconds. A save sends only the fields that changed, so two people editing at the same time don't undo each other.

**6. What your phone keeps.** Only a few conveniences, in the browser's local storage: the list of trips you've opened (My Trips), which household you are on each trip, your PIN if you entered one, and whether you've done the welcome questions. Clear your browser and you lose the list, not the trip. Open the link again and you're back.

**7. Starting trips is rate-limited** (by a fingerprint of the address it comes from, not the address itself), to slow down spam.

**8. Tests run on every change.** GitHub checks the money math, the grocery and packing sorting, the dates poll, places and carpool rules, the trip recap, how saves decide what to send, and that no secret key ever ends up in the code.

## Privacy and security

- **Trips are private by link.** Each link holds a random 128-bit secret. The database has no way to list trips, and every request has to include a trip's secret. This is enforced in the database itself (see [`supabase/setup.sql`](supabase/setup.sql)), not just in the page.
- **The secret is never sent to the web host.** It sits after the `#` in the address, which browsers keep to themselves.
- **The database stores only a fingerprint (hash) of each secret**, so the links can't be rebuilt from the database.
- **Optional edit PIN.** Without it, people can look but not change anything, and the door code, wifi and address are hidden from them. Five wrong tries lock the PIN for 15 minutes.
- **No analytics, ads, tracking or outside fonts.**
- **Anyone with the link can see everything in the trip** (unless an edit PIN is on), so share it only with your group. Treat it like a house key.
- **Trip contents aren't encrypted inside the database.** Whoever runs the Supabase project can technically read them. If you run your own copy (below), that's you.

## Run your own copy

You need about 20 minutes and two free accounts: GitHub (for the code and the website) and Supabase (for the database). No coding or installing.

### 1. Copy the code

1. Sign in to [GitHub](https://github.com).
2. On this project's GitHub page, click **Fork**, then **Create fork**.

### 2. Make the database

1. Sign up at [supabase.com](https://supabase.com) and click **New project**. Pick any name, click **Generate a password** (save it somewhere), choose the region closest to you, and click **Create new project**. Leave **Enable Data API** on.
2. When it's ready, click **SQL Editor** in the left sidebar.
3. Open [`supabase/setup.sql`](supabase/setup.sql) in your fork, click the **Copy raw file** button, paste it into the SQL Editor, and click **Run**. If a box warns about a destructive operation, click **Run this query**. You should see "Success. No rows returned."
4. Go to **Project Settings → API Keys** and copy the **Publishable key** (starts with `sb_publishable_`). Then find your **Project URL** (like `https://abcdefgh.supabase.co`) under **Project Settings → Data API** or the **Connect** button.

### 3. Connect the two

1. In your fork on GitHub, open [`config.js`](config.js) and click the pencil icon to edit it.
2. Paste your Project URL and publishable key between the quotes:
   ```js
   export const SUPABASE_URL = 'https://abcdefgh.supabase.co';
   export const SUPABASE_KEY = 'sb_publishable_...';
   ```
3. Click **Commit changes**.

Both values are meant to be public. **Never use the secret key** (`sb_secret_...`) or the `service_role` key. The app refuses to run with one, and the automated tests fail.

### 4. Put it online

1. In your fork, click **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose **main** and **/ (root)**, and click **Save**.
3. After a minute or two, your site is at `https://YOUR-GITHUB-NAME.github.io/REPOSITORY-NAME/`. The address also shows at the top of the Pages settings.

### Good to know

- **Free Supabase projects pause after 7 days with no activity.** If your trip stops loading, sign in to Supabase and click **Restore project**. Nothing is lost.
- **Updating the database:** `setup.sql` can be run again any time. It keeps your trips and replaces the functions.
- **Changing the site:** edit files on GitHub (pencil icon) or with [GitHub Desktop](https://desktop.github.com). The site updates a minute or two after each change.
- With `config.js` left blank, the app runs in **practice mode**: trips are saved only in that browser. Handy for trying it out.

## Working on the code

It's plain HTML, CSS and JavaScript with no build step and no dependencies.

| File | What's in it |
| --- | --- |
| `index.html` | The page |
| `css/style.css` | How it looks |
| `js/app.js` | The screens and what happens when you tap things |
| `js/money.js` | All the money math |
| `js/grocery.js` | Grocery sections and the word list that sorts items into them |
| `js/store.js` | Saving and loading (Supabase, or practice mode) |
| `js/savediff.js` | Which fields of a record changed, so saves send only what's needed |
| `js/plan.js` | The dates poll, places shortlist and carpool rules |
| `js/recap.js` | What goes in the trip recap shown after the trip |
| `config.js` | Your Supabase address and public key |
| `manifest.webmanifest`, `icons/` | The home screen icon and the picture shown when a link is pasted into a text |
| `tools/make-images.html` | Draws those images; open it on the local server to change them |
| `supabase/setup.sql` | The database: tables, locks and the functions the page can call |
| `tests/` | Automated tests |
| `SPEC.md` | What the app should do |
| `reference.html` | The original prototype |

**Run it on your computer.** On a Mac, open Terminal in the project folder and run:

```bash
python3 -m http.server 8000
```

Then go to http://localhost:8000. Press Control-C in Terminal to stop.

**Tests.**
- **Money math, sorting, voting, carpools, the recap and key safety:** open http://localhost:8000/tests/ while the server above is running, or run `node tests/run.mjs` if you have Node. GitHub runs these automatically on every change (see the **Actions** tab).
- **Database privacy:** after setting up Supabase, run `python3 tests/check_security.py`. It acts like a stranger without a link and checks that they can't list, read or change anything. Each run leaves one small test trip that nobody can see.

## License

[MIT](LICENSE). Use it, change it, share it.
