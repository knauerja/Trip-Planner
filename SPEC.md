# Trip Planner: spec for the open source version

A free, open source web app for planning a group vacation in a shared rental house: meals, plans, packing, groceries, travel and money, all from one link. No accounts.

`reference.html` in this folder is a working prototype of everything below. It was built inside claude.ai, so its data layer (`window.claude.use('db')`) won't work here. Use it for the screens, wording, behavior and money math, and replace the storage.

## Principles

- **No accounts.** Making a trip gives you a private link. Anyone with the link can view and edit. That's the whole sign-in.
- **Phone first.** Most people open it from a group text. Everything works one-handed at 360px wide.
- **Plain language, no emoji.** Short labels like "I'll bring it" and "Mark as paid." Each section has its own color (a dot on its headers). The five tabs also have simple line icons: a house, calendar, suitcase, shopping cart and dollar sign.
- **The look ("Beach"):** a header that is a sunrise over the ocean: a warm glow on the horizon, the sun half risen at the right with its reflection on the water, a band of deeper-blue sea, and a white line of foam where the water meets the sand. Nothing moves, a sand-colored page, white cards with soft shadows and no borders, sea for actions and coral for adding and starting things. The start page shows the logo next to "Beach Week." Light and dark versions.
- **Type of trip:** each trip picks Beach, Winter cabin, Summer cabin / camping, or City (in Trip setup, on "Start a trip," and on "Start a new trip from this one," which defaults to the current trip's type). It's saved as `settings.theme` (`beach`, `winter`, `summer`, `city`); a trip with none is Beach, so older trips look the same. The type changes only the banner picture and the colors, never what's on the page: Winter cabin is snowy pines and hills under a pale winter sky with a low sun (a moon and stars in dark mode), dark lettering in light mode and a cool page; Summer cabin / camping is a pine forest and green hills against a warm evening sky with the sun setting, on an earthy page with forest-green actions; City is a skyline under a bright daytime sky with the sun and a few clouds (at night in dark mode, with lit windows and stars), on a cool gray page with blue actions. Same technique as Beach (drawings built into the stylesheet), nothing moves, light and dark versions. The start page always uses Beach.
- **Households, not individuals.** The unit is a couple or family ("Banjo," "Zac & Kara"). Each has a headcount.
- **Simple by default.** The group that inspired this abandoned a spreadsheet because it had too many tabs. Fewer screens, fewer fields, sensible defaults.

## Trips and access

- Home page: "Start a trip." Ask for trip name, house name, dates and household names. Create the trip and show the share link with a Copy button.
- The link holds an unguessable secret (at least 128 bits, like `/t/8fK2…`). Nobody can list trips or read a trip without its secret. Enforce this on the server or database side (for example, Supabase row level security that checks the secret), not just in the page.
- Optional edit PIN set by the organizer. Without the PIN the trip is read-only. Off by default.
- "Who are you?" is a per-device choice (local storage), not a login.
- Multiple trips: a device remembers trips it has opened, listed on the home page above "Start a trip". Inside a trip, the footer has one "My Trips" link back to that page.
  - The list is sorted by the calendar: **Happening now** (checkout day counts), **Coming up** (soonest first, with "In 14 days"; trips with no dates yet go last), and **Past trips** (most recent first, as short one-line rows). Only the two most recent past trips show, with "Show all N past trips" for the rest, so the page stays short after years of trips.
- "Start a new trip from this one": copies households, packing categories and items (unclaimed), with no money.
- Export a trip to CSV or JSON for backup.

## Screens (tabs, in order)
Home, Agenda, Packing, Groceries, Money, with Trip setup behind a button at the top. On phones the tabs sit in a bar at the bottom of the screen. The tabs never change; Home is where the app puts what matters right now. The Agenda tab shows a count of nights that need makers, and the Packing tab a count of items nobody's bringing.
(An earlier version showed only Packing before the trip and only Groceries during it, with a switch inside each list. It was dropped because the extra switch made both pages feel cluttered.)

### 1. Home (the default screen)
Changes with the trip's dates, so the most useful things are on top at each stage. Personal parts need the household picked on this device ("Who are you?").
- **Before the trip ("Getting ready"):** a countdown ("12 days to go").
  - **Your to-dos**, only what's still open: money owed (next house installment like "First half, $1,226.22 to Ellen & Jason, due Mon 2/1", and trip expenses, with pay buttons and "Mark as paid"), "Say who's coming," "Add when you're getting in," "Add how you like to get paid."
  - **The group still needs:** nights without makers (with "We'll make it") and packing items nobody's bringing (first five, with "I'll bring it"). Only things someone can pick up go here; a household's missing travel shows in its own to-dos, and as a count on Agenda's Travel tab.
  - **What you signed up for:** their dinner nights (with headcount and food needs), what they're bringing, their travel.
  - **Your crew** (editable) and **House info**.
- **During the trip ("Today, Monday · Day 3 of 8"):** door code and wifi first (Copy buttons for wifi; the door code has none, since it's typed on a keypad); tonight's dinner (makers, drink, headcount, food needs, "We'll make it" if open) and a line about tomorrow's; today's plans and who's arriving or leaving; the grocery count with an "Add to the grocery list" box (it confirms where the item went, like "Added Limes to Produce") and a button for the list; any money they owe; Your crew; full House info. On checkout day, "Checkout day" with the checkout time instead of dinner.
- **After the trip ("That's a wrap"):** a **Trip recap**, then what they owe and what's coming to them, with pay buttons; links to back up the trip or start next year's from it.
  - The recap shows number tiles (nights, households or people, dinners, plans, and what was spent together, when there's any), then **Day by day**: each day listed once ("Wed 11/18 · Day 3"), with the plans that were on it, in time order, and that night's dinner (who made it, or where you ate out). Days with nothing on them are left out. Then the group favorite (the idea with the most votes from current households; ties go to the one suggested first).
  - **Share as a picture** draws the recap as a 1080 × 1350 image. Phones open the share sheet (Messages, WhatsApp, Photos); elsewhere the picture downloads. Nothing is sent anywhere by the app.
- **"Paid for something?" (every phase):** what, amount, Add. Paid by this household, split evenly across all households, with a confirmation ("Added Kayak rental, $120.00, split evenly"). "More options" opens the full expense form.

### 2. Agenda (called "Days" before)
Sub-tabs: Days, Ideas, Travel. One card per day, from check-in to checkout, in the order the day happens. Each card shows the weekday, "Day N" (check-in day is Day 1) and the date. (Dinners, Plans and Travel used to be separate tabs; they were merged because they're all about days.) During the trip, Agenda opens at today's card, marked "Today," with earlier days dimmed.
- **Each day:** who's getting in or heading home that day ("Getting in around 4:00 PM: Zac & Kara"), the timed plans (each can be taken off the day, back to Ideas), "+ Add a plan," and dinner.
- **Dinner** (every night but the last): makers (a household, Everyone, Takeout, or not decided), meal, fun drink. Nights with no makers say "Needs makers" and have a "We'll make it" button. "Edit" changes all three. The last day shows checkout and the checkout time instead.
- **Dinner out:** on a night marked as eating out, dinner shows the restaurant, time, a Map link (a map search for the restaurant near the house address), an optional reservation or menu link, and who booked it ("Booked by ●", or "Not booked yet" once a restaurant is picked). It never says "Needs makers" and isn't counted on the Agenda tab. Edit has a "Cooking in / Eating out" switch whenever the trip eats out at all; both plans are kept, so switching back loses nothing.
- Header line with total headcount and a food-needs note. The Agenda tab shows a count of nights that need makers.
- **Ideas** sub-tab: anyone suggests something to do (title, optional details, optional https link). Others vote it up with an up-arrow button (one vote per household; tap again to take it back). Sorted by votes, with the suggestion form below the list. "Add to a day" picks a day and optional time.
- **Travel** sub-tab: each household drives or flies. Driving: "driving from," "gets in," "heads home." Flying: "lands," "flies out." Dates, optional times, a note. Sorted by arrival. The sub-tab shows how many households haven't added travel.
- **Carpools ("Riding with"):** a household can choose Riding with another household instead of Driving or Flying (only households that aren't riding with someone themselves can be picked). Their leaving-from, arrival and departure follow that household's, so a change is made once. The Agenda and Home show one line for the car: "Getting in around 4:00 PM: Zac & Kara + Collin & Amy (carpooling)" ("flying together" if the household they're with is flying). The Travel card says "Riding with Zac & Kara," and the driver's card lists who's riding along. The welcome questionnaire offers "Riding with someone," which asks who and skips the times.

### 3. Packing
Two views, switched at the top: **Our packing** and **Everyone's list**. (Earlier versions had a tab per category; they were folded into one list with headings so people don't tap through tabs to find what still needs someone.) The household picker only shows here when this device hasn't picked a household yet; otherwise it's changed from Home ("Not you?").
- **Everyone's list:** an "Add an item" box at the top (name, category, Add, on one row), then one row of filter buttons, then the shared items under category headings. Every new trip starts with Fun & games, Kitchen items, House items; "+ New category" (at the end of the filter row) adds others (Beach stuff, Kid stuff), and empty categories can be removed. A hotel trip starts with Fun & games, Snacks & drinks and Shared stuff instead. Each heading and category filter shows a count of unclaimed items. Each item has an Edit button: rename it, move it to another category, or remove it. Sign-up buttons: "+ I'll bring it" (solid) when nobody has it, "+ Me too" (outlined) when someone else does, and a green "✓ Bringing" when your household does (tap it to stop bringing it).
  - Filters: **All** (the default), **Needs someone** (only unclaimed items, across all categories; shown only when something needs someone), and one per category. On phones the row scrolls sideways. Home's links to the packing list open this view on Needs someone.
  - Each item can be claimed by more than one household. Buttons: "I'll bring it," "Me too," "Never mind." "Everyone" means each household brings their own.
  - The category picker follows the category filter, or else remembers the last category used.
- **Our packing** (shown once a household is picked on this device): one checklist of everything that household is taking, with a "packed" checkbox on each item and "3 of 12 packed" at the top.
  - **For the group:** shared items the household signed up for, plus "everyone brings their own" items. Packed checkmarks are saved per household, so partners on different phones see the same progress and other households don't see them.
  - **Just for us:** items only that household needs (a pack'n'play, a baby monitor). Other households never see them in the app, in counts, or in their backups. They're stored with the trip like everything else, so they keep things out of everyone's way but aren't a place for secrets. Each has an Edit button to rename or remove it.
  - Home's "You're bringing" card shows the packed progress with a link here. "Start a new trip from this one" copies each household's own list, unchecked.

### 4. Groceries
A running list of what to buy, for a big grocery run or a quick stop. No claims and no store names: whoever goes shopping uses the list. (Earlier versions had a separate Bulk buys list; one list is simpler.)
- "Add a grocery item" at the top.
- Items are grouped under store sections, in roughly the order you walk a store: Produce, Bakery & bread, Deli, Meat & seafood, Dairy & eggs, Frozen, Pantry, Snacks, Drinks, Beer wine & spirits, Household, Baby & personal care, Other. Empty sections are hidden.
- **Sorting is automatic:** a built-in word list (js/grocery.js, several hundred common grocery words, brands and two-word names like "peanut butter") picks each item's section on the phone itself. No internet or AI. Plurals, capitals, accents and punctuation don't matter. Anything unrecognized goes to Other.
- **Edit** on each row renames the item, moves it to another section, or removes it. Tapping the row itself checks it off, so a mis-tap at the store never opens the editor.
- **The trip learns:** moving an item remembers its name and section for the whole trip, so the next item with that name goes there too. "Start a new trip from this one" keeps what was learned.
- Checked items move to "In the cart" at the bottom, then "Clear checked items."
- **Store runs:** "I'm heading to the store" (on Groceries, and on Home's grocery card during the trip) asks "Which store?" (optional, remembers the last one) and starts a run. One run at a time.
  - Everyone else sees "Banaz & John are at Harris Teeter · Started 10 minutes ago" at the top of Home (in every phase, with an "Add something for them to get" box) and of Groceries.
  - The shopper sees "You're shopping at Harris Teeter," items added since they started marked **New** with a count, and "Done shopping" or "Done, clear the N I got."
  - After Done, the shopper sees "Add this run as an expense?" (on Groceries and Home) with "Groceries · Harris Teeter" filled in; they type the total, or tap No thanks.
  - A run ends when the shopper taps Done, or by itself after 2 hours. Stored in the trip settings: who, store, start and end time, plus the last store used.

### 5. Money
Sub-tabs: Settle up, Expenses, House. (Payments used to be its own sub-tab; it's now the History list at the bottom of Settle up. Its old address opens Settle up with the "Record a payment" form ready.)
- **Expenses:** item, amount, paid by, date, and the split: "Split evenly" (1 share per household) or "Custom split" (− / + steppers per household; 0 = sat out, extra shares for extra tickets like an older kid). Switching to Custom split starts with only the payer at 1 and everyone else at 0, so you add who's sharing it ("Reset to 1 each" gives everyone 1). Editing an expense that already has a custom split keeps its shares. Live per-household amounts while editing.
- **Paid vs. share (Expenses):** the screen keeps two numbers apart for every household. **Paid** is what they bought for the group (the full price of things they paid for). **Share** is their part of the group's costs. Both leave out the house, which has its own plan, and match Settle up.
  - **Everyone:** a "Paid vs. share" card lists each household on its own line with Paid, Share and Balance (gets $X / owes $X / even). Balance includes payments already sent. Tapping a name opens that household's view. Then the full expense list and total.
  - **One household** (the row of buttons above the list, or "See their expenses" on Settle up): two tiles, Paid (green) and Share (peach); a line with the result, spelled out, like "Gets back $12.50: $90.00 paid − $117.50 share + $40.00 already sent"; then two separate lists, "What they paid for" (full amounts, totaling Paid) and "Their part of each expense" (their part of each, totaling Share). If they're in on the house, a note points to the House tab.
  - Balances are in plain wording, never red, so no one feels called out.
- **History** (bottom of Settle up): payments one household sent another, newest first, with Delete. "+ Record a payment" opens the form; "Mark as paid" adds one automatically. Not counted as trip spending.
- **Settle up:** settle-up list for everything except the house. Two methods (see math). Pay buttons and "Mark as paid" on each line. A note at the top links to the house balance. Cards per household: paid, share, sent, received, balance.
- **House:** the rental is a special expense (one per trip). A payment plan of 1, 2 or 3 equal installments with due dates. A "Next due" box (turns red when overdue). In the table, amounts not due yet are soft yellow; only overdue ones are red. A table of households × installments where each unpaid amount can be tapped twice to mark it paid. The person who booked it shows as Paid.

### Trip setup
Trip name, house name, address, type of trip (see the look), where you're staying, how you're eating dinner and splitting costs by (see below), dates, music (below), house info, households (add, rename, remove only if they have no money entries), and "Open the welcome questionnaire."

### When works? (a dates poll)
For a trip with no dates yet. The Start a trip form says dates can be left blank for this.
- **Home opens with "When works?"** while the trip has no dates (before the place shortlist, if that's on).
- **Date options:** anyone adds a check-in and checkout. Each shows the range, the weekdays and the number of nights.
- **Answers:** each household taps Works, Maybe or Can't (tap again to take it back). The card lists who said each, and who hasn't answered. Whoever adds an option counts as Works.
- **Best first:** fewest Can'ts, then most Works, then most Maybes. The top one is tagged "Best so far" once anyone has answered.
- **"Go with these dates"** sets the trip's dates, with Undo. That ends the poll; Trip setup links to the options afterward (#dates). × removes an option, with Undo.
- Stored with the ideas (kind "dates").
- **While there are no dates:** the banner under the trip name says "Picking dates" (or "Picking dates and a place to stay", or "Picking a place to stay" once there are dates), Home holds off the travel to-dos, and the Agenda points to the poll ("See the dates poll", or "Set the dates" / "Vote on dates" when there are no options yet).

### Picking a place to stay
For a trip that hasn't booked anywhere yet. The Start a trip form has "We're still picking a place to stay"; an existing trip can turn it on from Trip setup ("Compare places to stay").
- **While deciding,** Home opens (before the trip) with "Where should we stay?": the top three places and "Add a place", plus "See all" for the full list (#places).
- **Each place:** name, listing link (Airbnb, VRBO, anything), total price, area, bedrooms, sleeps, notes, and who added it. The app shows the price per household (or per person) and per night when the dates are set. People type these in; the app doesn't read the listing.
- **Voting:** each household gives a 👍 or 👎 (tap again to take it back). The names of who liked it show next to the buttons. Whoever adds a place likes it automatically. Best first: likes minus dislikes, then oldest. "No longer available" dims a place and moves it to the bottom; "Available again" undoes it. × removes it, with Undo.
- **"We booked this one":** asks who booked it, the final total, check-in and checkout, and the address. Saving marks the place Booked, fills in the trip's place name, address and dates, adds the cost to the house payment plan (split evenly, paid by the booker) unless there's already one, ends deciding, and opens the payment plan.
- After that, Trip setup links to the places the group compared. While deciding, Trip setup also has "We already have a place", which turns deciding off without booking anything through the list.
- Stored with the ideas (kind "place"), so older databases need no change.

### Where are you staying?
A trip setting, also on the Start a trip and copy-a-trip forms: **A rental (house, apartment, condo)** (the default, and every older trip), **A hotel**, or **With friends or family**. (An earlier separate Apartment choice was folded into Rental; a trip saved with it reads as Rental.) It only changes words:
- The place-name box: "House" / "Hotel" / "Staying with" (placeholder "e.g. Aunt Sue's"). On the forms it changes as soon as the choice does.
- "House info" becomes "Hotel info" or "Place info", everywhere it shows (Home, Trip setup, the PIN notes).
- The door code is "Room number" for a hotel. The "Good to know" hint fits the place (parking and breakfast hours for a hotel; house rules and what the hosts asked for friends or family).
- The Money tab for the lodging cost, its payment plan and its payments say "Hotel" or "Place" instead of "House".
Dinner wording no longer mentions a house: "Mostly cooking in" and "Cooking in."

### Splitting costs by: households or people
A trip setting, also on the Start a trip and copy-a-trip forms:
- **Households** (the default, and every older trip): each couple or family pays together. The app says "household" ("Which household are you?", "Our packing", "We'll make it").
- **Person:** everyone pays their own way, like four friends on a weekend. The math is the same; only the words change ("Who are you?", "Pick your name", "My packing", "Just for me", "I'll make it", "Each person pays", "People" in Trip setup). Each person counts as one adult, so the adults and kids questions are skipped: the welcome questionnaire asks only "Any food needs?", the Home card is "About you" without the People row, and there's no "Say who's coming" to-do.
The Start a trip form asks this first, then "Who's going" with one name per household or person.

### How you're eating dinner
A trip setting, also on the Start a trip and copy-a-trip forms, for smaller groups that go to restaurants instead of cooking together:
- **Mostly cooking in** (the default, and every older trip): dinners have makers, as above.
- **Mostly eating out:** every night is a dinner out unless someone switches it to cooking. Each day also gets **Breakfast** and **Lunch**, right under who's arriving or leaving (checkout day included): restaurant, time, Map link, optional reservation or menu link, and who booked it. An unplanned one is a single "Not planned" line with an Add button. During the trip, Home shows today's planned breakfast and lunch under "Eating today", above Tonight (and on checkout day, under Checkout day). Breakfast and lunch are kept on the day's dinner record, so they stay put if the trip's setting changes, and show again if it's switched back to eating out. Groceries leaves the tab bar (Home links to it during the trip: "Picking up snacks or drinks?"), and the grocery card on Home is left out. Wording follows: "so reservations fit everyone" instead of "so the cooks can plan."
- **A mix of both:** nights are cooking unless someone switches them to eating out.
With eating out or a mix, Home's "Paid for something?" card has one-tap names (Uber, Dinner, Drinks, Coffee, Tickets) that fill in what it was and jump to the amount. The questionnaire's ideas step adds "Places to eat count too." Someone who booked a dinner out sees it on Home under "What you signed up for."

### Music
The organizer collects song suggestions (for example with a Google Form), builds the playlists, and shares them shortly before the trip. Many groups use more than one music app.
- **Trip setup → Music:** a song request link, and any number of playlists ("Travel," "Beach," "Chilling at the house," "Party"), each with a Spotify link and an Apple Music link. Links are optional until the playlist is ready to share.
- **Home → Music:** each playlist that has at least one link, with a button per app. The app a device tapped last is listed first. Playlists without links yet are named with "They'll show up here once they're shared." Before and during the trip, a "Suggest songs for the playlists" button opens the song request link.
- (Earlier versions had one playlist link as a button at the top of every screen. A trip that still has only that link shows it as the song request link.)

## Example text in boxes
Empty text boxes show short, generic hints in light gray ("Something to do," "Allergies or diets, if any," "e.g. 4 pm"). Never names, places, dishes or anything that sounds like a particular group.

## Removing things, and Undo
Removing an item, idea, expense or payment takes one tap. A note at the bottom ("Removed “Cooler”") offers Undo for 7 seconds, which puts it back exactly as it was, with its claims and packed checks. "Clear checked items" on Groceries works the same way. Removing a household or a packing category still asks you to tap twice.

## Welcome questionnaire
Opens the first time someone visits a trip on a device (bottom sheet, progress bar, "Finish later"), but not once the trip is over (Trip setup can still open it). Steps:
1. Which household are you?
2. Who's coming: adults, kids, kids' ages, food needs.
3. Getting there: driving, flying, or riding with another household; times (not when riding with someone), note.
4. Make a dinner: pick from nights with no makers, optional meal idea. Left out when every night has makers.
5. Packing, one of:
   - **What can you bring:** tap unclaimed items on Everyone's list.
   - **Bringing anything for the group?:** when Everyone's list is still empty (a new trip), a box to add things you're bringing, each shown below it with an × to undo. They go on Everyone's list already claimed by you, in a category guessed from the name (Fun & games, Kitchen items or House items, the last for anything it doesn't know; on hotel trips, Snacks & drinks or Shared stuff), as long as the trip has that category. A hint under the box gives ideas: Bluetooth speaker, card games, board games, first aid kit, phone chargers, power strip. No tap-to-add suggestions, since what fits depends on the trip and on who's flying.
   - Left out when everything on the list is already claimed.
6. Ideas for things to do: up to three.
7. How do you like to get paid: Venmo, Cash App, PayPal, Zelle, Apple Cash.

The progress dots count only the steps this person will see. Steps are chosen when the questionnaire opens.

Everything saves into the matching screens. A household that finished it isn't asked again.

If someone skips it without picking a household, Home opens with a coral "Start here: Which household are you?" card at the very top (with a short pulse), and the "I'm with" box on Packing is coral too, until they pick.

## Money math (must match exactly)

- An expense's cost is split by shares: household's part = amount × their shares ÷ total shares. Expenses with zero total shares are left out and flagged.
- Balance = paid for the group − their share + payments sent − payments received.
- **Match purchases (default):** for each pair of households A and B, A owes B = (A's share of everything B paid for) − (B's share of everything A paid for) − (payments A sent B) + (payments B sent A). Show only positive results. Each payment traces back to what someone actually bought.
- **Fewest payments:** greedy match of the largest debtor to the largest creditor until everyone is even.
- **"Did you send it?":** after someone taps a Venmo, Cash App or PayPal button (or copies a Zelle or Apple Cash number) and comes back to the app within a few hours, it asks "Did you send $87.50 to Banaz & John?" with "Yes, mark as paid" and "Not yet." Yes records the payment (with Undo). The app can't see inside the pay apps, so nothing is marked paid without a yes. Works on Settle up and the money cards on Home, for trip expenses and house installments.
- **On screen (either way):** one card per household that owes money, headed with its name and total ("pays $117.50 total"), listing each household it pays with that amount, pay buttons and Mark as paid. The viewer's household comes first, then the biggest totals.
- Round to the cent for display. Ignore anything under half a cent.
- **House:** excluded from Who owes who. Each household's house share is split into equal installments (last one takes the rounding remainder). House payments from a household to the booker count toward the earliest unpaid installment first.

### Test cases
1. Airbnb $1,000 paid by Marook, rental car $455 paid by Adurel, both split evenly across 5 households. Adurel sends Marook $109 (his $200 Airbnb share minus Marook's $91 car share). Expected: Adurel and Marook are even with each other. Each of the other three pays Marook $200 and Adurel $91.
2. Same, plus zoo tickets $210 paid by Brory with shares Zelsey 3, Adurel 2, Brory 2, others 0. Expected match-purchases list includes Brory → Adurel $31.00 (Brory's $91 car share minus Adurel's $60 zoo share).
3. House $14,714.71 booked by Ellen & Jason, 6 households, two halves. Each half is $1,226.22 / $1,226.23. One payment of $1,226.22 from Banjo marks Banjo's first half paid.

## Payment links
Opened as plain links with the amount filled in. Verify each format still works before launch:
- Venmo: `https://venmo.com/{username}?txn=pay&amount={0.00}&note={text}`
- Cash App: `https://cash.app/${cashtag}/{0.00}`
- PayPal: `https://paypal.me/{name}/{0.00}`
- Zelle and Apple Cash have no web links: show the phone or email with a Copy button.
- Only build links from handles that match a safe pattern (letters, digits, `_`, `-`). Strip a leading `@` or `$` or a pasted full URL.

## Data (one trip = everything below scoped to that trip)
- trip: name, house name, address, type of trip, where you're staying (rental, hotel or friends), how you're eating dinner (cook, out or mix), splitting costs by (household or person), start, end, music (song request link; playlists, each with a name and optional Spotify and Apple Music links), packing categories (ordered), grocery sections learned from people's fixes (item name → section), house info, edit PIN hash (optional)
- households: name, color, adults, kids, kids' ages, food needs, payment handles, packed (ids of shared items the household has packed)
- dinners: date, makers, meal, drink; eating out (yes/no, blank means the trip's setting decides), restaurant, time, reservation or menu link, booked by; breakfast and lunch out (each: restaurant, time, link, booked by)
- food ideas: no longer used (older trips may still have some; they're kept in backups)
- ideas: title, note, link, suggested by, votes (household ids), day, time
- places to stay (saved with ideas, kind "place"): name, link, total price, area, bedrooms, sleeps, note, added by, votes (household → like or dislike), status (booked, no longer available)
- date options (saved with ideas, kind "dates"): check-in, checkout, added by, answers (household → works, maybe or can't)
- trip settings also: still deciding (yes/no), the booked place
- items: kind (packing, grocery, or personal for a household's own items), owner (personal only), category (packing category; blank otherwise), section (grocery section, only once someone picks one), name, claimed by (list), checked (bought, or packed for personal items)
- travel: household, mode (drive, fly, or ride), riding with (household, when mode is ride), from, arrive date/time, depart date/time, note
- expenses: item, amount, paid by, date, shares map, is house, installments, due dates
- payments: from, to, amount, date, note, is house

Changes from one person should show up for others within a few seconds (realtime or short polling).

## Security and privacy
- Treat everything people type as text, never HTML.
- Links (song request, playlists, ideas) only if they start with `https://`.
- The door code and wifi password are visible to anyone with the trip link. Say so next to those fields. If an edit PIN is on, hide house info until the PIN is entered.
- No analytics, ads or tracking.
- Rate-limit trip creation.

## Out of scope for version 1
Bedroom assignments, receipts and photos, currencies other than USD, push notifications, native apps.

## Lessons from the prototype
- `form.elements.item` is a built-in method, not the field named "item." Read fields with `querySelector('[name=item]')`.
- Don't re-render a screen while someone is typing in a form. Defer updates from other people until they finish.
- Keep the selected sub-tab in its own variable instead of resetting it during render, or the screen jumps back to the first tab.
