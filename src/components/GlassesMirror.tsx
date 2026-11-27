import React, { useEffect, useRef } from 'react';
import {
  SYMBOLS,
  fmtPrice,
  fmtSignedUsd,
  renderSparklineMatrix,
} from '../core/engine';
import {
  CONFIRM_ITEMS,
  DETAIL_ACTIONS,
  formatPositionSummary,
  formatTapeHeader,
  formatWatchlistItems,
} from '../g2/hudBridge';
import type {
  HudScreen,
  MarketQuote,
  PaperPortfolio,
  PendingConfirmation,
  SymbolCode,
} from '../core/types';

interface Props {
  screen: HudScreen;
  selectedIdx: number;
  detailIdx: number;
  confirmIdx: number;
  selectedSymbol: SymbolCode;
  portfolio: PaperPortfolio;
  quotes: Record<SymbolCode, MarketQuote>;
  confirmation: PendingConfirmation | null;
  voiceTranscript: string;
  voiceRms: number;
  menuOpen: boolean;
  onRingScroll: (delta: -1 | 1) => void;
  onTap: () => void;
  onDoubleTap: () => void;
  onToggleMenu: () => void;
  onVoicePress: () => void;
  onMenuSelect: (menuId: number) => void;
}

export const GlassesMirror: React.FC<Props> = ({
  screen,
  selectedIdx,
  detailIdx,
  confirmIdx,
  selectedSymbol,
  portfolio,
  quotes,
  confirmation,
  voiceTranscript,
  voiceRms,
  menuOpen,
  onRingScroll,
  onTap,
  onDoubleTap,
  onToggleMenu,
  onVoicePress,
  onMenuSelect,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 220;
    const h = 104;
    const matrix = renderSparklineMatrix(
      quotes[selectedSymbol].klines,
      portfolio.positions[selectedSymbol].entryPrice,
      w,
      h
    );
    const img = ctx.createImageData(w, h);
    for (let i = 0; i < matrix.length; i++) {
      const level = matrix[i] / 15;
      const o = i * 4;
      img.data[o] = Math.round(level * 48);
      img.data[o + 1] = Math.round(level * 255);
      img.data[o + 2] = Math.round(level * 120);
      img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [selectedSymbol, quotes, portfolio]);

  const watchItems = formatWatchlistItems(quotes);
  const q = quotes[selectedSymbol];
  const pos = portfolio.positions[selectedSymbol];
  const uPnl = pos.qty * (q.price - pos.entryPrice);

  return (
    <div className="rounded-2xl border border-emerald-500/30 bg-black/80 p-4 shadow-2xl shadow-emerald-950/50">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span className="font-mono font-bold tracking-wide text-emerald-300">
            EVEN G2 MICRO-OLED HUD · 576 × 288 · 4-BIT MONOCHROME GREEN
          </span>
        </div>
        <span className="rounded border border-emerald-500/30 bg-emerald-950/60 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
          SCREEN: {screen.toUpperCase()}
        </span>
      </div>

      {/* Exact 576x288 aspect ratio micro-OLED lens viewport */}
      <div className="relative mx-auto aspect-[2/1] w-full max-w-[680px] overflow-hidden rounded-xl border-2 border-emerald-500/50 bg-[#020804] p-3 font-mono text-[#3eff8b] shadow-[inset_0_0_40px_rgba(16,185,129,0.16)]">
        {/* Contextual Menu Overlay (SDK 0.0.14+ menuObject) */}
        {menuOpen && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/90 p-4">
            <div className="w-full max-w-sm rounded-lg border border-[#3eff8b] bg-[#031207] p-3">
              <div className="border-b border-[#3eff8b]/40 pb-1.5 text-xs font-bold tracking-wider">
                G2 CONTEXTUAL MENU (menuObject)
              </div>
              <div className="mt-2 grid grid-cols-1 gap-1 text-xs">
                {[
                  [1, '1. Buy +$500 Paper'],
                  [2, '2. Move $500 Spot -> Margin'],
                  [3, '3. Take Profit 50%'],
                  [4, '4. Arm +2% Price Alert'],
                  [5, '5. Send PnL to Telegram'],
                  [6, '6. Voice Trade Command'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => onMenuSelect(Number(id))}
                    className="rounded border border-[#3eff8b]/30 px-2.5 py-1 text-left transition hover:border-[#3eff8b] hover:bg-[#3eff8b]/15"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SCREEN 1: WATCHLIST TAPE */}
        {screen === 'tape' && (
          <div className="flex h-full flex-col justify-between">
            <div className="rounded border border-[#3eff8b]/40 px-2.5 py-1 text-xs font-bold tracking-tight">
              {formatTapeHeader(portfolio, quotes)}
            </div>

            <div className="my-2 grid flex-1 grid-cols-12 gap-2.5">
              {/* Left ListContainerProperty (isEventCapture: 1) */}
              <div className="col-span-7 flex flex-col justify-between rounded border border-[#3eff8b]/45 p-1.5">
                {watchItems.map((line, i) => (
                  <div
                    key={SYMBOLS[i]}
                    className={`rounded px-2 py-1 text-xs transition ${
                      i === selectedIdx
                        ? 'border border-[#3eff8b] bg-[#3eff8b]/15 font-bold text-[#7dffb3]'
                        : 'text-[#3eff8b]/75'
                    }`}
                  >
                    {i === selectedIdx ? '▶ ' : '  '}
                    {line}
                  </div>
                ))}
              </div>

              {/* Right ImageContainerProperty + Position Card */}
              <div className="col-span-5 flex flex-col justify-between gap-2">
                <div className="overflow-hidden rounded border border-[#3eff8b]/35 bg-[#010502]">
                  <canvas ref={canvasRef} width={220} height={104} className="h-[88px] w-full object-fill" />
                </div>
                <pre className="whitespace-pre-wrap rounded border border-[#3eff8b]/35 p-1.5 text-[10px] leading-snug text-[#3eff8b]/90">
                  {formatPositionSummary(selectedSymbol, portfolio, quotes)}
                </pre>
              </div>
            </div>

            <div className="text-[10px] text-[#3eff8b]/60">
              SCROLL:Asset · TAP:Trade · MENU:Quick Actions · 2xTAP:Exit Dialog
            </div>
          </div>
        )}

        {/* SCREEN 2: ASSET DETAIL & ACTIONS */}
        {screen === 'detail' && (
          <div className="flex h-full flex-col justify-between">
            <div className="rounded border border-[#3eff8b]/50 px-2.5 py-1 text-xs font-bold">
              {selectedSymbol}/USDT {fmtPrice(q.price)} · POS {pos.qty.toFixed(3)} · uPnL {fmtSignedUsd(uPnl)}
            </div>
            <div className="my-2 grid flex-1 grid-cols-12 gap-2.5">
              <div className="col-span-7 flex flex-col justify-between rounded border border-[#3eff8b]/45 p-1.5">
                {DETAIL_ACTIONS.map((label, i) => (
                  <div
                    key={label}
                    className={`rounded px-2 py-0.5 text-[11px] ${
                      i === detailIdx
                        ? 'border border-[#3eff8b] bg-[#3eff8b]/15 font-bold text-[#7dffb3]'
                        : 'text-[#3eff8b]/75'
                    }`}
                  >
                    {i === detailIdx ? '▶ ' : '  '}
                    {label}
                  </div>
                ))}
              </div>
              <div className="col-span-5 flex flex-col justify-between gap-2">
                <div className="overflow-hidden rounded border border-[#3eff8b]/35 bg-[#010502]">
                  <canvas ref={canvasRef} width={220} height={104} className="h-[88px] w-full object-fill" />
                </div>
                <div className="rounded border border-[#3eff8b]/35 p-1.5 text-[10px] leading-snug text-[#3eff8b]/85">
                  <div>24H HIGH: {fmtPrice(q.high24h)}</div>
                  <div>24H LOW:  {fmtPrice(q.low24h)}</div>
                  <div>SPOT USD: ${Math.round(portfolio.spotUsd).toLocaleString('en-US')}</div>
                  <div>MARGIN:   ${Math.round(portfolio.marginUsd).toLocaleString('en-US')}</div>
                </div>
              </div>
            </div>
            <div className="text-[10px] text-[#3eff8b]/60">
              TAP:Select Action · 2xTAP:Back to Tape
            </div>
          </div>
        )}

        {/* SCREEN 3: SAFE 1-TAP YES / NO CONFIRMATION */}
        {screen === 'confirm' && confirmation && (
          <div className="flex h-full flex-col justify-between p-1">
            <div className="rounded-lg border-2 border-[#3eff8b] bg-[#3eff8b]/5 p-3">
              <div className="text-[10px] text-[#3eff8b]/75">
                CONFIRM ACTION [{confirmation.source}] · PAPER TRADING SAFETY GATE
              </div>
              <div className="mt-1 text-base font-bold text-[#88ffba]">{confirmation.headline}</div>
              <div className="mt-1 text-xs text-[#3eff8b]/90">{confirmation.subline}</div>
            </div>
            <div className="space-y-1.5 rounded-lg border border-[#3eff8b]/45 p-2">
              {CONFIRM_ITEMS.map((item, i) => (
                <div
                  key={item}
                  className={`rounded px-3 py-1.5 text-xs ${
                    i === confirmIdx
                      ? 'border border-[#3eff8b] bg-[#3eff8b]/20 font-bold text-[#94ffc2]'
                      : 'text-[#3eff8b]/70'
                  }`}
                >
                  {i === confirmIdx ? '▶ ' : '  '}
                  {item}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SCREEN 4: G2 VOICE COMMAND */}
        {screen === 'voice' && (
          <div className="flex h-full flex-col justify-between p-1">
            <div className="rounded-lg border-2 border-[#3eff8b] bg-[#3eff8b]/5 p-3">
              <div className="text-xs font-bold">TAPEGLASS VOICE COMMAND (G2 4-MIC PCM)</div>
              <div className="mt-2 text-xs">
                MIC LEVEL: [{'|'.repeat(Math.max(2, Math.round(voiceRms * 22))).padEnd(22, '.')}]
              </div>
              <div className="mt-2 text-xs text-[#88ffba]">
                {voiceTranscript
                  ? `HEARD: "${voiceTranscript}"`
                  : 'SAY: "Move $500 from spot to margin" or "Buy $500 SOL"'}
              </div>
            </div>
            <div className="text-[11px] text-[#3eff8b]/75">
              Voice phrases always stage a safe 1-tap YES / NO confirmation before execution.
            </div>
          </div>
        )}
      </div>

      {/* R1 Ring & G2 Temple Gesture Simulator Controls */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        <button
          onClick={() => onRingScroll(-1)}
          className="rounded-lg border border-emerald-500/30 bg-emerald-950/60 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/70"
        >
          ▲ Ring / Swipe Up
        </button>
        <button
          onClick={() => onRingScroll(1)}
          className="rounded-lg border border-emerald-500/30 bg-emerald-950/60 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/70"
        >
          ▼ Ring / Swipe Down
        </button>
        <button
          onClick={onTap}
          className="rounded-lg bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-neutral-950 hover:bg-emerald-300"
        >
          ● Temple Tap (Click)
        </button>
        <button
          onClick={onDoubleTap}
          className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
        >
          ●● Double-Tap (Back)
        </button>
        <button
          onClick={onToggleMenu}
          className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
        >
          ☰ G2 Context Menu
        </button>
        <button
          onClick={onVoicePress}
          className="rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
        >
          🎙 Long-Press Voice
        </button>
      </div>
    </div>
  );
};
