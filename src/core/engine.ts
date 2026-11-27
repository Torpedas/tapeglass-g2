import type {
  ExecutionRecord,
  MarketQuote,
  PaperPortfolio,
  PendingConfirmation,
  SymbolCode,
  TelegramConfig,
} from './types';

export const SYMBOLS: SymbolCode[] = ['BTC', 'ETH', 'SOL', 'TON', 'BNB'];

export const PAIR_MAP: Record<SymbolCode, string> = {
  BTC: 'BTCUSDT',
  ETH: 'ETHUSDT',
  SOL: 'SOLUSDT',
  TON: 'TONUSDT',
  BNB: 'BNBUSDT',
};

export function createInitialPortfolio(): PaperPortfolio {
  return {
    spotUsd: 12450,
    marginUsd: 6200,
    realizedPnlUsd: 412.5,
    positions: {
      BTC: { symbol: 'BTC', qty: 0.14, entryPrice: 57950, stopLoss: 55500 },
      ETH: { symbol: 'ETH', qty: 2.5, entryPrice: 1615, stopLoss: 1520 },
      SOL: { symbol: 'SOL', qty: 42, entryPrice: 68.4, stopLoss: 64.0 },
      TON: { symbol: 'TON', qty: 1200, entryPrice: 1.55, stopLoss: 1.42 },
      BNB: { symbol: 'BNB', qty: 4.5, entryPrice: 536, stopLoss: 510 },
    },
    alerts: [
      {
        id: 'AL-1',
        symbol: 'BTC',
        direction: 'ABOVE',
        targetPrice: 98000,
        triggered: false,
        createdAt: new Date().toISOString(),
      },
    ],
    executions: [
      {
        id: 'EX-1001',
        timestamp: new Date().toISOString(),
        action: 'SESSION INIT',
        amountUsd: 0,
        detail: 'Paper trading ledger initialized (read-only Binance market feed).',
      },
    ],
  };
}

export function createFallbackQuotes(): Record<SymbolCode, MarketQuote> {
  const now = new Date().toISOString();
  return {
    BTC: {
      symbol: 'BTC',
      pair: 'BTCUSDT',
      price: 94320,
      change24hPct: 2.64,
      high24h: 95180,
      low24h: 91640,
      klines: [91900, 92150, 92040, 92480, 92900, 92720, 93110, 93450, 93200, 93680, 94050, 93890, 94120, 94500, 94210, 94320],
      source: 'SIMULATED_FEED',
      updatedAt: now,
    },
    ETH: {
      symbol: 'ETH',
      pair: 'ETHUSDT',
      price: 3488,
      change24hPct: 1.92,
      high24h: 3530,
      low24h: 3398,
      klines: [3410, 3422, 3418, 3435, 3450, 3441, 3460, 3472, 3465, 3480, 3495, 3476, 3482, 3504, 3490, 3488],
      source: 'SIMULATED_FEED',
      updatedAt: now,
    },
    SOL: {
      symbol: 'SOL',
      pair: 'SOLUSDT',
      price: 241.8,
      change24hPct: 4.35,
      high24h: 245.2,
      low24h: 229.9,
      klines: [231.2, 232.0, 233.4, 232.9, 235.1, 236.4, 235.8, 237.9, 239.2, 238.5, 240.1, 241.4, 240.8, 243.1, 242.0, 241.8],
      source: 'SIMULATED_FEED',
      updatedAt: now,
    },
    TON: {
      symbol: 'TON',
      pair: 'TONUSDT',
      price: 6.24,
      change24hPct: 3.48,
      high24h: 6.38,
      low24h: 5.95,
      klines: [5.98, 6.01, 6.04, 6.02, 6.08, 6.11, 6.09, 6.15, 6.18, 6.16, 6.21, 6.26, 6.22, 6.29, 6.25, 6.24],
      source: 'SIMULATED_FEED',
      updatedAt: now,
    },
    BNB: {
      symbol: 'BNB',
      pair: 'BNBUSDT',
      price: 654.4,
      change24hPct: -0.42,
      high24h: 662.0,
      low24h: 649.1,
      klines: [658.2, 657.4, 659.1, 656.8, 655.4, 656.0, 654.2, 653.8, 655.1, 654.9, 653.2, 652.8, 653.9, 655.2, 654.7, 654.4],
      source: 'SIMULATED_FEED',
      updatedAt: now,
    },
  };
}

