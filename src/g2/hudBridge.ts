import {
  AudioInputSource,
  CreateStartUpPageContainer,
  ImageContainerProperty,
  ImageRawDataUpdate,
  ListContainerProperty,
  ListItemContainerProperty,
  MenuContainerProperty,
  MenuItemProperty,
  OsEventTypeList,
  RebuildPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
  validateEvenHubPageContainer,
  waitForEvenAppBridge,
  type EvenAppBridge,
  type EvenHubEvent,
} from '@evenrealities/even_hub_sdk';
import {
  SYMBOLS,
  computePortfolioMetrics,
  fmtPrice,
  fmtSignedUsd,
  renderSparklineMatrix,
} from '../core/engine';
import type {
  HudScreen,
  MarketQuote,
  PaperPortfolio,
  PendingConfirmation,
  SymbolCode,
} from '../core/types';

export const MENU_IDS = {
  BUY_500: 1,
  MOVE_MARGIN: 2,
  TAKE_PROFIT: 3,
  ARM_ALERT: 4,
  TELEGRAM_PNL: 5,
  VOICE_CMD: 6,
} as const;

export const DETAIL_ACTIONS = [
  'Buy +$500 (Paper)',
  'Move $500 Spot -> Margin',
  'Take Profit 50%',
  'Arm +2% Price Alert',
  'Send PnL to Telegram',
  'Back to Watchlist Tape',
];

export const CONFIRM_ITEMS = [
  'YES — Execute Paper Action',
  'NO — Cancel & Return',
];

function buildContextMenu(): MenuContainerProperty {
  return new MenuContainerProperty({
    menuItems: [
      new MenuItemProperty({ itemID: MENU_IDS.BUY_500, itemName: 'Buy +$500 Paper' }),
      new MenuItemProperty({ itemID: MENU_IDS.MOVE_MARGIN, itemName: 'Move $500 Spot->Margin' }),
      new MenuItemProperty({ itemID: MENU_IDS.TAKE_PROFIT, itemName: 'Take Profit 50%' }),
      new MenuItemProperty({ itemID: MENU_IDS.ARM_ALERT, itemName: 'Arm +2% Price Alert' }),
      new MenuItemProperty({ itemID: MENU_IDS.TELEGRAM_PNL, itemName: 'Send PnL to Telegram' }),
      new MenuItemProperty({ itemID: MENU_IDS.VOICE_CMD, itemName: 'Voice Trade Command' }),
    ],
  });
}

export function formatTapeHeader(
  portfolio: PaperPortfolio,
  quotes: Record<SymbolCode, MarketQuote>
): string {
  const m = computePortfolioMetrics(portfolio, quotes);
  const src = quotes.BTC.source === 'BINANCE_LIVE' ? 'LIVE' : 'FEED';
  return `TAPEGLASS  EQ $${Math.round(m.totalEquityUsd).toLocaleString('en-US')}  ${fmtSignedUsd(m.totalPnlUsd)}  [${src}]`;
}

export function formatPositionSummary(
  symbol: SymbolCode,
  portfolio: PaperPortfolio,
  quotes: Record<SymbolCode, MarketQuote>
): string {
  const q = quotes[symbol];
  const pos = portfolio.positions[symbol];
  const uPnl = pos.qty * (q.price - pos.entryPrice);
  const pct = q.change24hPct >= 0 ? `+${q.change24hPct.toFixed(1)}%` : `${q.change24hPct.toFixed(1)}%`;
  return [
    `${symbol}/USDT ${fmtPrice(q.price)} (${pct})`,
    `POS: ${pos.qty.toFixed(3)} | AVG ${fmtPrice(pos.entryPrice)}`,
    `uPnL: ${fmtSignedUsd(uPnl)} | SPOT $${Math.round(portfolio.spotUsd)}`,
  ].join('\n');
}

export function formatWatchlistItems(quotes: Record<SymbolCode, MarketQuote>): string[] {
  return SYMBOLS.map((sym) => {
    const q = quotes[sym];
    const pct = q.change24hPct >= 0 ? `+${q.change24hPct.toFixed(1)}%` : `${q.change24hPct.toFixed(1)}%`;
    return `${sym.padEnd(4, ' ')} ${fmtPrice(q.price).padStart(8, ' ')}  ${pct}`;
  });
}

