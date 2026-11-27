export type SymbolCode = 'BTC' | 'ETH' | 'SOL' | 'TON' | 'BNB';

export interface MarketQuote {
  symbol: SymbolCode;
  pair: string;
  price: number;
  change24hPct: number;
  high24h: number;
  low24h: number;
  klines: number[]; // 24 hourly close prices
  source: 'BINANCE_LIVE' | 'SIMULATED_FEED';
  updatedAt: string;
}

export interface PaperPosition {
  symbol: SymbolCode;
  qty: number;
  entryPrice: number;
  stopLoss?: number;
}

export interface PriceAlert {
  id: string;
  symbol: SymbolCode;
  direction: 'ABOVE' | 'BELOW';
  targetPrice: number;
  triggered: boolean;
  createdAt: string;
}

export interface ExecutionRecord {
  id: string;
  timestamp: string;
  action: string;
  symbol?: SymbolCode;
  amountUsd: number;
  price?: number;
  detail: string;
  telegramSent?: boolean;
}

export type PendingActionKind =
  | 'BUY_PAPER'
  | 'SELL_HALF'
  | 'TRANSFER_SPOT_TO_MARGIN'
  | 'TRANSFER_MARGIN_TO_SPOT'
  | 'SET_ALERT_UP_2PCT'
  | 'SEND_TELEGRAM_DIGEST';

export interface PendingConfirmation {
  id: string;
  kind: PendingActionKind;
  symbol: SymbolCode;
  amountUsd: number;
  headline: string;
  subline: string;
  source: 'MENU' | 'VOICE' | 'COMPANION';
}

export interface TelegramConfig {
  botToken: string;
  chatId: string;
  autoSendExecutions: boolean;
}

export interface PaperPortfolio {
  spotUsd: number;
  marginUsd: number;
  realizedPnlUsd: number;
  positions: Record<SymbolCode, PaperPosition>;
  alerts: PriceAlert[];
  executions: ExecutionRecord[];
}

export type HudScreen = 'tape' | 'detail' | 'confirm' | 'voice';
