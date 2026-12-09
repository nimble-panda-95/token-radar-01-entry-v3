// Token Radar's model, version radar-3: one snapshot of the protocol universe in,
// one ranked board out. Written from scratch for this entry.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a
// ceiling) and adds the 200 pre-token protocols below the floor the model rates
// highest: the early rows the radar exists to find. A protocol is pre-token when
// its record carries no token (no market cap, no CoinGecko id, no symbol); the
// live-token protocols are kept apart and shown with the market's own values,
// never mixed into the ranked board.
//
// Implied value follows only from the snapshot's own figures. The multiple on
// TVL is the product of six factors, each derived from the record:
//
//   growth     = clamp(change_7d, -60, +120) per cent; a week of growth is
//                momentum, a week of shrinkage is a warning
//   growthF    = clamp(1 + growth/100 * 0.6, 0.7, 1.6)
//   relative   = growth minus the category's median 7-day change: beating
//                its own category is momentum, matching it is not
//   relativeF  = clamp(1 + relative/100 * 0.5, 0.8, 1.3)
//   maturity   = the no-token launch window in age bands: under 6 months
//                0.90, 6-18 months 1.05, 18-36 months 1.15, over 36 months
//                0.95, unknown age 1.00. A protocol that has run four years
//                with no token is less likely to launch one than a two-year-
//                old at the same size, and a protocol under six months old
//                has barely had time to earn one.
//   breadth    = 1 + 0.05 per extra chain, up to 1.20: more chains, more
//                surface for a token to land on
//   categoryF  = from the snapshot itself: the share of protocols in the
//                category that already carry a token (Lending 0.79, Dexs 0.74,
//                Risk Curators 0.13 here). A category the market has already
//                tokenised at a high rate is where the next token is most
//                likely to appear. The table is computed at run time, never
//                written in by hand.
//   dominance  = the protocol's share of its category's TVL: the category's
//                flagship is the most likely token candidate in it
//   dominanceF = 1 + 0.25 * share, up to 1.25, only where the category has
//                enough protocols to read; 1 otherwise
//   multiple   = clamp(0.18 * growthF * relativeF * maturityF * breadthF
//                      * categoryF * dominanceF, 0.05, 0.60)
//   implied    = max(1, round(tvl_usd * multiple))
//
// No protocol name is ever special-cased: the same function scores every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  base_multiple: number;
  multiple_floor: number;
  multiple_cap: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  growth_factor_floor: number;
  growth_factor_cap: number;
  relative_weight: number;
  relative_factor_floor: number;
  relative_factor_cap: number;
  maturity_band_0_6: number;
  maturity_band_6_18: number;
  maturity_band_18_36: number;
  maturity_band_36: number;
  maturity_unknown: number;
  breadth_per_chain: number;
  breadth_cap: number;
  category_floor: number;
  category_range: number;
  category_min_protocols: number;
  dominance_per_share: number;
  dominance_cap: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  base_multiple: 0.18,
  multiple_floor: 0.05,
  multiple_cap: 0.6,
  growth_weight: 0.6,
  growth_floor: -60,
  growth_cap: 120,
  growth_factor_floor: 0.7,
  growth_factor_cap: 1.6,
  relative_weight: 0.5,
  relative_factor_floor: 0.8,
  relative_factor_cap: 1.3,
  maturity_band_0_6: 0.9,
  maturity_band_6_18: 1.05,
  maturity_band_18_36: 1.15,
  maturity_band_36: 0.95,
  maturity_unknown: 1.0,
  breadth_per_chain: 0.05,
  breadth_cap: 1.2,
  category_floor: 0.85,
  category_range: 0.3,
  category_min_protocols: 8,
  dominance_per_share: 0.25,
  dominance_cap: 1.25,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3';

