// Token Radar's console dashboard. It reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the hot zone, a filterable board, a
// per-protocol detail drawer with the model's own inputs and the protocol's
// farm plan, a two-protocol compare view, and the model itself. No network:
// every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var WATCH = {};
  DATA.watchlist.forEach(function (s) { WATCH[s] = true; });
  var state = { q: '', category: 'all', chain: 'all', watchlistOnly: false, minTvl: 0, tab: 'pre-token', sort: 'implied', dir: -1, selected: null, compareA: null, compareB: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtFactor(n) {
    return 'x' + n.toFixed(3);
  }
  function maturityBand(age) {
    if (age === null || age === undefined) return 'unknown age';
    if (age < 180) return 'under 6 mo';
    if (age < 540) return '6–18 mo';
    if (age < 1080) return '18–36 mo';
    return '36+ mo';
  }
  // The model in one function: the page recomputes a row from the snapshot
  // figures and the stored factors, and checks the number board.json carries,
  // so the page's code and the board's data are visibly the same arithmetic.
  function impliedOf(row, model) {
    var multiple = Math.min(model.multiple_cap, Math.max(model.multiple_floor,
      model.base_multiple * row.growth_factor * row.relative_factor * row.maturity_factor * row.breadth_factor * row.category_factor * row.dominance_factor));
    return Math.max(1, Math.round(row.tvl_usd * multiple));
  }
  // The row's six factors with their labels and notes, for the detail drawer
  // and the compare view. Each factor's log contribution is its bar.
  function factorsOf(row) {
    return [
      { label: 'Growth', value: row.growth_factor, note: fmtPct(row.change_7d) + ' 7d' },
      { label: 'Relative growth', value: row.relative_factor, note: (row.relative_pct === null || row.relative_pct === undefined ? 'no category median' : fmtPct(row.relative_pct) + ' vs category') },
      { label: 'Maturity', value: row.maturity_factor, note: maturityBand(row.age_days) },
      { label: 'Breadth', value: row.breadth_factor, note: (row.chains ? row.chains.length : 0) + ' chains' },
      { label: 'Category', value: row.category_factor, note: row.category_rate === null ? 'category too small to read' : (row.category_rate * 100).toFixed(0) + '% tokenised' },
      { label: 'Dominance', value: row.dominance_factor, note: (row.dominance_share === null || row.dominance_share === undefined) ? 'category too small to read' : (row.dominance_share * 100).toFixed(1) + '% of category TVL' }
    ];
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The farm plan is the same derivation main.ts writes to board.json:
  // category, chains, TVL, age and multiple decide the action, the capital,
  // the hold, every cost, every time, the assumed value range and the risk.
  // No name is special-cased. These functions mirror lib/model.ts exactly.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function gasFor(chain) {
    var c = String(chain).toLowerCase();
    if (c === 'ethereum') return 'about $9 of gas';
    if (c === 'solana') return 'about $0.02 of gas';
    if (c === 'bitcoin') return 'about $3 of network fees';
    if (c === 'binance') return 'about $0.30 of gas';
    if (c === 'avalanche') return 'about $0.50 of gas';
    if (c === 'tron') return 'about $1 of energy fees';
    if (['arbitrum', 'optimism', 'base', 'polygon', 'zksync era', 'linea', 'blast', 'scroll', 'mantle', 'mode', 'world chain', 'fraxtal'].indexOf(c) >= 0) return 'about $0.20 of gas';
    return 'about $2 of gas';
  }
  function chainFamily(chain) {
    var c = String(chain).toLowerCase();
    if (c === 'solana') return 'Solana';
    if (c === 'bitcoin') return 'Bitcoin';
    if (c === 'tron') return 'Tron';
    return 'EVM';
  }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 540) return 45;
    return 30;
  }
  function holdReason(age) {
    if (age === null || age === undefined) return 'so the activity is counted in more than one snapshot';
    if (age < 180) return 'a protocol this young may not snapshot for months, so the activity has to survive more than one';
    if (age < 540) return 'so the activity is counted in more than one snapshot';
    return 'a protocol this old has a launch window that may already be open, so the position has to be live when it is';
  }
  function valueRange(capital, multiple) {
    var low = Math.max(1, Math.round(capital * multiple * 0.05));
    var high = Math.max(low + 1, Math.round(capital * multiple * 0.25));
    return { low: low, high: high };
  }
  function primaryAction(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' as collateral and keep the position open.';
    if (c.indexOf('dex') >= 0) return 'Provide $' + capital + " of liquidity to " + name + "'s deepest pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $' + capital + " of the chain's staking asset through " + name + ' and keep the receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged position.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('vault') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return 'Mint $' + capital + " of the protocol's yield-bearing asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active.';
    if (c.indexOf('launchpad') >= 0) return 'Deposit $' + capital + " into " + name + "'s current sale or staking pool on " + chain + '.';
    if (c.indexOf('payment') >= 0) return 'Send $' + capital + ' through ' + name + ' on ' + chain + ' to a wallet you control and keep the receipt.';
    if (c.indexOf('governance') >= 0) return 'Deposit $' + capital + " into " + name + "'s governance vault on " + chain + ' and vote once.';
    if (c.indexOf('chain') >= 0) return 'Bridge $' + capital + ' to the ' + name + ' network and use its flagship app for one transaction.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function secondaryAction(p, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Borrow $25 of USDC against the collateral and repay it the same week, so both sides of the market are active.';
    if (c.indexOf('dex') >= 0) return 'Swap $10 through ' + name + ' on ' + chain + ' once a week, using a different token pair each time.';
    if (c.indexOf('bridge') >= 0) return 'Bridge a $10 tranche back the following week so the route is used in both directions.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Delegate a second $10 stake to a different validator through ' + name + '.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Close and reopen a $10 hedge each week to keep trading volume regular.';
    if (c.indexOf('prediction') >= 0) return 'Settle one small market each week and place the next.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('vault') >= 0) return "Compound the vault's yield back into the same vault once a week.";
    if (c.indexOf('stable') >= 0) return 'Use $10 of the stable asset in a second app on ' + chain + ' each week.';
    if (c.indexOf('rwa') >= 0) return 'Reinvest the asset\'s yield into a second mint the following month.';
    if (c.indexOf('insurance') >= 0) return 'Renew or extend the cover before it lapses and keep the receipt.';
    if (c.indexOf('launchpad') >= 0) return "Join " + name + "'s quests or testnet tasks each week and keep the receipts.";
    if (c.indexOf('payment') >= 0) return 'Repeat a $10 payment each week to a different address.';
    if (c.indexOf('governance') >= 0) return 'Vote in every proposal ' + name + ' publishes while the position is open.';
    if (c.indexOf('chain') >= 0) return 'Run one transaction a week on the ' + name + ' network, alternating apps.';
    return 'Make one $10 deposit, swap or vote through ' + name + ' each week.';
  }
  function weeklyAction(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'add a little collateral or repay a little of the borrow';
    if (c.indexOf('dex') >= 0) return 'swap $10 through a different pair';
    if (c.indexOf('bridge') >= 0) return 'bridge a $10 tranche in either direction';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'delegate a little more or restake the rewards';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'close and reopen a small hedge';
    if (c.indexOf('prediction') >= 0) return 'settle one market and open the next';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('vault') >= 0) return 'compound the yield back into the vault';
    if (c.indexOf('stable') >= 0) return 'move $10 of the stable asset through a second app';
    if (c.indexOf('rwa') >= 0) return 'reinvest the yield into a second mint';
    if (c.indexOf('insurance') >= 0) return 'check the policy and renew before it lapses';
    if (c.indexOf('launchpad') >= 0) return "join the week's quests or testnet tasks";
    if (c.indexOf('payment') >= 0) return 'send a $10 payment to a different address';
    if (c.indexOf('governance') >= 0) return 'vote in the newest proposal';
    if (c.indexOf('chain') >= 0) return 'run one transaction in a different app on the network';
    return 'make one deposit, swap or vote';
  }
  function riskFor(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Risk: a sharp price move can liquidate a borrow, so keep any loan small and the collateral ratio high.';
    if (c.indexOf('dex') >= 0) return 'Risk: providing liquidity can lose to impermanent loss if the pair drifts apart.';
    if (c.indexOf('bridge') >= 0) return 'Risk: bridges are the most exploited contracts in the field, so move a small tranche first.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Risk: staked assets can be slashed or locked for an unstaking delay, so keep a reserve outside.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Risk: leverage liquidates fast, so a small hedge is a qualifier, not a trade.';
    if (c.indexOf('prediction') >= 0) return 'Risk: a market can resolve against you, so size the position as a qualifier, not a bet.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('vault') >= 0) return "Risk: a vault's strategy can change or its contracts can fail, so check what it holds before depositing.";
    if (c.indexOf('stable') >= 0) return 'Risk: a stable asset can depeg, so do not park funds you cannot afford to wait for.';
    if (c.indexOf('rwa') >= 0) return "Risk: a yield-bearing real-world asset depends on its issuer and custodian, not only its code.";
    if (c.indexOf('insurance') >= 0) return 'Risk: a claim can be denied, so read what the cover actually pays before buying it.';
    if (c.indexOf('launchpad') >= 0) return 'Risk: a sale can fill or fail, so never send funds you need back this week.';
    if (c.indexOf('payment') >= 0) return 'Risk: a payment sent to the wrong address cannot be reversed, so test with $1 first.';
    if (c.indexOf('governance') >= 0) return 'Risk: voting alone rarely qualifies for a reward, so pair it with a deposit.';
    if (c.indexOf('chain') >= 0) return 'Risk: a young network can halt or reprice gas, so keep the position small.';
    return 'Risk: any contract can fail, so farm with funds you can afford to lose.';
  }
  function pointsPlace(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'the lending dashboard';
    if (c.indexOf('dex') >= 0) return 'the liquidity or rewards tab';
    if (c.indexOf('bridge') >= 0) return 'the bridging rewards page';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'the staking dashboard';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'the trading rewards page';
    if (c.indexOf('prediction') >= 0) return 'the profile or leaderboard page';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('vault') >= 0) return 'the vault page';
    if (c.indexOf('stable') >= 0) return 'the stable asset page';
    if (c.indexOf('rwa') >= 0) return 'the asset page';
    if (c.indexOf('insurance') >= 0) return 'the policy page';
    if (c.indexOf('launchpad') >= 0) return 'the quests page';
    if (c.indexOf('payment') >= 0) return 'the activity page';
    if (c.indexOf('governance') >= 0) return 'the governance page';
    if (c.indexOf('chain') >= 0) return 'the network dashboard';
    return 'the rewards page';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var family = chainFamily(chain);
    var gas = gasFor(chain);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var secondChain = p.chains && p.chains.length > 1 ? p.chains[1] : null;
    var range = valueRange(capital, p.multiple);
    var risk = riskFor(p);
    var steps = [
      { text: 'Use a fresh ' + family + ' wallet that holds only the funds you plan to farm, and keep its seed phrase offline. A leaked seed drains every position at once: never paste it into a site or a form.', cost: gas + ' for the first transaction', time: '5 minutes' },
      { text: primaryAction(p, capital, chain) + ' ' + risk + ' If a token ever launches at this model\'s implied value, a $' + capital + ' position like this is the kind of activity airdrops usually reward: assume $' + range.low + '–$' + range.high + ' of value for the position if 5–25% of the modelled value ever reaches farmers — an assumption, not a promise.', cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
      { text: secondaryAction(p, chain), cost: 'about $10 of capital and ' + gas, time: '10 minutes' },
      { text: 'Repeat the qualifying action once a week — ' + weeklyAction(p) + ' — and note the date, because airdrop snapshots are unannounced and a quiet week can be a missing week.', cost: gas + ' a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days, ' + holdReason(p.age_days) + '. Timing risk: a snapshot can be taken on any day, so withdrawing early can erase the whole plan.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' }
    ];
    if (secondChain !== null) {
      steps.push({ text: 'Repeat the core position on ' + secondChain + ' with $25 so the activity is visible on a second chain. Send a $10 test tranche first: a bridge is the riskiest step in the plan.', cost: '$25 of capital and ' + gasFor(secondChain), time: '15 minutes' });
    } else {
      steps.push({ text: "Open a second position in " + p.name + "'s next-largest pool or market on " + chain + ' with $25. A second pool in the same protocol still shares its contract risk, so keep it small.', cost: '$25 of capital and ' + gas, time: '15 minutes' });
    }
    steps.push(
      { text: "Before you withdraw, open " + p.name + "'s points balance on " + pointsPlace(p) + " and check what the activity earned. Claim only from the link the protocol itself publishes: fake claim sites are the most common way farmers lose funds.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Unwind in reverse: claim first, then withdraw the smaller position, and write the wallet, the dates and every transaction in a farm log. Gas can spike on exit day, so unwind when ' + chain + ' is quiet.', cost: gas + ' to unwind', time: '20 minutes' }
    );
    return steps.map(stepText);
  }

  function rowBySlug(slug) {
    var found = DATA.rows.filter(function (r) { return r.slug === slug; });
    return found.length ? found[0] : null;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('watchlist') === '1') state.watchlistOnly = true;
    if (params.get('minTvl')) state.minTvl = Number(params.get('minTvl')) || 0;
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('compare')) {
      var parts = params.get('compare').split(',');
      if (parts[0]) state.compareA = parts[0];
      if (parts[1]) state.compareB = parts[1];
    }
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.watchlistOnly) params.set('watchlist', '1');
    if (state.minTvl) params.set('minTvl', String(state.minTvl));
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    if (state.tab === 'compare' && (state.compareA || state.compareB)) params.set('compare', (state.compareA || '') + ',' + (state.compareB || ''));
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.watchlistOnly && !WATCH[r.slug]) return false;
      if (r.tvl_usd < state.minTvl) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }),
        el('span', { class: 'brand-name' }, el('b', { text: 'Token Radar' }), '  ·  pre-token console')),
      el('div', { class: 'top-meta' },
        el('span', null, 'Snapshot ', el('b', { text: DATA.as_of })),
        el('span', null, 'Source: ', el('b', { text: 'DefiLlama protocol index' })),
        el('span', null, 'Model ', el('b', { text: DATA.model_version }))
      )
    );
  }

  function lede() {
    var vals = DATA.rows.map(function (r) { return r.implied_value_usd; }).sort(function (a, b) { return a - b; });
    var median = vals[Math.floor(vals.length / 2)];
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
        el('p', null,
          'The watchlist is the floor: every protocol with at least ',
          el('b', { text: '$' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL' }),
          ' and no token on record. The early radar adds ',
          el('b', { text: String(DATA.early_size) + ' pre-token protocols' }),
          ' below that floor, picked by the model, not by size alone. Implied value is a model, not a promise: what a token would be worth if the protocol’s record stayed as it is.'
        )
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Top implied value' }), el('b', { text: fmtUsd(vals[vals.length - 1]) })),
        el('div', { class: 'fact' }, el('span', { text: 'Median implied value' }), el('b', { text: fmtUsd(median) }))
      )
    );
  }

  function hotZone() {
    var top = DATA.rows.slice(0, 10);
    return el('section', { class: 'hot' },
      el('h2', null, el('span', { text: 'Hot zone' }), ' — the top 10 by implied value'),
      el('div', { class: 'hot-grid' }, top.map(function (r) {
        return el('button', { type: 'button', class: 'hot-card', onclick: function () { openDetail(r.slug); } },
          el('span', { class: 'rank', text: 'Rank ' + r.rank }),
          el('b', { text: r.name }),
          el('span', { class: 'val', text: fmtUsd(r.implied_value_usd) }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' · ' + fmtPct(r.change_7d) + ' 7d' })
        );
      }))
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var catSelect = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    catSelect.addEventListener('change', function () { state.category = catSelect.value; writeHash(); render(); });
    var chainSelect = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSelect.addEventListener('change', function () { state.chain = chainSelect.value; writeHash(); render(); });
    var tvlSelect = el('select', { id: 'minTvl', 'aria-label': 'Minimum TVL' },
      el('option', { value: '0', text: 'Any TVL', selected: state.minTvl === 0 ? 'selected' : null }),
      el('option', { value: '50000000', text: 'TVL $50M+', selected: state.minTvl === 50000000 ? 'selected' : null }),
      el('option', { value: '100000000', text: 'TVL $100M+', selected: state.minTvl === 100000000 ? 'selected' : null }),
      el('option', { value: '500000000', text: 'TVL $500M+', selected: state.minTvl === 500000000 ? 'selected' : null }),
      el('option', { value: '1000000000', text: 'TVL $1B+', selected: state.minTvl === 1000000000 ? 'selected' : null })
    );
    tvlSelect.addEventListener('change', function () { state.minTvl = Number(tvlSelect.value); writeHash(); render(); });
    var wl = el('label', { class: 'check' },
      el('input', { type: 'checkbox', checked: state.watchlistOnly ? 'checked' : null, onchange: function (e) { state.watchlistOnly = e.target.checked; writeHash(); render(); } }),
      'Watchlist only');
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    var cmp = el('button', { type: 'button', 'aria-pressed': state.tab === 'compare' ? 'true' : 'false', text: 'Compare', onclick: function () { state.tab = 'compare'; render(); } });
    var countText = state.tab === 'pre-token' ? rows().length + ' rows shown' : state.tab === 'live' ? DATA.live.length + ' live-token protocols' : 'Two protocols, side by side';
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSelect),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSelect),
      el('div', { class: 'field' }, el('label', { for: 'minTvl', text: 'TVL' }), tvlSelect),
      wl,
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live, cmp)),
      el('span', { class: 'count', text: countText })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.watchlistOnly = false; state.minTvl = 0; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', null, r.name, WATCH[r.slug] ? el('span', { class: 'watch', text: 'W' }) : null),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: String(r.chains ? r.chains.length : 0) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }),
          el('span', { class: 'mult', text: 'x' + r.multiple.toFixed(2) })
        )),
        el('td', null, el('span', { class: 'status', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. W marks the watchlist. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            el('th', { scope: 'col', text: 'Chains' }),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    var cats = DATA.categories;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'One function scores every protocol. No name is special-cased, and no row is hand-picked. The multiple on TVL is six factors from the snapshot itself.' }),
      el('div', { class: 'formula' },
        el('b', { text: 'implied = round( tvl_usd x multiple )' }), '   multiple = clamp( 0.18 x growth x relative x maturity x breadth x category x dominance, 0.05, 0.60 )',
        el('br'),
        'growth = clamp(1 + clamp(change_7d, -60, 120) / 100 x 0.6, 0.70, 1.60)   ·   relative = clamp(1 + (change_7d - category median 7d) / 100 x 0.5, 0.80, 1.30)',
        el('br'),
        'maturity by age band: under 6 mo x0.90, 6–18 mo x1.05, 18–36 mo x1.15, 36+ mo x0.95, unknown x1.00   ·   breadth = 1 + 0.05 per extra chain, up to 1.20   ·   dominance = 1 + 0.25 x share of category TVL, up to 1.25'
      ),
      el('p', { class: 'sub', text: 'Category factor: the share of protocols in the category that already carry a token, computed from this snapshot. A category the market has already tokenised at a high rate is where the next token is most likely to appear. Median 7d is the category’s baseline: a protocol is only credited for growth above it.' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'cat-table' },
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Category' }),
            el('th', { scope: 'col', class: 'num', text: 'Protocols' }),
            el('th', { scope: 'col', class: 'num', text: 'With token' }),
            el('th', { scope: 'col', class: 'num', text: 'Tokenised' }),
            el('th', { scope: 'col', class: 'num', text: 'Median 7d' }),
            el('th', { scope: 'col', class: 'num', text: 'Factor' }))),
          el('tbody', null, cats.map(function (c) {
            return el('tr', null,
              el('td', { text: c.category }),
              el('td', { class: 'num', text: String(c.protocols) }),
              el('td', { class: 'num', text: String(c.with_token) }),
              el('td', { class: 'num', text: (c.rate * 100).toFixed(0) + '%' }),
              el('td', { class: 'num', text: fmtPct(c.median_7d) }),
              el('td', { class: 'num', text: fmtFactor(c.factor) }));
          }))
        )
      ),
      el('p', { class: 'sub', text: 'Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses ' + m.unknown_age_days + ' days. The early radar is every pre-token protocol below the watchlist floor the model rates highest, and the live-token protocols are set aside with their market caps shown. “No token” means the record carries none, never that the protocol has none.' })
    );
  }

  function factorBar(value) {
    var log = Math.log(value);
    var width = Math.min(100, Math.abs(log) / 0.5 * 100);
    return el('span', { class: 'fbar' }, el('i', { class: log >= 0 ? 'pos' : 'neg', style: 'width:' + Math.max(2, Math.round(width)) + '%' }));
  }

  function comparePanel() {
    var a = rowBySlug(state.compareA) || DATA.rows[0];
    var b = rowBySlug(state.compareB) || DATA.rows[1];
    function picker(current, which) {
      var sel = el('select', { 'aria-label': which === 'a' ? 'First protocol' : 'Second protocol' },
        DATA.rows.map(function (r) { return el('option', { value: r.slug, text: '#' + r.rank + ' ' + r.name, selected: r.slug === current.slug ? 'selected' : null }); })
      );
      sel.addEventListener('change', function () {
        if (which === 'a') state.compareA = sel.value; else state.compareB = sel.value;
        writeHash(); render();
      });
      return sel;
    }
    function metricRow(label, va, vb) {
      return el('tr', null, el('td', { text: label }), el('td', { class: 'num', text: va }), el('td', { class: 'num', text: vb }));
    }
    function factorRow(fa, fb) {
      return el('tr', null,
        el('td', { text: fa.label }),
        el('td', null, el('div', { class: 'cmp-factor' }, el('span', { class: 'num', text: fmtFactor(fa.value) }), factorBar(fa.value), el('span', { class: 'sub', text: fa.note }))),
        el('td', null, el('div', { class: 'cmp-factor' }, el('span', { class: 'num', text: fmtFactor(fb.value) }), factorBar(fb.value), el('span', { class: 'sub', text: fb.note })))
      );
    }
    var fa = factorsOf(a);
    var fb = factorsOf(b);
    function planBrief(row) {
      var steps = farmSteps(row);
      var second = steps[1] || '';
      var at = second.indexOf(' Cost: ');
      var action = at >= 0 ? second.slice(0, at) : second;
      return action.length > 220 ? action.slice(0, 217) + '...' : action;
    }
    var tbody = el('tbody');
    tbody.appendChild(metricRow('Rank', '#' + a.rank, '#' + b.rank));
    tbody.appendChild(metricRow('TVL', fmtUsd(a.tvl_usd), fmtUsd(b.tvl_usd)));
    tbody.appendChild(metricRow('7-day growth', fmtPct(a.change_7d), fmtPct(b.change_7d)));
    tbody.appendChild(metricRow('Age with no token', fmtAge(a.age_days), fmtAge(b.age_days)));
    tbody.appendChild(metricRow('Chains', String(a.chains ? a.chains.length : 0), String(b.chains ? b.chains.length : 0)));
    tbody.appendChild(metricRow('Implied value', fmtUsd(a.implied_value_usd), fmtUsd(b.implied_value_usd)));
    tbody.appendChild(metricRow('Multiple on TVL', fmtFactor(a.multiple), fmtFactor(b.multiple)));
    for (var i = 0; i < fa.length; i++) tbody.appendChild(factorRow(fa[i], fb[i]));
    tbody.appendChild(el('tr', null,
      el('td', { text: 'Farm plan in brief' }),
      el('td', { class: 'cmp-plan', text: planBrief(a) }),
      el('td', { class: 'cmp-plan', text: planBrief(b) })
    ));
    return el('div', { class: 'panel compare' },
      el('div', { class: 'cmp-pickers' },
        el('div', { class: 'field' }, el('label', { text: 'First protocol' }), picker(a, 'a')),
        el('span', { class: 'vs', text: 'VS' }),
        el('div', { class: 'field' }, el('label', { text: 'Second protocol' }), picker(b, 'b'))
      ),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'cmp-table' },
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Measure' }),
            el('th', { scope: 'col', text: a.name }),
            el('th', { scope: 'col', text: b.name }))),
          tbody
        )
      ),
      el('p', { class: 'note', text: 'Each factor bar is the factor’s log contribution to the multiple: green lifts it, red drags it. The full eight-step farm plan for either protocol opens from its row on the board.' })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = rowBySlug(slug);
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row);
    var recomputed = impliedOf(row, DATA.model);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (WATCH[row.slug] ? '  ·  watchlist' : '') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Chains' }), el('b', { class: 'num', text: String(row.chains ? row.chains.length : 0) }))
      ),
      el('h3', { class: 'factor-title', text: 'What each factor contributes' }),
      el('p', { class: 'sub', text: 'Each bar is the factor’s log contribution to the multiple: green lifts it, red drags it. Base multiple x0.180.' }),
      el('div', { class: 'factor-bars' }, factorsOf(row).map(function (f) {
        return el('div', { class: 'frow' },
          el('span', { class: 'flabel', text: f.label }),
          factorBar(f.value),
          el('span', { class: 'num fval', text: fmtFactor(f.value) }),
          el('span', { class: 'sub fnote', text: f.note })
        );
      })),
      el('div', { class: 'equation total' },
        el('div', null, el('span', { text: 'Multiple on TVL' }), el('b', { class: 'num', text: fmtFactor(row.multiple) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the page recomputes this row as ' + fmtUsd(recomputed) + (recomputed === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    dialog.appendChild(el('p', { class: 'note', text: 'Farm steps are generated from this protocol’s own record: its category, its chains, its TVL, its age and its multiple. Costs are gas on its chains plus the capital at risk; value ranges are assumptions, not promises; nothing here is financial advice.' }));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(hotZone());
    shell.appendChild(controls());
    if (state.tab === 'pre-token') {
      shell.appendChild(boardTable());
      shell.appendChild(modelPanel());
    } else if (state.tab === 'live') {
      shell.appendChild(liveTable());
    } else {
      shell.appendChild(comparePanel());
    }
    shell.appendChild(el('p', { class: 'foot', text: 'Token Radar ' + DATA.model_version + ' · snapshot ' + DATA.as_of + ' · implied value is the entry’s own claim, never a price. A protocol that records no token may still have one its record does not carry.' }));
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