export function buildTapePagePayload(
  selectedSymbol: SymbolCode,
  portfolio: PaperPortfolio,
  quotes: Record<SymbolCode, MarketQuote>
) {
  const textObject = [
    new TextContainerProperty({
      containerID: 1,
      containerName: 'hdr_bar',
      xPosition: 0,
      yPosition: 0,
      width: 576,
      height: 40,
      borderWidth: 1,
      borderColor: 5,
      borderRadius: 4,
      paddingLength: 4,
      textColor: 4,
      isEventCapture: 0,
      content: formatTapeHeader(portfolio, quotes),
    }),
    new TextContainerProperty({
      containerID: 4,
      containerName: 'pos_card',
      xPosition: 352,
      yPosition: 152,
      width: 220,
      height: 96,
      borderWidth: 1,
      borderColor: 5,
      borderRadius: 6,
      paddingLength: 4,
      textColor: 3,
      isEventCapture: 0,
      content: formatPositionSummary(selectedSymbol, portfolio, quotes),
    }),
    new TextContainerProperty({
      containerID: 5,
      containerName: 'ftr_hint',
      xPosition: 0,
      yPosition: 252,
      width: 576,
      height: 34,
      textColor: 2,
      isEventCapture: 0,
      content: 'SCROLL:Asset  TAP:Trade  MENU:Quick Actions  2xTAP:Exit',
    }),
  ];

  const listObject = [
    new ListContainerProperty({
      containerID: 2,
      containerName: 'tape_list',
      xPosition: 0,
      yPosition: 44,
      width: 344,
      height: 204,
      borderWidth: 1,
      borderColor: 6,
      borderRadius: 6,
      paddingLength: 4,
      isEventCapture: 1,
      itemContainer: new ListItemContainerProperty({
        itemCount: SYMBOLS.length,
        itemWidth: 330,
        isItemSelectBorderEn: 1,
        itemName: formatWatchlistItems(quotes),
      }),
    }),
  ];

  const imageObject = [
    new ImageContainerProperty({
      containerID: 3,
      containerName: 'spark_img',
      xPosition: 352,
      yPosition: 44,
      width: 220,
      height: 104,
    }),
  ];

  const payload = {
    containerTotalNum: 5,
    textObject,
    listObject,
    imageObject,
    menuObject: buildContextMenu(),
  };

  return payload;
}

export function buildDetailPagePayload(
  selectedSymbol: SymbolCode,
  portfolio: PaperPortfolio,
  quotes: Record<SymbolCode, MarketQuote>
) {
  const q = quotes[selectedSymbol];
  const pos = portfolio.positions[selectedSymbol];
  const uPnl = pos.qty * (q.price - pos.entryPrice);

  return {
    containerTotalNum: 4,
    textObject: [
      new TextContainerProperty({
        containerID: 11,
        containerName: 'det_hdr',
        xPosition: 0,
        yPosition: 0,
        width: 576,
        height: 44,
        borderWidth: 1,
        borderColor: 6,
        borderRadius: 4,
        paddingLength: 4,
        textColor: 4,
        isEventCapture: 0,
        content: `${selectedSymbol}/USDT ${fmtPrice(q.price)} | POS ${pos.qty.toFixed(3)} | uPnL ${fmtSignedUsd(uPnl)}`,
      }),
      new TextContainerProperty({
        containerID: 14,
        containerName: 'det_meta',
        xPosition: 352,
        yPosition: 156,
        width: 220,
        height: 128,
        borderWidth: 1,
        borderColor: 5,
        borderRadius: 6,
        paddingLength: 4,
        textColor: 3,
        isEventCapture: 0,
        content: [
          `24H H: ${fmtPrice(q.high24h)}`,
          `24H L: ${fmtPrice(q.low24h)}`,
          `SPOT:  $${Math.round(portfolio.spotUsd)}`,
          `MARG:  $${Math.round(portfolio.marginUsd)}`,
        ].join('\n'),
      }),
    ],
    listObject: [
      new ListContainerProperty({
        containerID: 12,
        containerName: 'det_acts',
        xPosition: 0,
        yPosition: 48,
        width: 344,
        height: 236,
        borderWidth: 1,
        borderColor: 6,
        borderRadius: 6,
        paddingLength: 4,
        isEventCapture: 1,
        itemContainer: new ListItemContainerProperty({
          itemCount: DETAIL_ACTIONS.length,
          itemWidth: 330,
          isItemSelectBorderEn: 1,
          itemName: DETAIL_ACTIONS,
        }),
      }),
    ],
    imageObject: [
      new ImageContainerProperty({
        containerID: 13,
        containerName: 'det_spark',
        xPosition: 352,
        yPosition: 48,
        width: 220,
        height: 104,
      }),
    ],
    menuObject: buildContextMenu(),
  };
}