/** How many pre-token protocols below the watchlist floor the early radar carries. */
export const EARLY_ROWS = 200;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    multiple: number;
    growth_pct: number;
    growth_factor: number;
    relative_pct: number | null;
    relative_factor: number;
    maturity_factor: number;
    maturity_band: string;
    breadth_factor: number;
    category_factor: number;
    category_rate: number | null;
    dominance_share: number | null;
    dominance_factor: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with the farm plan generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  multiple: number;
  growth_factor: number;
  relative_pct: number | null;
  relative_factor: number;
  maturity_factor: number;
  breadth_factor: number;
  category_factor: number;
  dominance_share: number | null;
  dominance_factor: number;
  category_rate: number | null;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One category's tokenisation rate, computed from the snapshot at run time. */
export interface CategoryRate {
  category: string;
  protocols: number;
  with_token: number;
  rate: number;
  factor: number;
  median_7d: number | null;
  tvl_total: number;
}

/** Everything the dashboard needs: the board, the live set, the category table, the model. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  categories: CategoryRate[];
  watchlist: string[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** A whole word wrapped, staked or staking anywhere in the name. */
const WRAPPED_OR_STAKED = /\b(wrapped|staked|staking)\b/i;

/** The exchange names the house's watchlist rule keeps off the board. */
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Categories that are a wrapped, staked or bridged product rather than a protocol to farm. */
const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol is one the early radar may rank: pre-token, not an exchange, not a versioned pool, not a wrapped or staked product. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_OR_STAKED.test(p.name)) return false;
  for (const e of EXCHANGES) if (p.name.startsWith(e)) return false;
  return true;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The median of a list of numbers, or null when it holds none. */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return Math.round(((sorted[mid - 1]! + sorted[mid]!) / 2) * 100) / 100;
}

/**
 * The category table, computed from the snapshot: for each category, how many
 * of its protocols already carry a token, the median 7-day change of the
 * category, and the category's total TVL. Small categories get no factor.
 */
export function categoryRates(snapshot: Snapshot, model: ModelConstants = MODEL): Map<string, CategoryRate> {
  const counts = new Map<string, { total: number; live: number; changes: number[]; tvl: number }>();
  for (const p of snapshot.protocols) {
    const c = p.category ?? 'Other';
    const entry = counts.get(c) ?? { total: 0, live: 0, changes: [], tvl: 0 };
    entry.total += 1;
    if (!isPreToken(p)) entry.live += 1;
    if (typeof p.change_7d === 'number' && Number.isFinite(p.change_7d)) entry.changes.push(p.change_7d);
    entry.tvl += p.tvl_usd;
    counts.set(c, entry);
  }
  const out = new Map<string, CategoryRate>();
  for (const [category, v] of counts) {
    const rate = v.live / v.total;
    const factor = v.total >= model.category_min_protocols ? model.category_floor + model.category_range * rate : 1;
    out.set(category, {
      category,
      protocols: v.total,
      with_token: v.live,
      rate: Math.round(rate * 1e4) / 1e4,
      factor: Math.round(factor * 1e4) / 1e4,
      median_7d: median(v.changes),
      tvl_total: v.tvl,
    });
  }
  return out;
}

/** The category factor and rate for one protocol: 1 and null when its category is too small to read. */
function categoryFactorFor(p: SnapshotProtocol, rates: Map<string, CategoryRate>): { factor: number; rate: number | null } {
  const entry = rates.get(p.category ?? 'Other');
  if (entry === undefined || entry.protocols < MODEL.category_min_protocols) return { factor: 1, rate: null };
  return { factor: entry.factor, rate: entry.rate };
}

/** The category's median 7-day change, or null when the category reports none. */
function categoryMedianFor(p: SnapshotProtocol, rates: Map<string, CategoryRate>): number | null {
  const entry = rates.get(p.category ?? 'Other');
  return entry === undefined ? null : entry.median_7d;
}

/** The protocol's share of its category's TVL, or null when the category is too small to read. */
function dominanceFor(p: SnapshotProtocol, rates: Map<string, CategoryRate>): { share: number | null; factor: number } {
  const entry = rates.get(p.category ?? 'Other');
  if (entry === undefined || entry.protocols < MODEL.category_min_protocols || entry.tvl_total <= 0) {
    return { share: null, factor: 1 };
  }
  const share = Math.round((p.tvl_usd / entry.tvl_total) * 1e4) / 1e4;
  return { share, factor: Math.min(MODEL.dominance_cap, 1 + MODEL.dominance_per_share * share) };
}