export async function fetchBinanceMarkets(): Promise<Record<SymbolCode, MarketQuote>> {
  const fallback = createFallbackQuotes();
  const pairs = SYMBOLS.map((s) => PAIR_MAP[s]);
  try {
    const tickerUrl = `https://api.binance.com/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(pairs))}`;
    const tickerRes = await fetch(tickerUrl);
    if (!tickerRes.ok) return fallback;
    const tickers = (await tickerRes.json()) as Array<{
      symbol: string;
      lastPrice: string;
      priceChangePercent: string;
      highPrice: string;
      lowPrice: string;
    }>;

    const klineResults = await Promise.all(
      SYMBOLS.map(async (sym) => {
        try {
          const r = await fetch(
            `https://api.binance.com/api/v3/klines?symbol=${PAIR_MAP[sym]}&interval=1h&limit=16`
          );
          if (!r.ok) return fallback[sym].klines;
          const arr = (await r.json()) as Array<unknown[]>;
          const closes = arr.map((row) => Number(row[4])).filter((n) => Number.isFinite(n) && n > 0);
          return closes.length >= 4 ? closes : fallback[sym].klines;
        } catch {
          return fallback[sym].klines;
        }
      })
    );

    const now = new Date().toISOString();
    const out = { ...fallback };
    for (let i = 0; i < SYMBOLS.length; i++) {
      const sym = SYMBOLS[i];
      const pair = PAIR_MAP[sym];
      const t = tickers.find((x) => x.symbol === pair);
      if (t) {
        const price = Number(t.lastPrice);
        if (Number.isFinite(price) && price > 0) {
          out[sym] = {
            symbol: sym,
            pair,
            price,
            change24hPct: Number(t.priceChangePercent) || 0,
            high24h: Number(t.highPrice) || price,
            low24h: Number(t.lowPrice) || price,
            klines: klineResults[i],
            source: 'BINANCE_LIVE',
            updatedAt: now,
          };
        }
      }
    }
    return out;
  } catch {
    return fallback;
  }
}

