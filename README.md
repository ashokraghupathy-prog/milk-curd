# Milk & Curd

A small iPhone app for your daily milk and curd order. It prepares a WhatsApp message (you tap Send) and works out the monthly bill. Your data stays on your phone.

## 1. Put it online (free, one time)

An iPhone can only install the app from a secure (`https`) web address. GitHub Pages is a free way to get one. Only the app's code goes online. Your orders, prices and supplier number are never uploaded.

Note that on a free GitHub account, the code and the web address are public.

1. On your Mac, go to https://github.com and sign up or sign in.
2. Click **+** (top right), then **New repository**.
3. Name it `milk-curd`, choose **Public**, and click **Create repository**.
4. Click the link **uploading an existing file**.
5. In Finder, open `Downloads/milk-curd-app`. Select everything inside it, including the `icons` folder, and drag it onto the GitHub page. Drag the contents, not the outer folder.
6. Click **Commit changes**.
7. Open **Settings**, then **Pages**. Under **Branch**, choose `main` and `/ (root)`, then **Save**.
8. Wait a few minutes. The Pages screen then shows your address, like `https://YOURNAME.github.io/milk-curd/`.

## 2. Install on your iPhone

1. Open the address in **Safari**.
2. Tap the **Share** button (you may need to tap **•••** first).
3. Scroll down and tap **Add to Home Screen**, then **Add**. If you see **Open as Web App**, leave it on.
4. Open **Milk & Curd** from the Home Screen and enter your details.

Always use the Home Screen icon. It keeps its data separately from Safari.

## 3. Daily reminder

The app cannot remind you by itself. Use the Reminders app:

1. Open **Reminders** and add a new reminder, "Order milk".
2. Tap the **i** (details) button.
3. Turn on **Date** and **Time**, and pick your time.
4. Set **Repeat** to **Daily**.

## Using the app

| You want to | Do this |
|---|---|
| Order | **Today** tab, choose Today or Tomorrow, **Order on WhatsApp**, **Continue to WhatsApp**, then Send |
| Add curd | Tap **+ Add curd** before ordering |
| Change or cancel | Use the same screen; a new message is prepared |
| You did not send the message | Tap **Didn't send – remove** |
| Fix an earlier day | **Month** tab, tap the date |
| Record money paid | **Month** tab, **Record payment** or **Mark fully paid** |
| Share the bill | **Month** tab, **Share bill** |

Notes:
- The app cannot tell whether you pressed Send in WhatsApp.
- A day with no order costs nothing.
- A payment counts toward the month you are viewing when you record it.

## Backup

**Settings → Back up data**, then **Save to Files** (iCloud Drive is a good place). Do this monthly. Deleting the Home Screen icon or clearing website data can erase your records. To get them back, use **Restore from a backup**.

## Updating the app later

Change `VERSION` in `sw.js` (for example to `milk-curd-v2`), then upload the changed files to GitHub again. Close and reopen the app, possibly twice. Your saved data is kept.

## Checking the billing rules

Open `tests.html` in a browser. It should say all tests passed.