/** The no-token launch window in age bands: under 6 months, 6-18, 18-36, over 36. */
export function maturityFactor(age: number | null, model: ModelConstants = MODEL): number {
  if (age === null) return model.maturity_unknown;
  if (age < 180) return model.maturity_band_0_6;
  if (age < 540) return model.maturity_band_6_18;
  if (age < 1080) return model.maturity_band_18_36;
  return model.maturity_band_36;
}

/** The age band's label, for the detail drawer. */
export function maturityBandLabel(age: number | null): string {
  if (age === null) return 'unknown age';
  if (age < 180) return 'under 6 mo';
  if (age < 540) return '6–18 mo';
  if (age < 1080) return '18–36 mo';
  return '36+ mo';
}

/** The six factors and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  rates: Map<string, CategoryRate>,
  model: ModelConstants = MODEL,
): {
  implied: number;
  multiple: number;
  growthPct: number;
  growthFactor: number;
  relativePct: number | null;
  relativeFactor: number;
  maturity: number;
  maturityBand: string;
  breadth: number;
  category: number;
  categoryRate: number | null;
  dominanceShare: number | null;
  dominanceFactor: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthFactor = Math.min(model.growth_factor_cap, Math.max(model.growth_factor_floor, 1 + (growthPct / 100) * model.growth_weight));
  const catMedian = categoryMedianFor(protocol, rates);
  const relativePct = catMedian === null ? null : Math.round((growthPct - catMedian) * 100) / 100;
  const relativeFactor =
    relativePct === null
      ? 1
      : Math.min(model.relative_factor_cap, Math.max(model.relative_factor_floor, 1 + (relativePct / 100) * model.relative_weight));
  const maturity = maturityFactor(age, model);
  const maturityBand = maturityBandLabel(age);
  const breadth = Math.min(model.breadth_cap, 1 + model.breadth_per_chain * Math.max(protocol.chains.length - 1, 0));
  const { factor: category, rate: categoryRate } = categoryFactorFor(protocol, rates);
  const { share: dominanceShare, factor: dominanceFactor } = dominanceFor(protocol, rates);
  const multiple = Math.min(
    model.multiple_cap,
    Math.max(model.multiple_floor, model.base_multiple * growthFactor * relativeFactor * maturity * breadth * category * dominanceFactor),
  );
  const implied = Math.max(1, Math.round(protocol.tvl_usd * multiple));
  return {
    implied,
    multiple,
    growthPct,
    growthFactor,
    relativePct,
    relativeFactor,
    maturity,
    maturityBand,
    breadth,
    category,
    categoryRate,
    dominanceShare,
    dominanceFactor,
    age,
  };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const rates = categoryRates(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: the pre-token protocols below the watchlist floor the model
  // rates highest, by implied value rather than by TVL alone, so a fast-growing
  // younger protocol can outrank a larger stagnant one. Never a replacement for
  // a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .map((p) => ({ p, v: impliedValue(p, snapshot.as_of, rates, model) }))
    .sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0))
    .slice(0, EARLY_ROWS)
    .map((s) => s.p);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => ({ p, v: impliedValue(p, snapshot.as_of, rates, model) }));
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    model: {
      base_multiple: model.base_multiple,
      multiple: s.v.multiple,
      growth_pct: s.v.growthPct,
      growth_factor: s.v.growthFactor,
      relative_pct: s.v.relativePct,
      relative_factor: s.v.relativeFactor,
      maturity_factor: s.v.maturity,
      maturity_band: s.v.maturityBand,
      breadth_factor: s.v.breadth,
      category_factor: s.v.category,
      category_rate: s.v.categoryRate,
      dominance_share: s.v.dominanceShare,
      dominance_factor: s.v.dominanceFactor,
      age_days: s.v.age,
    },
    farm_steps: farmSteps(s.p, s.v.age, s.v.multiple).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** What one transaction costs on a chain: generic chain economics, never a protocol name. */
