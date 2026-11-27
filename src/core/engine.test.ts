import assert from 'node:assert/strict';
import test from 'node:test';
import { validateEvenHubPageContainer } from '@evenrealities/even_hub_sdk';
import {
  buildConfirmPagePayload,
  buildDetailPagePayload,
  buildTapePagePayload,
  buildVoicePagePayload,
} from '../g2/hudBridge';
import {
  applyConfirmedAction,
  buildConfirmation,
  computePortfolioMetrics,
  createFallbackQuotes,
  createInitialPortfolio,
  formatTelegramSummaryText,
  parseVoiceCommand,
  renderSparklineMatrix,
} from './engine';

test('paper execution updates spot balance, position qty and realized PnL accurately', () => {
  const quotes = createFallbackQuotes();
  const initial = createInitialPortfolio();
  const before = computePortfolioMetrics(initial, quotes);

  const buyCnf = buildConfirmation('BUY_PAPER', 'SOL', 500, quotes.SOL, 'MENU');
  const afterBuy = applyConfirmedAction(initial, buyCnf, quotes);
  assert.equal(afterBuy.portfolio.spotUsd, initial.spotUsd - 500);
  assert.ok(afterBuy.portfolio.positions.SOL.qty > initial.positions.SOL.qty);

  const transferCnf = buildConfirmation('TRANSFER_SPOT_TO_MARGIN', 'BTC', 500, quotes.BTC, 'VOICE');
  const afterTransfer = applyConfirmedAction(afterBuy.portfolio, transferCnf, quotes);
  assert.equal(afterTransfer.portfolio.spotUsd, afterBuy.portfolio.spotUsd - 500);
  assert.equal(afterTransfer.portfolio.marginUsd, afterBuy.portfolio.marginUsd + 500);

  const afterMetrics = computePortfolioMetrics(afterTransfer.portfolio, quotes);
  assert.ok(Math.abs(afterMetrics.totalEquityUsd - before.totalEquityUsd) < 1);
});

test('voice command parser maps natural phrases into safe 1-tap confirmations', () => {
  const quotes = createFallbackQuotes();

  const c1 = parseVoiceCommand('Move $500 from spot to margin', 'BTC', quotes);
  assert.equal(c1?.kind, 'TRANSFER_SPOT_TO_MARGIN');
  assert.equal(c1?.amountUsd, 500);

  const c2 = parseVoiceCommand('Buy 750 SOL now', 'BTC', quotes);
  assert.equal(c2?.kind, 'BUY_PAPER');
  assert.equal(c2?.symbol, 'SOL');
  assert.equal(c2?.amountUsd, 750);

  const c3 = parseVoiceCommand('Take profit on Ethereum', 'BTC', quotes);
  assert.equal(c3?.kind, 'SELL_HALF');
  assert.equal(c3?.symbol, 'ETH');

  const c4 = parseVoiceCommand('Send PnL digest to Telegram', 'TON', quotes);
  assert.equal(c4?.kind, 'SEND_TELEGRAM_DIGEST');
  assert.equal(c4?.symbol, 'TON');

  const c5 = parseVoiceCommand('Set alert on bitcoin', 'SOL', quotes);
  assert.equal(c5?.kind, 'SET_ALERT_UP_2PCT');
  assert.equal(c5?.symbol, 'BTC');
});

test('4-bit monochrome sparkline bitmap stays strictly within 0..15 levels and formats Telegram card', () => {
  const quotes = createFallbackQuotes();
  const portfolio = createInitialPortfolio();
  const buf = renderSparklineMatrix(quotes.BTC.klines, portfolio.positions.BTC.entryPrice, 220, 104);

  assert.equal(buf.length, 220 * 104);
  let maxVal = 0;
  let nonZero = 0;
  for (const v of buf) {
    assert.ok(v >= 0 && v <= 15);
    if (v > maxVal) maxVal = v;
    if (v > 0) nonZero += 1;
  }
  assert.equal(maxVal, 15);
  assert.ok(nonZero > 200);

  const msg = formatTelegramSummaryText('BTC', portfolio, quotes, 'SPOT -> MARGIN');
  assert.ok(msg.includes('TapeGlass G2'));
  assert.ok(msg.includes('SPOT -> MARGIN'));
  assert.ok(msg.includes('Paper trading mode'));
});

test('all 4 Even G2 page container layouts pass official SDK 0.0.16 protocol validation', () => {
  const quotes = createFallbackQuotes();
  const portfolio = createInitialPortfolio();
  const cnf = buildConfirmation('TRANSFER_SPOT_TO_MARGIN', 'BTC', 500, quotes.BTC, 'VOICE');

  for (const [name, payload] of [
    ['tape', buildTapePagePayload('BTC', portfolio, quotes)],
    ['detail', buildDetailPagePayload('BTC', portfolio, quotes)],
    ['confirm', buildConfirmPagePayload(cnf)],
    ['voice', buildVoicePagePayload('Move $500 to margin', 0.6)],
  ] as const) {
    const res = validateEvenHubPageContainer(payload);
    assert.equal(res.valid, true, `Layout ${name} failed SDK validation: ${JSON.stringify(res)}`);
  }
});