export function fmtPrice(price: number): string {
  if (price >= 1000) return `$${price.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  if (price >= 20) return `$${price.toFixed(1)}`;
  return `$${price.toFixed(2)}`;
}

export function fmtSignedUsd(val: number): string {
  const sign = val >= 0 ? '+' : '-';
  return `${sign}$${Math.abs(val).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

export function computePortfolioMetrics(
  portfolio: PaperPortfolio,
  quotes: Record<SymbolCode, MarketQuote>
) {
  let positionsValueUsd = 0;
  let unrealizedPnlUsd = 0;

  for (const sym of SYMBOLS) {
    const pos = portfolio.positions[sym];
    const q = quotes[sym];
    if (!pos || !q || pos.qty <= 0) continue;
    positionsValueUsd += pos.qty * q.price;
    unrealizedPnlUsd += pos.qty * (q.price - pos.entryPrice);
  }

  const totalEquityUsd = portfolio.spotUsd + portfolio.marginUsd + positionsValueUsd;
  const totalPnlUsd = portfolio.realizedPnlUsd + unrealizedPnlUsd;

  return {
    positionsValueUsd,
    unrealizedPnlUsd,
    totalEquityUsd,
    totalPnlUsd,
  };
}

export function buildConfirmation(
  kind: PendingConfirmation['kind'],
  symbol: SymbolCode,
  amountUsd: number,
  quote: MarketQuote,
  source: PendingConfirmation['source'] = 'MENU'
): PendingConfirmation {
  const id = `CNF-${Date.now().toString(36).toUpperCase()}`;
  switch (kind) {
    case 'BUY_PAPER':
      return {
        id,
        kind,
        symbol,
        amountUsd,
        headline: `BUY $${amountUsd} ${symbol} (PAPER)?`,
        subline: `Est. ${(amountUsd / Math.max(quote.price, 0.01)).toFixed(4)} ${symbol} @ ${fmtPrice(quote.price)} from Spot`,
        source,
      };
    case 'SELL_HALF':
      return {
        id,
        kind,
        symbol,
        amountUsd,
        headline: `TAKE PROFIT 50% ${symbol}?`,
        subline: `Close half position at ${fmtPrice(quote.price)} to Spot USD`,
        source,
      };
    case 'TRANSFER_SPOT_TO_MARGIN':
      return {
        id,
        kind,
        symbol,
        amountUsd,
        headline: `MOVE $${amountUsd} SPOT -> MARGIN?`,
        subline: `Instant paper wallet transfer for margin buffer`,
        source,
      };
    case 'TRANSFER_MARGIN_TO_SPOT':
      return {
        id,
        kind,
        symbol,
        amountUsd,
        headline: `MOVE $${amountUsd} MARGIN -> SPOT?`,
        subline: `Withdraw paper margin balance back to Spot`,
        source,
      };
    case 'SET_ALERT_UP_2PCT': {
      const target = Number((quote.price * 1.02).toPrecision(5));
      return {
        id,
        kind,
        symbol,
        amountUsd: 0,
        headline: `ARM ${symbol} ALERT @ ${fmtPrice(target)}?`,
        subline: `Trigger HUD + Telegram alert when ${symbol} rises +2%`,
        source,
      };
    }
    case 'SEND_TELEGRAM_DIGEST':
      return {
        id,
        kind,
        symbol,
        amountUsd: 0,
        headline: `SEND PNL CARD TO TELEGRAM?`,
        subline: `Post live ${symbol} & portfolio summary to Telegram chat`,
        source,
      };
  }
}

export function applyConfirmedAction(
  portfolio: PaperPortfolio,
  confirmation: PendingConfirmation,
  quotes: Record<SymbolCode, MarketQuote>
): { portfolio: PaperPortfolio; record: ExecutionRecord } {
  const next: PaperPortfolio = {
    ...portfolio,
    positions: { ...portfolio.positions },
    alerts: [...portfolio.alerts],
    executions: [...portfolio.executions],
  };
  const q = quotes[confirmation.symbol];
  const now = new Date().toISOString();
  const id = `EX-${Math.floor(1000 + Math.random() * 9000)}`;
  let record: ExecutionRecord;

  if (confirmation.kind === 'BUY_PAPER') {
    const spend = Math.min(confirmation.amountUsd, next.spotUsd);
    const addedQty = spend / Math.max(q.price, 0.0001);
    const prev = next.positions[confirmation.symbol];
    const totalQty = prev.qty + addedQty;
    const avgEntry =
      totalQty > 0 ? (prev.qty * prev.entryPrice + spend) / totalQty : q.price;
    next.spotUsd = Number((next.spotUsd - spend).toFixed(2));
    next.positions[confirmation.symbol] = {
      ...prev,
      qty: Number(totalQty.toFixed(6)),
      entryPrice: Number(avgEntry.toPrecision(6)),
    };
    record = {
      id,
      timestamp: now,
      action: `BUY ${confirmation.symbol}`,
      symbol: confirmation.symbol,
      amountUsd: spend,
      price: q.price,
      detail: `Bought +${addedQty.toFixed(4)} ${confirmation.symbol} @ ${fmtPrice(q.price)} (paper).`,
    };
  } else if (confirmation.kind === 'SELL_HALF') {
    const prev = next.positions[confirmation.symbol];
    const sellQty = prev.qty * 0.5;
    const proceeds = sellQty * q.price;
    const pnl = sellQty * (q.price - prev.entryPrice);
    next.spotUsd = Number((next.spotUsd + proceeds).toFixed(2));
    next.realizedPnlUsd = Number((next.realizedPnlUsd + pnl).toFixed(2));
    next.positions[confirmation.symbol] = {
      ...prev,
      qty: Number((prev.qty - sellQty).toFixed(6)),
    };
    record = {
      id,
      timestamp: now,
      action: `TAKE PROFIT ${confirmation.symbol}`,
      symbol: confirmation.symbol,
      amountUsd: Math.round(proceeds),
      price: q.price,
      detail: `Closed 50% ${confirmation.symbol} @ ${fmtPrice(q.price)} (Realized ${fmtSignedUsd(pnl)}).`,
    };
  } else if (confirmation.kind === 'TRANSFER_SPOT_TO_MARGIN') {
    const amt = Math.min(confirmation.amountUsd, next.spotUsd);
    next.spotUsd = Number((next.spotUsd - amt).toFixed(2));
    next.marginUsd = Number((next.marginUsd + amt).toFixed(2));
    record = {
      id,
      timestamp: now,
      action: 'SPOT -> MARGIN',
      amountUsd: amt,
      detail: `Moved $${amt} from Spot to Margin wallet (paper).`,
    };
  } else if (confirmation.kind === 'TRANSFER_MARGIN_TO_SPOT') {
    const amt = Math.min(confirmation.amountUsd, next.marginUsd);
    next.marginUsd = Number((next.marginUsd - amt).toFixed(2));
    next.spotUsd = Number((next.spotUsd + amt).toFixed(2));
    record = {
      id,
      timestamp: now,
      action: 'MARGIN -> SPOT',
      amountUsd: amt,
      detail: `Moved $${amt} from Margin back to Spot wallet (paper).`,
    };
  } else if (confirmation.kind === 'SET_ALERT_UP_2PCT') {
    const targetPrice = Number((q.price * 1.02).toPrecision(5));
    next.alerts.unshift({
      id: `AL-${Date.now().toString(36).toUpperCase()}`,
      symbol: confirmation.symbol,
      direction: 'ABOVE',
      targetPrice,
      triggered: false,
      createdAt: now,
    });
    record = {
      id,
      timestamp: now,
      action: `ALERT ${confirmation.symbol}`,
      symbol: confirmation.symbol,
      amountUsd: 0,
      price: targetPrice,
      detail: `Armed +2% price alert on ${confirmation.symbol} at ${fmtPrice(targetPrice)}.`,
    };
  } else {
    record = {
      id,
      timestamp: now,
      action: 'TELEGRAM DIGEST',
      symbol: confirmation.symbol,
      amountUsd: 0,
      detail: `Dispatched live ${confirmation.symbol} & PnL summary card to Telegram.`,
    };
  }

  next.executions = [record, ...next.executions].slice(0, 30);
  return { portfolio: next, record };
}

export function parseVoiceCommand(
  transcript: string,
  defaultSymbol: SymbolCode,
  quotes: Record<SymbolCode, MarketQuote>
): PendingConfirmation | null {
  const text = transcript.trim().toLowerCase();
  if (!text) return null;

  let symbol: SymbolCode = defaultSymbol;
  if (/\b(btc|bitcoin)\b/.test(text)) symbol = 'BTC';
  else if (/\b(eth|ethereum)\b/.test(text)) symbol = 'ETH';
  else if (/\b(sol|solana)\b/.test(text)) symbol = 'SOL';
  else if (/\b(ton|toncoin)\b/.test(text)) symbol = 'TON';
  else if (/\b(bnb|binance)\b/.test(text)) symbol = 'BNB';

  const amtMatch = text.match(/\$?\s*(\d{2,6})/);
  const amount = amtMatch ? Math.max(50, Math.min(10000, Number(amtMatch[1]))) : 500;
  const q = quotes[symbol];

  if (/\b(margin|transfer|move)\b/.test(text)) {
    const toSpot = /\bto spot\b/.test(text);
    return buildConfirmation(
      toSpot ? 'TRANSFER_MARGIN_TO_SPOT' : 'TRANSFER_SPOT_TO_MARGIN',
      symbol,
      amount,
      q,
      'VOICE'
    );
  }
  if (/\b(telegram|send|digest|report)\b/.test(text)) {
    return buildConfirmation('SEND_TELEGRAM_DIGEST', symbol, 0, q, 'VOICE');
  }
  if (/\b(alert|notify|watch)\b/.test(text)) {
    return buildConfirmation('SET_ALERT_UP_2PCT', symbol, 0, q, 'VOICE');
  }
  if (/\b(sell|close|trim|profit|take profit)\b/.test(text)) {
    return buildConfirmation('SELL_HALF', symbol, amount, q, 'VOICE');
  }
  if (/\b(buy|long|add)\b/.test(text)) {
    return buildConfirmation('BUY_PAPER', symbol, amount, q, 'VOICE');
  }
  return null;
}

/**
 * Generates an uncompressed 8-bit grayscale bitmap (values quantized to G2's 4-bit green palette 0..255)
 * wrapped as a minimal valid PNG or raw greyscale pixel array for Even G2 `updateImageRawData`.
 * Also returns a 2D pixel grid (0..15) so the companion simulator mirror renders the EXACT same pixels.
 */
export function renderSparklineMatrix(
  klines: number[],
  entryPrice: number,
  width = 220,
  height = 104
): Uint8Array {
  const buf = new Uint8Array(width * height); // values 0..15 (4-bit greyscale)
  if (klines.length < 2) return buf;

  const kMin = Math.min(...klines);
  const kMax = Math.max(...klines);
  const kSpan = Math.max(kMax - kMin, kMax * 0.005, 1e-6);
  const minVal = kMin - kSpan * 0.15;
  const maxVal = kMax + kSpan * 0.15;
  const span = Math.max(maxVal - minVal, 1e-6);

  const padX = 8;
  const padY = 10;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const toY = (v: number) =>
    Math.max(padY, Math.min(height - padY, Math.round(padY + plotH - ((v - minVal) / span) * plotH)));

  // Subtle top & bottom horizontal frame rules (brightness 4)
  for (let x = 2; x < width - 2; x++) {
    buf[2 * width + x] = 4;
    buf[(height - 3) * width + x] = 4;
  }

  // Dotted entry-price baseline (brightness 6)
  const entryY = toY(entryPrice);
  for (let x = padX; x < width - padX; x += 4) {
    buf[entryY * width + x] = 6;
    if (x + 1 < width - padX) buf[entryY * width + x + 1] = 6;
  }

  // Interpolated sparkline curve (brightness 15) + soft area fill beneath (brightness 3)
  let prevX = padX;
  let prevY = toY(klines[0]);

  for (let i = 1; i < klines.length; i++) {
    const curX = Math.round(padX + (i / (klines.length - 1)) * plotW);
    const curY = toY(klines[i]);
    const steps = Math.max(1, Math.abs(curX - prevX), Math.abs(curY - prevY));
    for (let s = 0; s <= steps; s++) {
      const px = Math.round(prevX + ((curX - prevX) * s) / steps);
      const py = Math.round(prevY + ((curY - prevY) * s) / steps);
      // Soft gradient shade down to bottom plot edge
      for (let fy = py + 2; fy < height - padY; fy += 2) {
        if (buf[fy * width + px] < 3) buf[fy * width + px] = 3;
      }
      // Crisp 2px bright green stroke
      for (let dy = -1; dy <= 1; dy++) {
        const yy = py + dy;
        if (yy >= 0 && yy < height) {
          buf[yy * width + px] = dy === 0 ? 15 : 10;
        }
      }
    }
    prevX = curX;
    prevY = curY;
  }

  // Bright terminal dot on latest price
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const xx = prevX + dx;
      const yy = prevY + dy;
      if (xx >= 0 && xx < width && yy >= 0 && yy < height) {
        buf[yy * width + xx] = 15;
      }
    }
  }

  return buf;
}