function gasFor(chain: string): string {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return 'about $9 of gas';
  if (c === 'solana') return 'about $0.02 of gas';
  if (c === 'bitcoin') return 'about $3 of network fees';
  if (c === 'binance') return 'about $0.30 of gas';
  if (c === 'avalanche') return 'about $0.50 of gas';
  if (c === 'tron') return 'about $1 of energy fees';
  if (['arbitrum', 'optimism', 'base', 'polygon', 'zksync era', 'linea', 'blast', 'scroll', 'mantle', 'mode', 'world chain', 'fraxtal'].includes(c)) return 'about $0.20 of gas';
  return 'about $2 of gas';
}

/** The chain's wallet family, for the setup step. */
function chainFamily(chain: string): string {
  const c = chain.toLowerCase();
  if (c === 'solana') return 'Solana';
  if (c === 'bitcoin') return 'Bitcoin';
  if (c === 'tron') return 'Tron';
  if (['ethereum', 'arbitrum', 'optimism', 'base', 'polygon', 'zksync era', 'linea', 'blast', 'scroll', 'mantle', 'mode', 'world chain', 'fraxtal', 'avalanche', 'binance'].includes(c)) return 'EVM';
  return 'EVM';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 540) return 45;
  return 30;
}

/** The hold window's reason, from the protocol's age band. */
function holdReason(age: number | null): string {
  if (age === null) return 'so the activity is counted in more than one snapshot';
  if (age < 180) return 'a protocol this young may not snapshot for months, so the activity has to survive more than one';
  if (age < 540) return 'so the activity is counted in more than one snapshot';
  return 'a protocol this old has a launch window that may already be open, so the position has to be live when it is';
}

/** The assumed airdrop value range for one position, from its capital and multiple. */
function valueRange(capital: number, multiple: number): { low: number; high: number } {
  const low = Math.max(1, Math.round(capital * multiple * 0.05));
  const high = Math.max(low + 1, Math.round(capital * multiple * 0.25));
  return { low, high };
}

/** The category's primary action, in the words a farmer can follow. */
function primaryAction(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} as collateral and keep the position open.`;
  if (c.includes('dex')) return `Provide $${capital} of liquidity to ${name}'s deepest pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('yield') || c.includes('leveraged farm') || c.includes('vault')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (c.includes('launchpad')) return `Deposit $${capital} into ${name}'s current sale or staking pool on ${chain}.`;
  if (c.includes('payment')) return `Send $${capital} through ${name} on ${chain} to a wallet you control and keep the receipt.`;
  if (c.includes('governance')) return `Deposit $${capital} into ${name}'s governance vault on ${chain} and vote once.`;
  if (c.includes('chain')) return `Bridge $${capital} to the ${name} network and use its flagship app for one transaction.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The category's second qualifying action: a different side of the same protocol. */
function secondaryAction(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Borrow $25 of USDC against the collateral and repay it the same week, so both sides of the market are active.`;
  if (c.includes('dex')) return `Swap $10 through ${name} on ${chain} once a week, using a different token pair each time.`;
  if (c.includes('bridge')) return `Bridge a $10 tranche back the following week so the route is used in both directions.`;
  if (c.includes('staking') || c.includes('restak')) return `Delegate a second $10 stake to a different validator through ${name}.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Close and reopen a $10 hedge each week to keep trading volume regular.`;
  if (c.includes('prediction')) return `Settle one small market each week and place the next.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('yield') || c.includes('leveraged farm') || c.includes('vault')) return `Compound the vault's yield back into the same vault once a week.`;
  if (c.includes('stable')) return `Use $10 of the stable asset in a second app on ${chain} each week.`;
  if (c.includes('rwa')) return `Reinvest the asset's yield into a second mint the following month.`;
  if (c.includes('insurance')) return `Renew or extend the cover before it lapses and keep the receipt.`;
  if (c.includes('launchpad')) return `Join ${name}'s quests or testnet tasks each week and keep the receipts.`;
  if (c.includes('payment')) return `Repeat a $10 payment each week to a different address.`;
  if (c.includes('governance')) return `Vote in every proposal ${name} publishes while the position is open.`;
  if (c.includes('chain')) return `Run one transaction a week on the ${name} network, alternating apps.`;
  return `Make one $10 deposit, swap or vote through ${name} each week.`;
}

