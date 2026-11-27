# 🕶️ TapeGlass — Real-Time Exchange Tape, Paper-Execution & Telegram Trade HUD for Even G2

> Built with **`@evenrealities/even_hub_sdk@0.0.16`** & **`@evenrealities/evenhub-cli@0.2.0`** for **Heads Up: Even Realities Hackathon (2026)** — **Track `03 · Exchanges & Stocks`** + **`Best Telegram Integration`**.

**TapeGlass** turns **Even Realities G2** (`576 × 288` monochrome green micro-OLED) into a glanceable, hands-free trading tape, paper-execution, and wallet-management HUD powered by live public **Binance** market data and optional **Telegram** trade-card mirroring.

---

## Key Features Built for Even G2

1. **Glanceable `576 × 288` Live Exchange Tape (`ListContainerProperty` + `TextContainerProperty`):**
   - Pulls real-time tickers and 1-hour candlesticks from **Binance Public REST API** (`BTCUSDT`, `ETHUSDT`, `SOLUSDT`, `TONUSDT`, `BNBUSDT`) with zero API keys required and graceful offline fallback.
   - Flicker-free header updates via `textContainerUpgrade` showing live Total Equity, PnL, and feed status.
2. **Real 4-Bit Monochrome Sparkline Chart (`ImageContainerProperty` + `updateImageRawData`):**
   - Renders a custom `220 × 104` 4-bit greyscale price curve with dotted entry-price baseline, shaded area gradient, and bright terminal price dot tuned specifically for G2's 16-level green micro-OLED.
3. **1-Tap Paper Execution & Spot ↔ Margin Transfers (`Read & Write`):**
   - Full **R1 Ring / G2 Temple** navigation (`SCROLL_TOP_EVENT`, `SCROLL_BOTTOM_EVENT`, `CLICK_EVENT`, `DOUBLE_CLICK_EVENT`, `LONG_PRESS_EVENT`) plus **SDK 0.0.14+ Contextual Menu (`MenuContainerProperty`)**.
   - Every write action stages an explicit **`YES / NO` Confirmation Screen** on the glasses — e.g. `MOVE $500 SPOT -> MARGIN?`, `BUY $500 SOL (PAPER)?`, `TAKE PROFIT 50% BTC?`, `ARM +2% PRICE ALERT?` — before updating the paper ledger.
   - Proper QA-compliant root exit dialog via `shutDownPageContainer(1)`.
4. **Hands-Free Voice Commands (`audioControl` G2 4-Mic PCM + Command Parser):**
   - Long-press or select `"Voice Trade Command"` to open the G2 4-mic PCM stream (`AudioInputSource.Glasses` with `Phone` fallback) and parse short phrases (*"Move $500 from spot to margin"*, *"Buy $500 SOL"*, *"Send PnL digest to Telegram"*) straight into 1-tap `YES / NO` confirmations.
5. **Telegram Trade Card & Alert Mirror (`https://api.telegram.org`):**
   - Dispatch formatted Markdown execution & PnL cards directly to your Telegram chat/channel using your own locally stored Bot Token & Chat ID (zero secrets committed in this repo!).

---

## Safety & Disclosure

- **100% Paper Trading / Read-Only Live Data:** Uses only public read-only Binance market endpoints (`api.binance.com/api/v3/ticker/24hr`, `/klines`). Holds **no user funds**, executes **no real orders**, and commits **zero API keys or secrets**.
- **Built 100% from scratch between Nov 27–29, 2026** specifically for **Heads Up: Even Realities Hackathon**.

---

## Local Setup, Verification & `.ehpk` Packaging

```bash
npm install
npm run verify      # Strict TypeScript check + unit tests + production Vite build
npm run pack:ehpk   # Produces packaged tapeglass.ehpk (--sdk-ver 0.0.16)
npm run dev         # Run companion + Even G2 simulator mirror locally
```

To test in the official Even Hub Simulator:
```bash
npm install -g @evenrealities/evenhub-simulator
evenhub-simulator tapeglass.ehpk
```
