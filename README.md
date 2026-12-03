# Trip Planner

A free, open source planner for a group vacation in a shared rental house: meals, plans, packing, groceries, travel and money, all from one link. No accounts, no app to install.

- **One link, no sign-in.** Start a trip and send the link to your group. Anyone with the link can see and edit it.
- **Phone first.** Made for opening from a group text, with a link preview and an icon for your home screen.
- **Households, not individuals.** Couples and families split costs as one unit, with a headcount for the cooks.
- **Money that adds up.** Split expenses evenly or by shares, see who owes who, pay with one tap (Venmo, Cash App, PayPal), and track the house rental in installments.

## What's in it

| Screen | What it does |
| --- | --- |
| Home | Changes with the calendar. Before the trip: a countdown, your to-dos and what the group still needs. During: door code and wifi, tonight's dinner, today's plans. After: who owes what. Plus the trip's playlists (Spotify and Apple Music) and a link to suggest songs |
| Days | One card per day: who's arriving, what's planned, and who's making dinner. Plus Ideas (suggest things to do and vote them up) and Travel (who's driving or flying, and when) |
| Packing | Two views: Our packing (your household's checklist, with packed checkboxes and items only your household sees) and Everyone's list (who's bringing what, by category, with a Needs someone filter) |
| Groceries | One running list of what to buy, sorted automatically into store sections (Produce, Dairy & eggs, ...), checked off at the store. "I'm heading to the store" lets everyone add things while someone's shopping |
| Money | Settle up (who pays whom, plus payment history), Expenses, and the House payment plan. Expenses can also be added in two taps from Home |
| Trip setup | Dates, music, house info, households, edit PIN, copy a trip, backups |

## Privacy and security

- **Trips are private by link.** Each link holds a random 128-bit secret. The database has no way to list trips, and every request has to include a trip's secret. This is enforced in the database itself (see [`supabase/setup.sql`](supabase/setup.sql)), not just in the page.
- **The secret is never sent to the web host.** It sits after the `#` in the address, which browsers keep to themselves.
- **The database stores only a fingerprint (hash) of each secret**, so the links can't be rebuilt from the database.
- **Optional edit PIN.** Without it, people can look but not change anything, and the door code, wifi and address are hidden from them. Five wrong tries lock the PIN for 15 minutes.
- **No analytics, ads, tracking or outside fonts.**
- **Anyone with the link can see everything in the trip** (unless an edit PIN is on), so share it only with your group.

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
- **Money math and key safety:** open http://localhost:8000/tests/ while the server above is running, or run `node tests/run.mjs` if you have Node. GitHub runs these automatically on every change (see the **Actions** tab).
- **Database privacy:** after setting up Supabase, run `python3 tests/check_security.py`. It acts like a stranger without a link and checks that they can't list, read or change anything. Each run leaves one small test trip that nobody can see.

## License

[MIT](LICENSE). Use it, change it, share it.
