# UI-to-Content Font Isolation PoC

Minimal single-file PoC ([`index.html`](index.html)) demonstrating why injecting browser or extension UI fonts into an untrusted page's `document` leaks across strict CSP, permissive CSP, zero-JS `CSP-Report-Only`, and local font bundling.

## Why CSP Tightening or Local Bundling Does Not Fix It

| Scenario | Observable Signal | JS Needed? |
| :--- | :--- | :---: |
| **Strict CSP** (`font-src 'none'`) | `securitypolicyviolation` + `POST /csp-report` (`blocked-uri`) | **No** (`report-uri` fires with JS off) |
| **Permissive CSP** | `document.fonts` + `PerformanceResourceTiming` asset URL | Yes |
| **Local font bundle** (no CDN) | `document.fonts` enumeration + Canvas/DOM `measureText()` width delta | Yes |
| **Shared `FontFaceSet` (reverse)** | Colliding page `@font-face` overrides the injected font via CSS cascade | No (CSS) |

**Fix**: Stop placing browser/extension UI resources in the host page's `document`. Render overlays in an **isolated `<iframe>`** (separate `Document` and `FontFaceSet`) or a **browser-side native surface**.

---

## Audit Summary (`15` Products, Clean Local Page, Zero Clicks)

### Browsers (`7` Browsers Across Blink, Gecko, and WebKit)

| Browser | Engine | `document.fonts` | Strict CSP / Zero-JS Report | Shadow-Only `@font-face` | Isolated `<iframe>` Leak |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Perplexity Comet `158.0.8127.331`** *(active)* | Blink | **`1` (`FKGroteskNeue`)** | **Triggered (incl. Zero-JS)** | `false` | `false` |
| **Google Chrome `155.0.8059.85`** | Blink | `0` | `0` / `0` | `false` | `false` |
| **Brave `158.1.100.62`** | Blink | `0` | `0` / `0` | `false` | `false` |
| **Mozilla Firefox `162.0`** | Gecko | `0` | `0` / `0` | `false` | `false` |
| **LibreWolf `161.0`** | Gecko | `0` | `0` / `0` | `false` | `false` |
| **Apple Safari `27.2`** | WebKit | `0` | `0` / `0` | **`true`** | `false` |
| **DuckDuckGo `1.219.0`** | WebKit | `0` | `0` / `0` | **`true`** | `false` |

- **Comet `158`**: injects `FKGroteskNeue` (`unloaded`, `initiatorType: "css"`) into top-level documents; loading exposes `https://frontend-cdn.perplexity.ai/_agi_assets/fonts/FKGroteskNeue.woff2` and shifts Canvas `measureText()` by **`-94.96 px`**; a zero-`<script>` page with `Content-Security-Policy-Report-Only: font-src 'none'; report-uri /csp-report` passively `POST`s that CDN URL to the server; a colliding page `@font-face` overrides Comet's font (`916.49 → 1008.16 px`).
- **3-engine behavior**: Blink and Gecko ignore `@font-face` scoped inside Closed Shadow DOM (`false`), while WebKit honors it (`true`). Across all three engines, Closed Shadow DOM still inherits host `document.fonts`, whereas an isolated `<iframe>` yields `0` leakage.

### Popular Chrome MV3 Extensions (`8` Audited, Baseline `0/0`)

| Extension (Version & Store ID) | `document.fonts` | Local Canvas Width Delta | Host DOM / CSS / Attributes |
| :--- | :---: | :--- | :--- |
| **Sider `v5.35.11`** (`difoiogjjojoaoomphldepapgpbgkhkb`) | **`34` (`18` families)** | `D-DINExpFull` `-145.45 px`, `Noto Sans` `-116.27 px`, `Poppins` `-55.55 px` (+ `12` `KaTeX_*`) | `<CHATGPT-SIDEBAR>` (open shadow) |
| **Grammarly `v14.1356.0`** (`kbfnbcaeplbcioakkpcpgfkobkghlhen`) | **`20` (`3` families)** | `Super Sans VF` `-122.43 px`, `Inter` / `Inter var` `-85.50 px` | `<GRAMMARLY-DESKTOP-INTEGRATION>` + `body[data-new-gr-c-s-check-loaded="14.1356.0"]` |
| **Monica `v9.0.24`** (`ofpnmcalabcbjgholdjcjblkibolbppb`) | `0` | — | `<style#monica-reading-highlight-style>`, `2× #monica-content-root`, `body[monica-version="9.0.24"]` |
| **HARPA AI `v19.9.1`** (`eanggfilgoajaocelnaflolkadkeghjp`) | `0` | — | `chrome-extension://.../nj.css` (60 rules), `<__HRP__>` |
| **DeepL `v1.111.0`** (`cofdbpoegempjloogbagkncekinflcnj`) | `0` | — | `<DEEPL-INPUT-CONTROLLER>` (open shadow) |
| **Merlin AI `v8.4.6`** (`camppjleccjaphfdbohjdohecfnoikec`) | `0` | — | `<MERLIN-FLOATING-CTA>` (open shadow) |
| **Bitwarden `v2026.11.1`** (`nngceckbapebfimnlniiiahkandclblb`) | `0` | — | Clean on load |
| **Immersive Translate `v1.36.4`** (`bpoadfkcbjbfhfodiogcnhhhpibjhbnh`) | `0` | — | Clean on load |

Both **Sider (`34` fonts)** and **Grammarly (`20` fonts)** bundle fonts locally (`0` CDN requests, `0` CSP violations under `font-src 'none'`), yet remain detectable via `document.fonts` and Canvas width deltas (`-39 px` to `-145 px`).

---

## Usage

- **Interactive page**: Open [`index.html`](index.html) directly in any browser (or via static hosting / GitHub Pages).
- **DevTools Console**: Paste [`probe.js`](probe.js) directly into DevTools Console on any page.
- **Zero-JS passive server detection**: Serve any page referencing the font family with:

```http
Content-Security-Policy-Report-Only: font-src 'none'; report-uri /csp-report
```

## License

MIT