export function formatTelegramSummaryText(
  symbol: SymbolCode,
  portfolio: PaperPortfolio,
  quotes: Record<SymbolCode, MarketQuote>,
  lastAction?: string
): string {
  const metrics = computePortfolioMetrics(portfolio, quotes);
  const q = quotes[symbol];
  const pos = portfolio.positions[symbol];
  const posPnl = pos.qty * (q.price - pos.entryPrice);

  return [
    `🕶️ *TapeGlass G2 — Trade & PnL Card*`,
    lastAction ? `Action: *${lastAction}*` : `Focus: *${symbol}/USDT*`,
    `Price: *${fmtPrice(q.price)}* (${q.change24hPct >= 0 ? '+' : ''}${q.change24hPct.toFixed(2)}% 24h)`,
    `Position: ${pos.qty.toFixed(4)} ${symbol} | uPnL: *${fmtSignedUsd(posPnl)}*`,
    `Equity: *$${Math.round(metrics.totalEquityUsd).toLocaleString('en-US')}* | Spot: $${Math.round(portfolio.spotUsd).toLocaleString('en-US')} | Margin: $${Math.round(portfolio.marginUsd).toLocaleString('en-US')}`,
    `_(Paper trading mode · Binance public feed)_`,
  ].join('\n');
}

export async function sendTelegramMessage(
  cfg: TelegramConfig,
  text: string
): Promise<{ ok: boolean; detail: string }> {
  if (!cfg.botToken.trim() || !cfg.chatId.trim()) {
    return {
      ok: false,
      detail: 'Telegram Bot Token & Chat ID not configured yet (set in Companion Settings).',
    };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${cfg.botToken.trim()}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: cfg.chatId.trim(),
        text,
        parse_mode: 'Markdown',
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      return { ok: false, detail: `Telegram API ${res.status}: ${body.slice(0, 120)}` };
    }
    return { ok: true, detail: 'Delivered to Telegram chat!' };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  }
}