export function buildConfirmPagePayload(confirmation: PendingConfirmation) {
  return {
    containerTotalNum: 2,
    textObject: [
      new TextContainerProperty({
        containerID: 21,
        containerName: 'cnf_box',
        xPosition: 16,
        yPosition: 16,
        width: 544,
        height: 124,
        borderWidth: 2,
        borderColor: 12,
        borderRadius: 8,
        paddingLength: 8,
        textColor: 4,
        isEventCapture: 0,
        content: `CONFIRM ACTION [${confirmation.source}]\n${confirmation.headline}\n${confirmation.subline}`,
      }),
    ],
    listObject: [
      new ListContainerProperty({
        containerID: 22,
        containerName: 'cnf_list',
        xPosition: 16,
        yPosition: 152,
        width: 544,
        height: 120,
        borderWidth: 1,
        borderColor: 8,
        borderRadius: 6,
        paddingLength: 6,
        isEventCapture: 1,
        itemContainer: new ListItemContainerProperty({
          itemCount: CONFIRM_ITEMS.length,
          itemWidth: 520,
          isItemSelectBorderEn: 1,
          itemName: CONFIRM_ITEMS,
        }),
      }),
    ],
    menuObject: buildContextMenu(),
  };
}

export function buildVoicePagePayload(transcript: string, rmsLevel: number) {
  const bars = '|'.repeat(Math.max(1, Math.min(20, Math.round(rmsLevel * 20)))).padEnd(20, '.');
  return {
    containerTotalNum: 2,
    textObject: [
      new TextContainerProperty({
        containerID: 31,
        containerName: 'vox_box',
        xPosition: 16,
        yPosition: 16,
        width: 544,
        height: 156,
        borderWidth: 2,
        borderColor: 10,
        borderRadius: 8,
        paddingLength: 8,
        textColor: 4,
        isEventCapture: 0,
        content: [
          'TAPEGLASS VOICE COMMAND (G2 4-MIC ARRAY)',
          `MIC LEVEL: [${bars}]`,
          transcript ? `HEARD: "${transcript}"` : 'SAY: "Move 500 to margin" or "Buy 500 SOL"',
        ].join('\n'),
      }),
    ],
    listObject: [
      new ListContainerProperty({
        containerID: 32,
        containerName: 'vox_opts',
        xPosition: 16,
        yPosition: 184,
        width: 544,
        height: 92,
        borderWidth: 1,
        borderColor: 6,
        borderRadius: 6,
        paddingLength: 4,
        isEventCapture: 1,
        itemContainer: new ListItemContainerProperty({
          itemCount: 2,
          itemWidth: 520,
          isItemSelectBorderEn: 1,
          itemName: ['Quick: Move $500 Spot -> Margin', 'Cancel Voice & Return'],
        }),
      }),
    ],
    menuObject: buildContextMenu(),
  };
}

async function matrixToPngBytes(
  matrix: Uint8Array,
  width: number,
  height: number
): Promise<Uint8Array | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(width, height);
  for (let i = 0; i < matrix.length; i++) {
    const shade = Math.min(255, matrix[i] * 17);
    const o = i * 4;
    img.data[o] = shade;
    img.data[o + 1] = shade;
    img.data[o + 2] = shade;
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return null;
  return new Uint8Array(await blob.arrayBuffer());
}

export interface G2BridgeCallbacks {
  onSelectIndex: (idx: number) => void;
  onListClick: (idx: number, containerName: string) => void;
  onMenuAction: (menuItemId: number) => void;
  onDoubleClick: () => void;
  onLongPress: () => void;
  onAudioLevel: (rms: number) => void;
}

export class TapeGlassG2Controller {
  private bridge: EvenAppBridge | null = null;
  private initialized = false;
  private imageInFlight = false;
  private unsubscribe: (() => void) | null = null;

  async connect(callbacks: G2BridgeCallbacks): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    // Detect Even Host WebView (Flutter InAppWebView or Simulator bridge)
    const win = window as unknown as Record<string, unknown>;
    const hasHostBridge = Boolean(win.flutter_inappwebview || win.EvenAppBridge || win.__evenAppBridge);
    if (!hasHostBridge) {
      return false;
    }

