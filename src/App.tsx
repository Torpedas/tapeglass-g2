import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRightLeft,
  Bell,
  Glasses,
  Mic,
  RefreshCw,
  Send,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { GlassesMirror } from './components/GlassesMirror';
import {
  SYMBOLS,
  applyConfirmedAction,
  buildConfirmation,
  computePortfolioMetrics,
  createFallbackQuotes,
  createInitialPortfolio,
  fetchBinanceMarkets,
  fmtPrice,
  fmtSignedUsd,
  formatTelegramSummaryText,
  parseVoiceCommand,
  sendTelegramMessage,
} from './core/engine';
import type {
  HudScreen,
  MarketQuote,
  PaperPortfolio,
  PendingConfirmation,
  SymbolCode,
  TelegramConfig,
} from './core/types';
import {
  DETAIL_ACTIONS,
  MENU_IDS,
  TapeGlassG2Controller,
  formatTapeHeader,
} from './g2/hudBridge';

const STORAGE_PORTFOLIO = 'tapeglass_portfolio_v1';
const STORAGE_TG = 'tapeglass_telegram_v1';

function loadSaved<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const App: React.FC = () => {
  const initialQuery = useMemo(() => new URLSearchParams(window.location.search), []);

  const [quotes, setQuotes] = useState<Record<SymbolCode, MarketQuote>>(createFallbackQuotes);
  const [portfolio, setPortfolio] = useState<PaperPortfolio>(() =>
    loadSaved(STORAGE_PORTFOLIO, createInitialPortfolio())
  );
  const [tgConfig, setTgConfig] = useState<TelegramConfig>(() =>
    loadSaved(STORAGE_TG, { botToken: '', chatId: '', autoSendExecutions: true })
  );

  const [screen, setScreen] = useState<HudScreen>(() => {
    const s = initialQuery.get('screen');
    if (s === 'detail' || s === 'confirm' || s === 'voice') return s;
    return 'tape';
  });
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [detailIdx, setDetailIdx] = useState<number>(0);
  const [confirmIdx, setConfirmIdx] = useState<number>(0);
  const [menuOpen, setMenuOpen] = useState<boolean>(initialQuery.get('menu') === '1');
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(() => {
    if (initialQuery.get('screen') === 'confirm') {
      const q = createFallbackQuotes();
      return buildConfirmation('TRANSFER_SPOT_TO_MARGIN', 'BTC', 500, q.BTC, 'VOICE');
    }
    return null;
  });
  const [voiceInput, setVoiceInput] = useState<string>('');
  const [voiceRms, setVoiceRms] = useState<number>(0.42);
  const [g2Connected, setG2Connected] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  const g2Ref = useRef<TapeGlassG2Controller | null>(null);
  const selectedSymbol: SymbolCode = SYMBOLS[selectedIdx] ?? 'BTC';

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PORTFOLIO, JSON.stringify(portfolio));
    } catch {
      // ignore storage quota errors
    }
  }, [portfolio]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TG, JSON.stringify(tgConfig));
    } catch {
      // ignore
    }
  }, [tgConfig]);

  const refreshQuotes = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await fetchBinanceMarkets();
      setQuotes(next);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refreshQuotes();
    const timer = setInterval(() => void refreshQuotes(), 15000);
    return () => clearInterval(timer);
  }, [refreshQuotes]);

  const stageAction = useCallback(
    (
      kind: PendingConfirmation['kind'],
      sym: SymbolCode = selectedSymbol,
      amountUsd = 500,
      source: PendingConfirmation['source'] = 'MENU'
    ) => {
      const cnf = buildConfirmation(kind, sym, amountUsd, quotes[sym], source);
      setConfirmation(cnf);
      setConfirmIdx(0);
      setMenuOpen(false);
      setScreen('confirm');
    },
    [quotes, selectedSymbol]
  );

  const executeConfirmation = useCallback(async () => {
    if (!confirmation) return;
    const { portfolio: nextPortfolio, record } = applyConfirmedAction(portfolio, confirmation, quotes);
    setPortfolio(nextPortfolio);
    setConfirmation(null);
    setScreen('tape');
    setToast(`✓ ${record.detail}`);

    if (confirmation.kind === 'SEND_TELEGRAM_DIGEST' || tgConfig.autoSendExecutions) {
      if (tgConfig.botToken.trim() && tgConfig.chatId.trim()) {
        const msg = formatTelegramSummaryText(
          confirmation.symbol,
          nextPortfolio,
          quotes,
          record.action
        );
        const sent = await sendTelegramMessage(tgConfig, msg);
        if (sent.ok) {
          setToast(`✓ ${record.detail} · Sent to Telegram!`);
        } else if (confirmation.kind === 'SEND_TELEGRAM_DIGEST') {
          setToast(sent.detail);
        }
      } else if (confirmation.kind === 'SEND_TELEGRAM_DIGEST') {
        setToast('Paper digest logged. Add Telegram Bot Token + Chat ID below for live delivery.');
      }
    }
  }, [confirmation, portfolio, quotes, tgConfig]);

  const handleMenuAction = useCallback(
    (menuId: number) => {
      setMenuOpen(false);
      if (menuId === MENU_IDS.BUY_500) stageAction('BUY_PAPER', selectedSymbol, 500, 'MENU');
      else if (menuId === MENU_IDS.MOVE_MARGIN)
        stageAction('TRANSFER_SPOT_TO_MARGIN', selectedSymbol, 500, 'MENU');
      else if (menuId === MENU_IDS.TAKE_PROFIT)
        stageAction('SELL_HALF', selectedSymbol, 500, 'MENU');
      else if (menuId === MENU_IDS.ARM_ALERT)
        stageAction('SET_ALERT_UP_2PCT', selectedSymbol, 0, 'MENU');
      else if (menuId === MENU_IDS.TELEGRAM_PNL)
        stageAction('SEND_TELEGRAM_DIGEST', selectedSymbol, 0, 'MENU');
      else if (menuId === MENU_IDS.VOICE_CMD) {
        setScreen('voice');
        void g2Ref.current?.setMicActive(true);
      }
    },
    [selectedSymbol, stageAction]
  );

  const handleTap = useCallback(() => {
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    if (screen === 'tape') {
      setDetailIdx(0);
      setScreen('detail');
    } else if (screen === 'detail') {
      if (detailIdx === 0) stageAction('BUY_PAPER', selectedSymbol, 500, 'MENU');
      else if (detailIdx === 1) stageAction('TRANSFER_SPOT_TO_MARGIN', selectedSymbol, 500, 'MENU');
      else if (detailIdx === 2) stageAction('SELL_HALF', selectedSymbol, 500, 'MENU');
      else if (detailIdx === 3) stageAction('SET_ALERT_UP_2PCT', selectedSymbol, 0, 'MENU');
      else if (detailIdx === 4) stageAction('SEND_TELEGRAM_DIGEST', selectedSymbol, 0, 'MENU');
      else setScreen('tape');
    } else if (screen === 'confirm') {
      if (confirmIdx === 0) void executeConfirmation();
      else {
        setConfirmation(null);
        setScreen('tape');
        setToast('Action cancelled — zero changes made.');
      }
    } else if (screen === 'voice') {
      void g2Ref.current?.setMicActive(false);
      stageAction('TRANSFER_SPOT_TO_MARGIN', selectedSymbol, 500, 'VOICE');
    }
  }, [confirmIdx, detailIdx, executeConfirmation, menuOpen, screen, selectedSymbol, stageAction]);

  const handleDoubleTap = useCallback(() => {
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    if (screen === 'tape') {
      if (g2Ref.current?.isConnected()) {
        void g2Ref.current.requestSafeExit();
      } else {
        setToast('G2 root Double-Tap invokes shutDownPageContainer(1) exit dialog.');
      }
    } else {
      void g2Ref.current?.setMicActive(false);
      setConfirmation(null);
      setScreen('tape');
    }
  }, [menuOpen, screen]);

  const handleRingScroll = useCallback(
    (delta: -1 | 1) => {
      if (screen === 'tape') {
        setSelectedIdx((i) => (i + delta + SYMBOLS.length) % SYMBOLS.length);
      } else if (screen === 'detail') {
        setDetailIdx((i) => (i + delta + DETAIL_ACTIONS.length) % DETAIL_ACTIONS.length);
      } else if (screen === 'confirm') {
        setConfirmIdx((i) => (i === 0 ? 1 : 0));
      }
    },
    [screen]
  );

  // Connect official Even Hub SDK bridge when running inside Even G2 / Simulator
  useEffect(() => {
    const ctrl = new TapeGlassG2Controller();
    g2Ref.current = ctrl;
    void ctrl
      .connect({
        onSelectIndex: (idx) => {
          if (idx >= 0 && idx < SYMBOLS.length) setSelectedIdx(idx);
        },
        onListClick: (idx, cname) => {
          if (cname === 'tape_list') {
            setSelectedIdx(idx);
            setDetailIdx(0);
            setScreen('detail');
          } else if (cname === 'det_acts') {
            setDetailIdx(idx);
            if (idx === 0) stageAction('BUY_PAPER', SYMBOLS[selectedIdx] ?? 'BTC', 500, 'MENU');
            else if (idx === 1)
              stageAction('TRANSFER_SPOT_TO_MARGIN', SYMBOLS[selectedIdx] ?? 'BTC', 500, 'MENU');
            else if (idx === 2) stageAction('SELL_HALF', SYMBOLS[selectedIdx] ?? 'BTC', 500, 'MENU');
            else if (idx === 3)
              stageAction('SET_ALERT_UP_2PCT', SYMBOLS[selectedIdx] ?? 'BTC', 0, 'MENU');
            else if (idx === 4)
              stageAction('SEND_TELEGRAM_DIGEST', SYMBOLS[selectedIdx] ?? 'BTC', 0, 'MENU');
            else setScreen('tape');
          } else if (cname === 'cnf_list') {
            setConfirmIdx(idx);
            if (idx === 0) void executeConfirmation();
            else {
              setConfirmation(null);
              setScreen('tape');
            }
          } else if (cname === 'vox_opts') {
            void ctrl.setMicActive(false);
            if (idx === 0) stageAction('TRANSFER_SPOT_TO_MARGIN', selectedSymbol, 500, 'VOICE');
            else setScreen('tape');
          }
        },
        onMenuAction: (id) => handleMenuAction(id),
        onDoubleClick: () => handleDoubleTap(),
        onLongPress: () => {
          setScreen('voice');
          void ctrl.setMicActive(true);
        },
        onAudioLevel: (rms) => setVoiceRms(rms),
      })
      .then((ok) => setG2Connected(ok));

    return () => {
      ctrl.dispose();
    };
  }, [executeConfirmation, handleDoubleTap, handleMenuAction, selectedIdx, selectedSymbol, stageAction]);

  // Sync HUD state to G2 glasses whenever screen/data changes
  useEffect(() => {
    if (!g2Connected || !g2Ref.current) return;
    void g2Ref.current.renderScreen({
      screen,
      selectedSymbol,
      portfolio,
      quotes,
      confirmation,
      voiceTranscript: voiceInput,
      voiceRms,
    });
  }, [g2Connected, screen, selectedSymbol, portfolio, quotes, confirmation, voiceInput, voiceRms]);

  // Keep header text crisp via flicker-free upgrade
  useEffect(() => {
    if (!g2Connected || !g2Ref.current || screen !== 'tape') return;
    void g2Ref.current.updateHeaderText(formatTapeHeader(portfolio, quotes));
  }, [g2Connected, screen, portfolio, quotes]);

  const handleVoiceSubmit = (phrase: string) => {
    setVoiceInput(phrase);
    const parsed = parseVoiceCommand(phrase, selectedSymbol, quotes);
    if (!parsed) {
      setToast(`Could not parse "${phrase}". Try "Move $500 from spot to margin" or "Buy $500 SOL".`);
      return;
    }
    setConfirmation(parsed);
    setConfirmIdx(0);
    setScreen('confirm');
  };

  const metrics = computePortfolioMetrics(portfolio, quotes);

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 text-emerald-50">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/20 bg-neutral-900/80 px-5 py-4 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-neutral-950 shadow-lg shadow-emerald-500/25">
            <Glasses className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-white">
                TapeGlass <span className="font-normal text-emerald-400">Even G2 Exchange HUD</span>
              </h1>
              <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                {quotes.BTC.source === 'BINANCE_LIVE' ? '● BINANCE LIVE FEED' : '● DEMO TAPE FEED'}
              </span>
              <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                PAPER TRADING SAFE MODE
              </span>
            </div>
            <p className="mt-0.5 text-xs text-emerald-100/60">
              Even Hub SDK v0.0.16 · 576×288 Monochrome Micro-OLED · 1-Tap Spot↔Margin &amp; Telegram Trade Cards
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
              g2Connected
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                : 'border-neutral-700 bg-neutral-800/80 text-neutral-300'
            }`}
          >
            {g2Connected ? 'G2 Bridge: Connected' : 'Simulator Mirror Mode'}
          </span>
          <button
            onClick={() => void refreshQuotes()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/60 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/70"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {toast && (
        <div className="mt-3 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200">
          {toast}
        </div>
      )}

      {/* Main Split: Even G2 Mirror + Companion Controls */}
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: G2 Micro-OLED Mirror + Voice Bar */}
        <div className="space-y-4 lg:col-span-7">
          <GlassesMirror
            screen={screen}
            selectedIdx={selectedIdx}
            detailIdx={detailIdx}
            confirmIdx={confirmIdx}
            selectedSymbol={selectedSymbol}
            portfolio={portfolio}
            quotes={quotes}
            confirmation={confirmation}
            voiceTranscript={voiceInput}
            voiceRms={voiceRms}
            menuOpen={menuOpen}
            onRingScroll={handleRingScroll}
            onTap={handleTap}
            onDoubleTap={handleDoubleTap}
            onToggleMenu={() => setMenuOpen((o) => !o)}
            onVoicePress={() => {
              setScreen('voice');
              void g2Ref.current?.setMicActive(true);
            }}
            onMenuSelect={handleMenuAction}
          />

          {/* Hands-Free Voice Command Bar */}
          <div className="rounded-2xl border border-emerald-500/20 bg-neutral-900/80 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                <Mic className="h-4 w-4" />
                Voice-to-Confirm Command Bar (G2 4-Mic + Companion Parser)
              </div>
              <span className="text-[11px] text-neutral-400">Always stages 1-tap YES/NO on glasses</span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleVoiceSubmit(voiceInput);
              }}
              className="mt-2.5 flex gap-2"
            >
              <input
                value={voiceInput}
                onChange={(e) => setVoiceInput(e.target.value)}
                placeholder='Speak or type: "Move $500 from spot to margin", "Buy $500 SOL", "Send PnL to Telegram"...'
                className="flex-1 rounded-lg border border-emerald-500/30 bg-black/70 px-3 py-2 text-xs text-white placeholder-neutral-500"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-400 px-3.5 py-2 text-xs font-bold text-neutral-950 hover:bg-emerald-300"
              >
                Stage on G2
              </button>
            </form>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {[
                'Move $500 from spot to margin',
                'Buy $500 SOL',
                'Take profit 50% BTC',
                'Arm alert on TON',
                'Send PnL digest to Telegram',
              ].map((preset) => (
                <button
                  key={preset}
                  onClick={() => handleVoiceSubmit(preset)}
                  className="rounded-full border border-emerald-500/25 bg-emerald-950/50 px-2.5 py-1 text-[11px] text-emerald-200 hover:bg-emerald-900/60"
                >
                  &ldquo;{preset}&rdquo;
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Paper Wallets, Positions, Execution Log & Telegram Integration */}
        <div className="space-y-4 lg:col-span-5">
          {/* Paper Portfolio Summary */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-emerald-500/20 bg-neutral-900/80 p-3.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300/70">
                <TrendingUp className="h-3.5 w-3.5" /> Total Equity
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-white">
                ${Math.round(metrics.totalEquityUsd).toLocaleString('en-US')}
              </div>
              <div className="text-[11px] font-semibold text-emerald-400">
                PnL {fmtSignedUsd(metrics.totalPnlUsd)}
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/20 bg-neutral-900/80 p-3.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300/70">
                <Wallet className="h-3.5 w-3.5" /> Spot Paper
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-emerald-200">
                ${Math.round(portfolio.spotUsd).toLocaleString('en-US')}
              </div>
              <button
                onClick={() => stageAction('TRANSFER_SPOT_TO_MARGIN', selectedSymbol, 500, 'COMPANION')}
                className="mt-0.5 text-[10px] font-semibold text-cyan-300 hover:underline"
              >
                + Move $500 → Margin
              </button>
            </div>

            <div className="rounded-xl border border-emerald-500/20 bg-neutral-900/80 p-3.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300/70">
                <ArrowRightLeft className="h-3.5 w-3.5" /> Margin Paper
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-amber-200">
                ${Math.round(portfolio.marginUsd).toLocaleString('en-US')}
              </div>
              <div className="text-[11px] text-neutral-400">
                {portfolio.alerts.length} armed alert{portfolio.alerts.length === 1 ? '' : 's'}
              </div>
            </div>
          </div>

          {/* Open Positions */}
          <div className="rounded-2xl border border-emerald-500/20 bg-neutral-900/80 p-4">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-300">
              <span className="flex items-center gap-1.5">
                <Activity className="h-4 w-4" /> Open Paper Positions (Binance Feed)
              </span>
              <span className="font-mono text-[10px] text-neutral-400">Click row to focus G2</span>
            </div>
            <div className="mt-2.5 divide-y divide-neutral-800 text-xs">
              {SYMBOLS.map((sym, idx) => {
                const q = quotes[sym];
                const pos = portfolio.positions[sym];
                const pnl = pos.qty * (q.price - pos.entryPrice);
                return (
                  <div
                    key={sym}
                    onClick={() => setSelectedIdx(idx)}
                    className={`flex cursor-pointer items-center justify-between py-2 px-2 rounded transition ${
                      idx === selectedIdx ? 'bg-emerald-500/15' : 'hover:bg-neutral-800/60'
                    }`}
                  >
                    <div>
                      <span className="font-mono font-bold text-white">{sym}/USDT</span>
                      <span className="ml-2 text-[11px] text-neutral-400">
                        {pos.qty.toFixed(3)} @ {fmtPrice(pos.entryPrice)}
                      </span>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-emerald-100">{fmtPrice(q.price)}</div>
                      <div className={`text-[11px] ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {fmtSignedUsd(pnl)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Telegram Trade Alert & Digest Bridge */}
          <div className="rounded-2xl border border-cyan-500/25 bg-neutral-900/80 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                <Send className="h-4 w-4" /> Telegram Trade Card &amp; Alert Mirror
              </div>
              <button
                onClick={() => stageAction('SEND_TELEGRAM_DIGEST', selectedSymbol, 0, 'COMPANION')}
                className="rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
              >
                Send PnL Card
              </button>
            </div>
            <p className="mt-1 text-[11px] text-neutral-400">
              Optional: enter your Telegram Bot Token &amp; Chat ID locally (never committed) to mirror confirmed G2 trades and PnL cards straight to Telegram.
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
              <input
                type="password"
                value={tgConfig.botToken}
                onChange={(e) => setTgConfig({ ...tgConfig, botToken: e.target.value })}
                placeholder="Bot Token (local only)"
                className="rounded-lg border border-neutral-700 bg-black/60 px-2.5 py-1.5 text-xs text-white placeholder-neutral-500"
              />
              <input
                value={tgConfig.chatId}
                onChange={(e) => setTgConfig({ ...tgConfig, chatId: e.target.value })}
                placeholder="Chat ID (e.g. @channel)"
                className="rounded-lg border border-neutral-700 bg-black/60 px-2.5 py-1.5 text-xs text-white placeholder-neutral-500"
              />
            </div>
          </div>

          {/* Execution & Alert Ledger */}
          <div className="rounded-2xl border border-emerald-500/20 bg-neutral-900/80 p-4">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-300">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" /> Paper Execution Audit Log
              </span>
              <span className="flex items-center gap-1 text-[10px] text-neutral-400">
                <Bell className="h-3 w-3" /> {portfolio.alerts.length} alerts
              </span>
            </div>
            <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto text-[11px]">
              {portfolio.executions.slice(0, 6).map((ex) => (
                <div key={ex.id} className="rounded-lg border border-neutral-800 bg-black/40 px-2.5 py-1.5">
                  <div className="flex items-center justify-between font-mono text-[10px] text-emerald-300">
                    <span>{ex.action}</span>
                    <span className="text-neutral-500">{ex.id}</span>
                  </div>
                  <div className="text-neutral-300">{ex.detail}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