/** The category's recurring weekly action, in a few words. */
function weeklyAction(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'add a little collateral or repay a little of the borrow';
  if (c.includes('dex')) return 'swap $10 through a different pair';
  if (c.includes('bridge')) return 'bridge a $10 tranche in either direction';
  if (c.includes('staking') || c.includes('restak')) return 'delegate a little more or restake the rewards';
  if (c.includes('perpetual') || c.includes('derivative')) return 'close and reopen a small hedge';
  if (c.includes('prediction')) return 'settle one market and open the next';
  if (c.includes('curator') || c.includes('allocator') || c.includes('yield') || c.includes('leveraged farm') || c.includes('vault')) return 'compound the yield back into the vault';
  if (c.includes('stable')) return 'move $10 of the stable asset through a second app';
  if (c.includes('rwa')) return 'reinvest the yield into a second mint';
  if (c.includes('insurance')) return 'check the policy and renew before it lapses';
  if (c.includes('launchpad')) return "join the week's quests or testnet tasks";
  if (c.includes('payment')) return 'send a $10 payment to a different address';
  if (c.includes('governance')) return 'vote in the newest proposal';
  if (c.includes('chain')) return 'run one transaction in a different app on the network';
  return 'make one deposit, swap or vote';
}

/** The risk this category carries, in one clause. */
function riskFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'Risk: a sharp price move can liquidate a borrow, so keep any loan small and the collateral ratio high.';
  if (c.includes('dex')) return 'Risk: providing liquidity can lose to impermanent loss if the pair drifts apart.';
  if (c.includes('bridge')) return 'Risk: bridges are the most exploited contracts in the field, so move a small tranche first.';
  if (c.includes('staking') || c.includes('restak')) return 'Risk: staked assets can be slashed or locked for an unstaking delay, so keep a reserve outside.';
  if (c.includes('perpetual') || c.includes('derivative')) return 'Risk: leverage liquidates fast, so a small hedge is a qualifier, not a trade.';
  if (c.includes('prediction')) return 'Risk: a market can resolve against you, so size the position as a qualifier, not a bet.';
  if (c.includes('curator') || c.includes('allocator') || c.includes('yield') || c.includes('leveraged farm') || c.includes('vault')) return "Risk: a vault's strategy can change or its contracts can fail, so check what it holds before depositing.";
  if (c.includes('stable')) return 'Risk: a stable asset can depeg, so do not park funds you cannot afford to wait for.';
  if (c.includes('rwa')) return "Risk: a yield-bearing real-world asset depends on its issuer and custodian, not only its code.";
  if (c.includes('insurance')) return 'Risk: a claim can be denied, so read what the cover actually pays before buying it.';
  if (c.includes('launchpad')) return 'Risk: a sale can fill or fail, so never send funds you need back this week.';
  if (c.includes('payment')) return 'Risk: a payment sent to the wrong address cannot be reversed, so test with $1 first.';
  if (c.includes('governance')) return 'Risk: voting alone rarely qualifies for a reward, so pair it with a deposit.';
  if (c.includes('chain')) return 'Risk: a young network can halt or reprice gas, so keep the position small.';
  return 'Risk: any contract can fail, so farm with funds you can afford to lose.';
}

/** Where this category's points or rewards live, in a few words. */
function pointsPlace(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'the lending dashboard';
  if (c.includes('dex')) return 'the liquidity or rewards tab';
  if (c.includes('bridge')) return 'the bridging rewards page';
  if (c.includes('staking') || c.includes('restak')) return 'the staking dashboard';
  if (c.includes('perpetual') || c.includes('derivative')) return 'the trading rewards page';
  if (c.includes('prediction')) return 'the profile or leaderboard page';
  if (c.includes('curator') || c.includes('allocator') || c.includes('yield') || c.includes('leveraged farm') || c.includes('vault')) return 'the vault page';
  if (c.includes('stable')) return 'the stable asset page';
  if (c.includes('rwa')) return 'the asset page';
  if (c.includes('insurance')) return 'the policy page';
  if (c.includes('launchpad')) return 'the quests page';
  if (c.includes('payment')) return 'the activity page';
  if (c.includes('governance')) return 'the governance page';
  if (c.includes('chain')) return 'the network dashboard';
  return 'the rewards page';
}