    try {
      const bridge = await Promise.race([
        waitForEvenAppBridge(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
      ]);
      if (!bridge) return false;
      this.bridge = bridge;

      this.unsubscribe = bridge.onEvenHubEvent((event: EvenHubEvent) => {
        if (event.menuItemClickEvent?.itemID) {
          callbacks.onMenuAction(event.menuItemClickEvent.itemID);
          return;
        }
        if (event.audioEvent?.audioPcm?.length) {
          const pcm = event.audioEvent.audioPcm;
          let sumSq = 0;
          const samples = Math.floor(pcm.length / 2);
          for (let i = 0; i < samples; i++) {
            const lo = pcm[i * 2];
            const hi = pcm[i * 2 + 1];
            const raw = (hi << 8) | lo;
            const signed = raw >= 32768 ? raw - 65536 : raw;
            const norm = signed / 32768;
            sumSq += norm * norm;
          }
          const rms = samples > 0 ? Math.min(1, Math.sqrt(sumSq / samples) * 4) : 0;
          callbacks.onAudioLevel(rms);
          return;
        }
        if (event.listEvent) {
          const evType = event.listEvent.eventType;
          const idx = event.listEvent.currentSelectItemIndex ?? 0;
          const cname = event.listEvent.containerName || '';
          if (evType === OsEventTypeList.DOUBLE_CLICK_EVENT) {
            callbacks.onDoubleClick();
          } else if (
            evType === OsEventTypeList.SCROLL_TOP_EVENT ||
            evType === OsEventTypeList.SCROLL_BOTTOM_EVENT
          ) {
            callbacks.onSelectIndex(idx);
          } else if (evType === OsEventTypeList.CLICK_EVENT || evType === undefined) {
            callbacks.onListClick(idx, cname);
          }
          return;
        }
        if (event.sysEvent) {
          if (event.sysEvent.eventType === OsEventTypeList.DOUBLE_CLICK_EVENT) {
            callbacks.onDoubleClick();
          } else if (event.sysEvent.eventType === OsEventTypeList.LONG_PRESS_EVENT) {
            callbacks.onLongPress();
          }
        }
      });

      return true;
    } catch {
      return false;
    }
  }

  isConnected(): boolean {
    return this.bridge !== null;
  }

  async renderScreen(params: {
    screen: HudScreen;
    selectedSymbol: SymbolCode;
    portfolio: PaperPortfolio;
    quotes: Record<SymbolCode, MarketQuote>;
    confirmation: PendingConfirmation | null;
    voiceTranscript: string;
    voiceRms: number;
  }): Promise<void> {
    if (!this.bridge) return;
    const { screen, selectedSymbol, portfolio, quotes, confirmation, voiceTranscript, voiceRms } =
      params;

    const payload =
      screen === 'confirm' && confirmation
        ? buildConfirmPagePayload(confirmation)
        : screen === 'detail'
          ? buildDetailPagePayload(selectedSymbol, portfolio, quotes)
          : screen === 'voice'
            ? buildVoicePagePayload(voiceTranscript, voiceRms)
            : buildTapePagePayload(selectedSymbol, portfolio, quotes);

    const check = validateEvenHubPageContainer(payload);
    if (!check.valid) return;

    if (!this.initialized) {
      await this.bridge.createStartUpPageContainer(new CreateStartUpPageContainer(payload));
      this.initialized = true;
    } else {
      await this.bridge.rebuildPageContainer(new RebuildPageContainer(payload));
    }

    if (screen === 'tape' || screen === 'detail') {
      await this.pushSparkline(
        screen === 'tape' ? 3 : 13,
        screen === 'tape' ? 'spark_img' : 'det_spark',
        quotes[selectedSymbol].klines,
        portfolio.positions[selectedSymbol].entryPrice
      );
    }
  }

  async updateHeaderText(text: string): Promise<void> {
    if (!this.bridge || !this.initialized) return;
    await this.bridge.textContainerUpgrade(
      new TextContainerUpgrade({
        containerID: 1,
        containerName: 'hdr_bar',
        content: text,
        textColor: 4,
      })
    );
  }

  async pushSparkline(
    containerID: number,
    containerName: string,
    klines: number[],
    entryPrice: number
  ): Promise<void> {
    if (!this.bridge || this.imageInFlight) return;
    this.imageInFlight = true;
    try {
      const matrix = renderSparklineMatrix(klines, entryPrice, 220, 104);
      const png = await matrixToPngBytes(matrix, 220, 104);
      if (!png) return;
      await this.bridge.updateImageRawData(
        new ImageRawDataUpdate({
          containerID,
          containerName,
          imageData: Array.from(png),
        })
      );
    } finally {
      this.imageInFlight = false;
    }
  }

  async setMicActive(enabled: boolean): Promise<void> {
    if (!this.bridge) return;
    try {
      await this.bridge.audioControl(enabled, AudioInputSource.Glasses);
    } catch {
      try {
        await this.bridge.audioControl(enabled, AudioInputSource.Phone);
      } catch {
        // ignore if simulator mic not attached
      }
    }
  }

  async requestSafeExit(): Promise<void> {
    if (!this.bridge) return;
    await this.bridge.shutDownPageContainer(1);
  }

  dispose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }
}
