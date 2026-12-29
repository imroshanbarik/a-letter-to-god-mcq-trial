# A Letter to God — Class 10 English MCQ Trial Site

A fast, mobile-first, zero-build chapter MCQ test website built for **GitHub Pages**, created for **Roshan Barik (@roshanbarik)**.

Designed as a **reusable template** so you can maintain completely separate GitHub Pages sites/repositories for **English** and **Odia** chapters while collecting every student's result into **Google Sheets**.

## Features

1. **Student Details Form** — Collects Student Name, School Name, and District Name (dropdown of all 30 Odisha districts), remembered on the student's device for future chapters.
2. **YouTube Subscribe Request** — Friendly prompt with direct link (`https://www.youtube.com/@roshanbarik?sub_confirmation=1`) before the exam starts.
3. **Interactive 4-Option MCQ Exam** — 30 verified MCQs matching your YouTube video (`https://youtu.be/5lMTF25lJTM`), countdown timer, question navigator palette, mark-for-review flag, keyboard shortcuts, and automatic draft recovery on refresh.
4. **Instant Scorecard & Print / PDF** — Animated score ring, Odisha board-style grade (`A1`–`F`), WhatsApp share button, downloadable UTF-8 CSV copy, and a clean A4 `@media print` scorecard with a QR code pointing to the chapter video.
5. **Direct Chapter Video Solution** — Thumbnail card and button linking straight to the chapter's YouTube explanation video, followed by a filterable Answer Key with explanations.
6. **Automatic Google Sheets Result Collection** — Sends every attempt automatically via a free Google Apps Script Web App (`google-apps-script/Code.gs`).

---

## Step 1 — Connect Google Sheets (2 Minutes, One-Time Setup)

You only need to do this **once** — the exact same Web App URL works for **all** your English and Odia chapter sites (each chapter automatically creates its own tab inside your Google Sheet!).

1. Open [Google Sheets](https://sheets.new) and name it **`Class 10 MCQ Results`**.
2. Click **Extensions → Apps Script**.
3. Delete any default code and paste the entire contents of [`google-apps-script/Code.gs`](google-apps-script/Code.gs).
4. Click **Save** (`Ctrl+S`).
5. Click **Deploy → New deployment**.
6. Click the gear icon next to *Select type* → choose **Web app**.
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
7. Click **Deploy → Authorize access** and approve with your Google account.
8. Copy the **Web app URL** (it ends with `/exec`).
9. Open [`config.js`](config.js) in this repo, paste that URL into `SHEETS_WEB_APP_URL`:
   ```js
   SHEETS_WEB_APP_URL: "https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec",
   ```
10. Commit and push to `main`. GitHub Pages updates automatically within ~30 seconds!

### Optional Daily Email Summary
Inside `Code.gs`, there is a `sendDailySummary()` function. To receive one clean daily email instead of hitting Gmail's per-day limits:
- In Apps Script, open **Triggers** (clock icon on the left) → **Add Trigger** → choose `sendDailySummary` → **Time-driven** → **Day timer**.

---

## Step 2 — Reuse for Another Chapter (English or Odia)

Because this site has **no build step**, creating another chapter site takes under 2 minutes:

1. Duplicate/fork this repo (e.g., `english-all-things-bright-mcq` or `odia-bande-utkala-janani-mcq`).
2. Update [`config.js`](config.js) (`SUBJECT`, `CHAPTER_TITLE`, `SHEET_TAB_NAME`, `YOUTUBE_VIDEO_ID`, `YOUTUBE_VIDEO_URL`, `STORAGE_KEY_DRAFT`, `STORAGE_KEY_HISTORY`, and keep your same `SHEETS_WEB_APP_URL`).
3. Replace the array inside [`questions.js`](questions.js) with that chapter's 4-option MCQs.
   - Odia Unicode script renders cleanly out of the box using the included **Noto Sans Odia** font!
4. Enable **Settings → Pages → Deploy from a branch → `main` / `(root)`**.

---

## Project Files

| File | Purpose |
| --- | --- |
| [`index.html`](index.html) | Responsive 4-step UI (Details → Channel → Exam → Result) |
| [`styles.css`](styles.css) | Editorial design system + Noto Sans Odia + A4 print stylesheet |
| [`config.js`](config.js) | Single config file for chapter details, YouTube links & Sheets URL |
| [`questions.js`](questions.js) | 30 verified MCQs + teacher explanations for *A Letter to God* |
| [`app.js`](app.js) | Exam engine, timer, draft save, Google Sheets sync & review filters |
| [`google-apps-script/Code.gs`](google-apps-script/Code.gs) | Google Sheets Web App collector + optional daily summary email |

---

## Links

- **YouTube Channel:** [@roshanbarik](https://www.youtube.com/@roshanbarik?sub_confirmation=1)
- **Chapter Video:** [A Letter to God — 30 MCQs with Answers & Explanation](https://youtu.be/5lMTF25lJTM)
- **Source English Quiz Bank:** [imroshanbarik/english10-roshan](https://github.com/imroshanbarik/english10-roshan)