/**
 * A protocol's farm plan: eight steps, each an action with a cost, a time, an
 * assumed value range where one applies, and a risk. The plan is derived from
 * the protocol's own record (category, chains, TVL, age, multiple), never from
 * a hand-written list of names. Steps differ by category, chain, age band and
 * TVL tier, so two protocols in one category still read differently.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, multiple: number): FarmStep[] {
  const chain = chainOf(p);
  const family = chainFamily(chain);
  const gas = gasFor(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const secondChain = p.chains.length > 1 ? p.chains[1]! : null;
  const range = valueRange(capital, multiple);
  const risk = riskFor(p);
  const steps: FarmStep[] = [
    {
      text: `Use a fresh ${family} wallet that holds only the funds you plan to farm, and keep its seed phrase offline. A leaked seed drains every position at once: never paste it into a site or a form.`,
      cost: `${gas} for the first transaction`,
      time: '5 minutes',
    },
    {
      text: `${primaryAction(p, capital, chain)} ${risk} If a token ever launches at this model's implied value, a $${capital} position like this is the kind of activity airdrops usually reward: assume $${range.low}–$${range.high} of value for the position if 5–25% of the modelled value ever reaches farmers — an assumption, not a promise.`,
      cost: `$${capital} of capital and ${gas}`,
      time: '15 minutes to set up',
    },
    {
      text: `${secondaryAction(p, chain)}`,
      cost: `about $10 of capital and ${gas}`,
      time: '10 minutes',
    },
    {
      text: `Repeat the qualifying action once a week — ${weeklyAction(p)} — and note the date, because airdrop snapshots are unannounced and a quiet week can be a missing week.`,
      cost: `${gas} a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days, ${holdReason(age)}. Timing risk: a snapshot can be taken on any day, so withdrawing early can erase the whole plan.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
  ];
  if (secondChain !== null) {
    steps.push({
      text: `Repeat the core position on ${secondChain} with $25 so the activity is visible on a second chain. Send a $10 test tranche first: a bridge is the riskiest step in the plan.`,
      cost: `$25 of capital and ${gasFor(secondChain)}`,
      time: '15 minutes',
    });
  } else {
    steps.push({
      text: `Open a second position in ${p.name}'s next-largest pool or market on ${chain} with $25. A second pool in the same protocol still shares its contract risk, so keep it small.`,
      cost: `$25 of capital and ${gas}`,
      time: '15 minutes',
    });
  }
  steps.push(
    {
      text: `Before you withdraw, open ${p.name}'s points balance on ${pointsPlace(p)} and check what the activity earned. Claim only from the link the protocol itself publishes: fake claim sites are the most common way farmers lose funds.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Unwind in reverse: claim first, then withdraw the smaller position, and write the wallet, the dates and every transaction in a farm log. Gas can spike on exit day, so unwind when ${chain} is quiet.`,
      cost: `${gas} to unwind`,
      time: '20 minutes',
    },
  );
  return steps;
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    multiple: row.model.multiple,
    growth_factor: row.model.growth_factor,
    relative_pct: row.model.relative_pct,
    relative_factor: row.model.relative_factor,
    maturity_factor: row.model.maturity_factor,
    breadth_factor: row.model.breadth_factor,
    category_factor: row.model.category_factor,
    dominance_share: row.model.dominance_share,
    dominance_factor: row.model.dominance_factor,
    category_rate: row.model.category_rate,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const rates = [...categoryRates(snapshot, model).values()]
    .filter((c) => c.protocols >= model.category_min_protocols)
    .sort((a, b) => b.rate - a.rate || (a.category < b.category ? -1 : 1));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
    categories: rates,
    watchlist: [...snapshot.watchlist],
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
