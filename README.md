![Auto Reject Cookies banner](assets/readme/banner.png)

# Auto Reject Cookies

![Language: JavaScript](https://img.shields.io/badge/Language-JavaScript-8A3B12?style=flat-square) ![Platform: Chrome 119+](https://img.shields.io/badge/Platform-Chrome_119+-8A3B12?style=flat-square) ![Version: 2.2.0](https://img.shields.io/badge/Version-2.2.0-8A3B12?style=flat-square) ![Status: Active](https://img.shields.io/badge/Status-Active-8A3B12?style=flat-square)

A browser extension that declines optional cookies automatically. It recognises common consent banners, selects the genuine "reject" option and leaves the banner untouched whenever the correct choice is uncertain.

[Full reference](docs/REFERENCE.md) · [Provider research](docs/RESEARCH.md) · [Coverage notes](docs/COVERAGE-2.2.md)

## Overview

Many websites make accepting cookies easier than refusing them. This extension makes the privacy-friendly choice without requiring a decision on every site.

Its guiding principle is caution. The extension never clicks "Accept", never treats a close button as a refusal and never hides a banner to create the impression that it was rejected. If no clear refusal is available, the decision remains with the user.

## Features

- **48 provider adapters** for consent platforms including OneTrust, Cookiebot, Didomi, Usercentrics, Shopify and Google.
- **49 languages** for custom banners, matched by exact phrase.
- **Preference handling:** when no direct refusal exists, the extension opens the settings, turns off recognised optional categories and saves the result.
- **Broad page support,** including embedded frames, shadow DOM and banners that appear late.
- **User control** through a global switch and a switch for each site.
- **Private by design:** all rules are included in the extension. No browsing history or page content is stored or transmitted.

## Screenshots

| Before | After |
| --- | --- |
| ![Test page with a cookie banner](assets/readme/before.png) | ![The same page after the extension rejected the banner](assets/readme/after.png) |

The extension window in version 2.1.0, before the 2.2.0 redesign:

<img src="assets/readme/popup.png" alt="Extension window with two switches and two attempt counters" width="300">

*The page shown is a local test page with the extension installed.*

## How it works

```mermaid
flowchart TD
    A[Page loads or changes] --> B{Enabled on this site?}
    B -->|No| Z[Do nothing]
    B -->|Yes| C{Visible consent banner?}
    C -->|No| A
    C -->|Yes| D{Clear reject button?}
    D -->|Yes| E[Click reject]
    D -->|No| F{Settings button?}
    F -->|No| Y[Leave the banner for the user]
    F -->|Yes| G[Open the settings]
    G --> H{Every option understood?}
    H -->|No| Y
    H -->|Yes| I[Turn off optional categories]
    I --> J[Save]
    E --> K[Count one attempt]
    J --> K
```

## Code walkthrough

```mermaid
flowchart LR
    R[consent-rules.js<br/>providers and phrases] --> C[content.js<br/>runs in every page]
    C -->|is this site enabled?| B[background.js]
    C -->|rejection attempt| B
    B <--> S[(Browser storage)]
    P[popup.js] <--> S
    S -->|settings changed| C
```

| File | Responsibility |
| --- | --- |
| `consent-rules.js` | Provider selectors and the multilingual phrase list |
| `content.js` | Finds banners and performs the safest available action |
| `background.js` | Supplies settings, counts attempts and updates the badge |
| `popup.html`, `popup.js` | Provide the switches and statistics |
| `manifest.json` | Declares permissions and where the scripts run |
| `scripts/`, `tests/` | Validation, packaging and automated tests |

**Each provider is described as data.** Supporting another platform means adding a rule, not changing the engine:

```javascript
{
  id: 'cookiebot',
  roots:  ['#CybotCookiebotDialog'],
  reject: ['#CybotCookiebotDialogBodyButtonDecline', /* ... */],
  manage: ['#CybotCookiebotDialogBodyEdgeMoreDetailsLink'],
  save:   ['#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowallSelection']
}
```

**Contradictory labels are ignored.** A button can have visible text, an accessibility label and a tooltip. The extension classifies all of them and acts only when they agree:

```javascript
const kinds = new Set(names(el).map(rules.classifyLabel).filter(Boolean));
const result = kinds.size === 1 ? [...kinds][0] : null;
```

**Context matters.** The word "cookie" alone is not sufficient. A container must also resemble a consent banner and use consent-related language, so a bakery's promotional window is not mistaken for one.

**Performance is controlled.** A `MutationObserver` reports page changes, scans are at least 250 milliseconds apart, and scanning pauses in hidden tabs.

**Counts are protected from conflicts.** Several frames can report at the same moment. `background.js` places updates in a queue so that none are lost.

## Getting started

### Requirements

- Chrome 119 or later, or a compatible Chromium browser
- Node.js 22 or later, for development only

### Installation

1. Download or clone the repository into a permanent folder.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Select **Load unpacked** and choose the folder that contains `manifest.json`.
4. Reload any websites that were already open.

### Permissions

| Permission | Purpose |
| --- | --- |
| `storage` | Save settings and attempt counts |
| `tabs` | Identify the current site and update the badge |
| Access to websites | Find and operate consent controls |

## Testing

```bash
npm ci
npx playwright install chromium
npm run check
npm test
```

The suite contains 158 tests. Most load the real extension in an isolated browser and use local pages that include decoy buttons, hidden controls, embedded frames and several languages. `npm run package` creates a ZIP file for distribution, and GitHub Actions runs the same checks on every push.

## Limitations

- **No extension can handle every banner.** Websites change, and some offer no free way to refuse.
- **An attempt is not proof.** The counter records actions taken. It cannot confirm that a website stopped tracking.
- **Existing cookies are not deleted** and network requests are not blocked.
- **Firefox and Safari are not supported.**

The [full reference](docs/REFERENCE.md) explains these boundaries in detail.

## Credits and licence

Created by Ibrahim Amro. Provider names belong to their respective owners and are used for identification only. This repository does not currently include an open-source licence.

## More projects

| Project | Summary | Technology |
| --- | --- | --- |
| [ArduLab 3D](https://ia582.brighton.domains/ardulab/) (live site) | Virtual Arduino laboratory that runs in the browser | JavaScript, three.js |
| [Observatory](https://github.com/Ibrahim-Amro/Observatory-Browser-Privacy-Lab) | Interactive lesson on what websites can observe | JavaScript, PHP |
| [Pre-Shipment](https://github.com/Ibrahim-Amro/pre-shipment-prototype) | Workspace for user acceptance testing | JavaScript, Node.js |
| [Auto Reject Cookies](https://github.com/Ibrahim-Amro/Additional-Cookies-Auto-Reject) | Browser extension that declines optional cookies | JavaScript |
| [Contactless ATM Simulator](https://github.com/Ibrahim-Amro/Contactless_ATM_Simulator_Group_project) | Desktop ATM with NFC card sign-in | Java, JavaFX, MySQL |
| [NFC Card Reader](https://github.com/Ibrahim-Amro/APK_NFC_Reader) | Android companion app for the ATM | Java, Android |
| [AI Gmail](https://github.com/Ibrahim-Amro/AI-Integrated-in-Gmail-Pfizer-Hackathon-2026) | Inbox triage and follow-up dashboard | Python, Streamlit |
| [Driving Test Slot Checker](https://github.com/Ibrahim-Amro/UK-Driving-Test-Finder) | Archived study in browser automation | JavaScript |
| [Employee Time Tracker](https://github.com/Ibrahim-Amro/Hours-counting-Sample) | Clock-in application with printed receipts | Python, Tkinter |
| [Store Inventory](https://github.com/Ibrahim-Amro/Store-Inventory) | Stock management application | Java, JavaFX, MySQL |

---

**Ibrahim Amro** · BSc (Hons) Computer Science with Artificial Intelligence, University of Brighton · [GitHub](https://github.com/Ibrahim-Amro) · [LinkedIn](https://www.linkedin.com/in/ibrahimamro/)
