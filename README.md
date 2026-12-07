# BD Govt Job Form Filler

A Chrome Extension (Manifest V3) for saving multiple applicant profiles (`user-1`, `user-2`, etc.), importing/exporting profile data as JSON, and autofilling **Teletalk job application forms** in one click.

> **Scope Notice:** This extension is made for **Teletalk job circulars only** (`*.teletalk.com.bd`). It is designed specifically around Teletalk's application form structure, cascading dropdowns, conditional sections, and field behavior.

## Features

- **Multiple Named Profiles:** Create, rename, duplicate, and delete applicant profiles (`user-1`, `user-2`, or custom names) stored locally via `chrome.storage.local`.
- **One-Click Form Filling:** Select a profile in the popup, Side Panel, or Profile Manager (or press `Alt+Shift+F`) and click **Fill Form Now**.
- **Teletalk Cascading & Conditional Support:**
  - Multi-pass autofill handles cascading selects (District -> Upazila/P.S., SSC/HSC/Graduation Exam -> Group/Subject).
  - Automatically toggles `Yes`/`No` selectors for National ID (`nid`), Birth Registration (`breg`), and Passport (`passport`) before filling their number fields.
  - Automatically checks `If Applicable` section toggles (`ssc`, `hsc`, `graduation`, `masters`, `job experiences`) when the selected profile contains data for those sections.
  - Defers `Same as Present Address` until Present District and Present Upazila settle.
- **Job Experiences & Skills:** Supports `Employed on`, `Organization`, `Designation/Post`, `Office Address`, `Length of Service` dates, `Currently Working`, `Job Description` (up to 300 characters), and `Computer Operating Skills`.
- **Page Scanner & Custom Overrides:** Scan a Teletalk form tab to capture circular-specific fields and dropdown options into `customFields` without overwriting standard fields.
- **JSON Import & Export:** Export a single profile or all profiles to `.json`, and import with `Merge by name`, `Add as new copies`, or `Replace all` modes.
- **Manual Safety Controls:** Explicitly skips CAPTCHA/verification code fields, declaration/agreement checkboxes, hidden/disabled/readonly fields, file inputs, and never auto-submits forms.

## Installation (Load Unpacked in Chrome)

1. Clone or download this repository.
2. Open `chrome://extensions` in Google Chrome.
3. Enable **Developer mode** (top-right).
4. Click **Load unpacked** and select this repository folder.

## Usage

1. Click the **BD Govt Job Form Filler** icon in Chrome's toolbar.
2. Open **Manager** or **Side Panel** to fill in applicant details for `user-1` (or click **+ New** to add `user-2`, etc.).
3. Open a Teletalk job application form (`*.teletalk.com.bd`), select your profile, and click **Fill Form Now**.
4. Enter the Verification Code (CAPTCHA), upload photo/signature if required, review the filled form, check the declaration, and submit manually.

## Project Structure

- `manifest.json` — Chrome Extension Manifest V3 configuration
- `background.js` — Service worker for profile initialization and `Alt+Shift+F` command
- `popup.html` / `popup.js` — Toolbar popup for quick profile selection, fill, capture, and export/import
- `manager.html` / `manager.js` — Full profile manager & Chrome Side Panel editor
- `src/standard-fields.js` — Standard applicant field catalog and fallback rules
- `src/profile-store.js` — Storage, CRUD, JSON import/export, and page capture logic
- `src/form-engine.js` — Multi-pass DOM scanner and autofill engine
- `src/tab-bridge.js` — `chrome.tabs` and `chrome.scripting` helpers
- `tests/extension.test.js` — Node.js automated test suite

## Running Tests

Requires Node.js (tested on Node v26+):

```bash
node --test tests/extension.test.js
```
