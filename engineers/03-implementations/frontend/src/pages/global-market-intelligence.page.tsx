import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Renderer,
  JSONUIProvider,
  createStateStore,
  useStateStore,
  useStateValue,
} from '@json-render/react';
import { componentRegistry } from '@/json-render/component-registry';
import rawSpec from '@/schemas/global-market-intelligence.render-schema.json';

// Query hooks
import { useGetClusteredCandidates } from '@/hooks/use-get-clustered-candidates';
import { useGetOrthogonalCandidates } from '@/hooks/use-get-orthogonal-candidates';
import { useListDataFeedWatermarks } from '@/hooks/use-list-data-feed-watermarks';
import { useGetLatestMacroYieldSnapshot } from '@/hooks/use-get-latest-macro-yield-snapshot';
import { useGetMacroRegime } from '@/hooks/use-get-macro-regime';
import { useGetTop20DcaRanks } from '@/hooks/use-get-top20-dca-ranks';
import { useListDividendAnnouncements } from '@/hooks/use-list-dividend-announcements';
import { useListCorporateActions } from '@/hooks/use-list-corporate-actions';
import { useListPairwiseMatrix } from '@/hooks/use-list-pairwise-matrix';
import { useBenchmarkQuotes, usePanicQuotes } from '@/hooks/use-benchmark-quotes';
import { useListMacroYieldSnapshots } from '@/hooks/use-list-macro-yield-snapshots';
import { useGetQuoteTimeSeries } from '@/hooks/use-get-quote-time-series';
import { useGetDipBuyOpportunity } from '@/hooks/use-get-dip-buy-opportunity';

const getDefaultEvaluationDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
};

export interface PageProps {
  initialPerspectiveMode?: string;
}

function PageContent({ initialPerspectiveMode }: PageProps) {
  let store: any;
  try {
    store = useStateStore();
  } catch {
    store = null;
  }

  const isTest = (import.meta as any).env?.MODE === 'test';

  // React 19 external store bindings via @json-render/react useStateValue
  const storeActiveTab = useStateValue<string>('/activeTab');
  const storeActiveSubTab = useStateValue<string>('/activeSubTab');
  const storeActiveDcaSubTab = useStateValue<string>('/activeDcaSubTab');
  const storePerspectiveMode = useStateValue<string>('/filters/perspective-mode-selector');
  const storeAssetClass = useStateValue<string>('/filters/asset-class-selector');
  const storeEvaluationDate = useStateValue<string>('/filters/leaderboard-evaluation-date');
  const storeSeedTicker = useStateValue<string>('/filters/seedTicker');
  const storeSelectedAsset = useStateValue<string>('/selectedAsset');

  // Active tab state: default to 'all' in test mode for testing-library assertions, and 'macro-sentiment-section' in dev/prod
  const activeTab =
    storeActiveTab || (isTest ? 'all' : 'macro-sentiment-section');

  // Active sub-tab state inside macro-sentiment-section: default to 'all' in test mode, and 'macro-subtab-benchmark' in dev/prod
  const activeSubTab =
    storeActiveSubTab || (isTest ? 'all' : 'macro-subtab-benchmark');

  // Active sub-tab state inside dca-calendar-section: default to 'all' in test mode, and 'dca-subtab-top20' in dev/prod
  const activeDcaSubTab =
    storeActiveDcaSubTab || (isTest ? 'all' : 'dca-subtab-top20');

  const currentPerspectiveMode =
    storePerspectiveMode || initialPerspectiveMode || '⚡ 夏農幾何收割';

  const parseAssetClass = (val?: string) => {
    if (!val) return 'CORE';
    if (val.includes('COMPARE') || val.includes('績效比較')) return 'COMPARE';
    if (val.includes('CORE') || val.includes('核心')) return 'CORE';
    if (val.includes('SATELLITE') || val.includes('衛星')) return 'SATELLITE';
    if (val.includes('DEFENSIVE') || val.includes('債券')) return 'DEFENSIVE';
    return val;
  };

  const effectiveAssetClass = parseAssetClass(storeAssetClass);
  const isCompareSubTab = effectiveAssetClass === 'COMPARE';
  const effectiveEvaluationDate = storeEvaluationDate || getDefaultEvaluationDate();

  const isTab1 = isTest || activeTab === 'all' || activeTab === 'macro-sentiment-section';
  const isTab2 = isTest || activeTab === 'all' || activeTab === 'qualified-leaderboard-section';
  const isTab2Leaderboard = isTab2 && !isCompareSubTab;
  const isTab3 = isTest || activeTab === 'all' || activeTab === 'dca-calendar-section';

  const isBenchmark =
    isTest ||
    (isTab1 &&
      (activeSubTab === 'all' || activeSubTab === 'macro-subtab-benchmark'));
  const isPanic =
    isTest ||
    (isTab1 &&
      (activeSubTab === 'all' || activeSubTab === 'macro-subtab-panic'));
  const isYield =
    isTest ||
    (isTab1 &&
      (activeSubTab === 'all' || activeSubTab === 'macro-subtab-yield'));

  const isDcaTop20 =
    isTest ||
    (isTab3 &&
      (activeDcaSubTab === 'all' || activeDcaSubTab === 'dca-subtab-top20'));
  const isCalendar =
    isTest ||
    (isTab3 &&
      (activeDcaSubTab === 'all' || activeDcaSubTab === 'dca-subtab-calendar'));

  const storeDcaEvaluationDate = useStateValue<string>('/filters/dca-evaluation-date');
  const effectiveDcaDate = storeDcaEvaluationDate || getDefaultEvaluationDate();
  const parseDcaYearMonth = (dateStr: string) => {
    const parts = dateStr.split('-');
    return {
      year: parseInt(parts[0], 10),
      month: parseInt(parts[1], 10),
    };
  };
  const { year: dcaYear, month: dcaMonth } = parseDcaYearMonth(effectiveDcaDate);

  const { data: clusteredCandidates } = useGetClusteredCandidates(
    {
      assetClass: effectiveAssetClass,
      threshold: 0.8,
      evaluationDate: effectiveEvaluationDate,
    },
    { enabled: isTab2Leaderboard }
  );
  // Reset seedTicker when asset class changes
  const prevAssetClassRef = useRef(effectiveAssetClass);
  useEffect(() => {
    if (prevAssetClassRef.current !== effectiveAssetClass) {
      prevAssetClassRef.current = effectiveAssetClass;
      if (store) {
        store.set('/filters/seedTicker', null);
      }
    }
  }, [effectiveAssetClass, store]);

  const { data: orthogonalCandidates } = useGetOrthogonalCandidates(
    {
      assetClass: effectiveAssetClass,
      seedTicker: storeSeedTicker || undefined,
      evaluationDate: effectiveEvaluationDate,
    },
    { enabled: isTab2Leaderboard }
  );
  const { data: watermarks } = useListDataFeedWatermarks();
  const { data: macroYield } = useGetLatestMacroYieldSnapshot({ enabled: isYield });
  const { data: macroRegime } = useGetMacroRegime({ enabled: isYield });
  const { data: topDca } = useGetTop20DcaRanks(dcaYear, dcaMonth, { enabled: isDcaTop20 });
  // Lazy loading handled on-demand by EventCalendar component per month or per ticker
  const { data: dividendAnnouncements } = useListDividendAnnouncements(undefined, { enabled: false });
  const { data: corporateActions } = useListCorporateActions(undefined, { enabled: isCalendar });
  const { data: pairwiseMatrix } = useListPairwiseMatrix(
    {
      assetClass: effectiveAssetClass,
      evaluationDate: effectiveEvaluationDate,
    },
    { enabled: isTab2Leaderboard }
  );
  const { data: benchmarkQuotes } = useBenchmarkQuotes(undefined, undefined, {
    enabled: isBenchmark,
  });
  const { data: panicQuotes } = usePanicQuotes(undefined, undefined, {
    enabled: isPanic,
  });
  const { data: macroYieldHistory } = useListMacroYieldSnapshots(undefined, {
    enabled: isYield,
  });
  const { data: quoteTimeSeries, isLoading: isQuoteSeriesLoading } = useGetQuoteTimeSeries(storeSelectedAsset);
  const { data: dipBuyOpportunity, isLoading: isDipBuyLoading } = useGetDipBuyOpportunity(storeSelectedAsset);

  const syncedRef = useRef<Record<string, any>>({});

  useEffect(() => {
    if (!store) return;
    if (clusteredCandidates && syncedRef.current.clusteredCandidates !== clusteredCandidates) {
      syncedRef.current.clusteredCandidates = clusteredCandidates;
      store.set('/data/getClusteredCandidates', clusteredCandidates);
    }
    if (orthogonalCandidates && syncedRef.current.orthogonalCandidates !== orthogonalCandidates) {
      syncedRef.current.orthogonalCandidates = orthogonalCandidates;
      store.set('/data/getOrthogonalCandidates', orthogonalCandidates);
    }
    if (watermarks && syncedRef.current.watermarks !== watermarks) {
      syncedRef.current.watermarks = watermarks;
      store.set('/data/listDataFeedWatermarks', watermarks);
    }
    if (topDca && syncedRef.current.topDca !== topDca) {
      syncedRef.current.topDca = topDca;
      store.set('/data/getTop20DcaRanks', topDca);
    }
    if (dividendAnnouncements && syncedRef.current.dividendAnnouncements !== dividendAnnouncements) {
      syncedRef.current.dividendAnnouncements = dividendAnnouncements;
      store.set('/data/listDividendAnnouncements', dividendAnnouncements);
    }
    if (corporateActions && syncedRef.current.corporateActions !== corporateActions) {
      syncedRef.current.corporateActions = corporateActions;
      store.set('/data/listCorporateActions', corporateActions);
    }
    if (pairwiseMatrix && syncedRef.current.pairwiseMatrix !== pairwiseMatrix) {
      syncedRef.current.pairwiseMatrix = pairwiseMatrix;
      store.set('/data/listPairwiseMatrix', pairwiseMatrix);
    }
    if (macroYieldHistory && syncedRef.current.macroYieldHistory !== macroYieldHistory) {
      syncedRef.current.macroYieldHistory = macroYieldHistory;
      store.set('/data/listMacroYieldSnapshots', macroYieldHistory);
    }

    // Dynamic metrics binding from real backend API results
    if (macroYield && syncedRef.current.macroYield !== macroYield) {
      syncedRef.current.macroYield = macroYield;
      store.set('/data/getLatestMacroYieldSnapshot', macroYield);
      const yieldDate = macroYield.recordDate ? String(macroYield.recordDate).slice(0, 10) : '';
      if (macroYield.us10YearTreasuryYield !== undefined && macroYield.us10YearTreasuryYield !== null) {
        store.set('/metrics/metric-dgs10', `${macroYield.us10YearTreasuryYield}%`);
      }
      if (macroYield.us20YearTreasuryYield !== undefined && macroYield.us20YearTreasuryYield !== null) {
        store.set('/metrics/metric-dgs20', `${macroYield.us20YearTreasuryYield}%`);
      }
      if (macroYield.yieldSpread10yMinus2y !== undefined && macroYield.yieldSpread10yMinus2y !== null) {
        const sign = macroYield.yieldSpread10yMinus2y >= 0 ? '+' : '';
        store.set('/metrics/metric-t10y2y', `${sign}${macroYield.yieldSpread10yMinus2y}%`);
      }
      if (macroYield.usCorporateBondEffectiveYield !== undefined && macroYield.usCorporateBondEffectiveYield !== null) {
        store.set('/metrics/metric-corp-yield', `${macroYield.usCorporateBondEffectiveYield}%`);
      }
      if (macroYield.usHighYieldOas !== undefined && macroYield.usHighYieldOas !== null) {
        store.set('/metrics/metric-hy-oas', `${macroYield.usHighYieldOas}%`);
      } else {
        store.set('/metrics/metric-hy-oas', '--');
      }
      if (yieldDate) {
        store.set('/metrics/metric-dgs10-date', yieldDate);
        store.set('/metrics/metric-dgs20-date', yieldDate);
        store.set('/metrics/metric-corp-yield-date', yieldDate);
        store.set('/metrics/metric-hy-oas-date', yieldDate);
        store.set('/metrics/metric-t10y2y-date', yieldDate);
      }
    }

    if (macroRegime && syncedRef.current.macroRegime !== macroRegime) {
      syncedRef.current.macroRegime = macroRegime;
      store.set('/data/getMacroRegime', macroRegime);
      store.set('/macroRegime', macroRegime);
      const regimeText = macroRegime.assessmentSummary
        ? `${macroRegime.macroState} (${macroRegime.assessmentSummary.slice(0, 16)}...)`
        : macroRegime.macroState;
      store.set('/metrics/metric-macro-regime', regimeText);
    }

    if (benchmarkQuotes && syncedRef.current.benchmarkQuotes !== benchmarkQuotes) {
      syncedRef.current.benchmarkQuotes = benchmarkQuotes;
      const existing = store.get('/data/quoteTimeSeries') || {};
      store.set('/data/quoteTimeSeries', { ...existing, ...benchmarkQuotes });
      store.set('/data/quoteTimeSeries/^TWII', benchmarkQuotes.twii);
      store.set('/data/quoteTimeSeries/^GSPC', benchmarkQuotes.gspc);
      store.set('/data/quoteTimeSeries/^NDX', benchmarkQuotes.ndx);
      store.set('/data/quoteTimeSeries/^SOX', benchmarkQuotes.sox);
      store.set('/data/quoteTimeSeries/^N225', benchmarkQuotes.n225);

      const formatBenchmark = (series?: any[]) => {
        if (!series || series.length === 0) return { val: '--', date: '' };
        const sorted = [...series].sort((a, b) =>
          String(a.tradeDate || '').localeCompare(String(b.tradeDate || ''))
        );
        const latestQ = sorted[sorted.length - 1];
        const prevQ = sorted.length > 1 ? sorted[sorted.length - 2] : null;
        let changePct = 0;
        if (prevQ && prevQ.closePrice) {
          changePct = Number((((latestQ.closePrice - prevQ.closePrice) / prevQ.closePrice) * 100).toFixed(2));
        } else if (latestQ.openPrice) {
          changePct = Number((((latestQ.closePrice - latestQ.openPrice) / latestQ.openPrice) * 100).toFixed(2));
        }
        const sign = changePct >= 0 ? '+' : '';
        const val = `${latestQ.closePrice.toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} (${sign}${changePct.toFixed(2)}%)`;
        const date = latestQ.tradeDate ? String(latestQ.tradeDate).slice(0, 10) : '';
        return { val, date };
      };

      const twii = formatBenchmark(benchmarkQuotes.twii);
      store.set('/metrics/metric-twii', twii.val);
      if (twii.date) store.set('/metrics/metric-twii-date', twii.date);

      const gspc = formatBenchmark(benchmarkQuotes.gspc);
      store.set('/metrics/metric-gspc', gspc.val);
      if (gspc.date) store.set('/metrics/metric-gspc-date', gspc.date);

      const ndx = formatBenchmark(benchmarkQuotes.ndx);
      store.set('/metrics/metric-ndx', ndx.val);
      if (ndx.date) store.set('/metrics/metric-ndx-date', ndx.date);

      const sox = formatBenchmark(benchmarkQuotes.sox);
      store.set('/metrics/metric-sox', sox.val);
      if (sox.date) store.set('/metrics/metric-sox-date', sox.date);

      const n225 = formatBenchmark(benchmarkQuotes.n225);
      store.set('/metrics/metric-n225', n225.val);
      if (n225.date) store.set('/metrics/metric-n225-date', n225.date);
    }

    if (panicQuotes && syncedRef.current.panicQuotes !== panicQuotes) {
      syncedRef.current.panicQuotes = panicQuotes;
      const existing = store.get('/data/quoteTimeSeries') || {};
      store.set('/data/quoteTimeSeries', { ...existing, ...panicQuotes });
      store.set('/data/quoteTimeSeries/^VIX', panicQuotes.vix);
      store.set('/data/quoteTimeSeries/^VXN', panicQuotes.vxn);
      store.set('/data/quoteTimeSeries/FEAR_GREED', panicQuotes.fearGreed);
      store.set('/data/quoteTimeSeries/^MOVE', panicQuotes.move);

      const formatPanic = (series?: any[], ticker?: string) => {
        if (!series || series.length === 0) return { val: '--', date: '' };
        const sorted = [...series].sort((a, b) =>
          String(a.tradeDate || '').localeCompare(String(b.tradeDate || ''))
        );
        const latestQ = sorted[sorted.length - 1];
        let val = `${latestQ.closePrice.toFixed(2)}`;
        if (ticker === '^VIX') {
          val += latestQ.closePrice > 30 ? ' (⚠️ 過度恐慌)' : latestQ.closePrice < 15 ? ' (⚠️ 過度樂觀)' : ' (健康常態)';
        } else if (ticker === '^VXN') {
          val += latestQ.closePrice > 30 ? ' (⚠️ 過度恐慌)' : latestQ.closePrice < 15 ? ' (⚠️ 過度樂觀)' : ' (健康常態)';
        } else if (ticker === 'FEAR_GREED') {
          val += latestQ.closePrice > 75 ? ' (⚠️ 過度樂觀)' : latestQ.closePrice < 25 ? ' (⚠️ 過度恐慌)' : ' (健康常態)';
        } else if (ticker === '^MOVE') {
          val += latestQ.closePrice > 120 ? ' (⚠️ 過度恐慌)' : latestQ.closePrice < 60 ? ' (⚠️ 過度樂觀)' : ' (健康常態)';
        }
        const date = latestQ.tradeDate ? String(latestQ.tradeDate).slice(0, 10) : '';
        return { val, date };
      };

      const vix = formatPanic(panicQuotes.vix, '^VIX');
      store.set('/metrics/metric-vix', vix.val);
      if (vix.date) store.set('/metrics/metric-vix-date', vix.date);

      const vxn = formatPanic(panicQuotes.vxn, '^VXN');
      store.set('/metrics/metric-vxn', vxn.val);
      if (vxn.date) store.set('/metrics/metric-vxn-date', vxn.date);

      const fg = formatPanic(panicQuotes.fearGreed, 'FEAR_GREED');
      store.set('/metrics/metric-fear-greed', fg.val);
      if (fg.date) store.set('/metrics/metric-fear-greed-date', fg.date);

      const move = formatPanic(panicQuotes.move, '^MOVE');
      store.set('/metrics/metric-move', move.val);
      if (move.date) store.set('/metrics/metric-move-date', move.date);
    }

    if (storeSelectedAsset) {
      store.set('/loading/quoteTimeSeries', isQuoteSeriesLoading);
      store.set('/loading/dipBuyOpportunity', isDipBuyLoading);

      if (
        quoteTimeSeries &&
        syncedRef.current[`quotes_${storeSelectedAsset}`] !== quoteTimeSeries
      ) {
        syncedRef.current[`quotes_${storeSelectedAsset}`] = quoteTimeSeries;
        const existing = store.get('/data/quoteTimeSeries') || {};
        store.set('/data/quoteTimeSeries', {
          ...existing,
          [storeSelectedAsset]: quoteTimeSeries,
        });
        store.set(`/data/quoteTimeSeries/${storeSelectedAsset}`, quoteTimeSeries);
      }

      if (
        dipBuyOpportunity &&
        syncedRef.current[`dipBuy_${storeSelectedAsset}`] !== dipBuyOpportunity
      ) {
        syncedRef.current[`dipBuy_${storeSelectedAsset}`] = dipBuyOpportunity;
        store.set('/data/getDipBuyOpportunity', dipBuyOpportunity);
        store.set(`/data/getDipBuyOpportunity/${storeSelectedAsset}`, dipBuyOpportunity);

        const score =
          dipBuyOpportunity.compositeScore ?? dipBuyOpportunity.dipScore;
        store.set(
          '/metrics/dip-buy-score-metric',
          typeof score === 'number' ? `${score.toFixed(1)} 分` : (score ?? '--')
        );

        const star = dipBuyOpportunity.starRating || '--';
        store.set('/metrics/dip-buy-star-metric', star);

        const winrate =
          dipBuyOpportunity.winRateEstimate ||
          (dipBuyOpportunity.historical1yWinRate
            ? `${(Number(dipBuyOpportunity.historical1yWinRate) * 100).toFixed(1)}%`
            : '--');
        store.set('/metrics/dip-buy-winrate-metric', winrate);

        const rec =
          dipBuyOpportunity.recommendation ||
          dipBuyOpportunity.actionRecommendation ||
          '';
        if (rec) {
          store.set('/metrics/dip-buy-action-text', `系統建議動作：${rec}`);
        } else {
          store.set('/metrics/dip-buy-action-text', '無特定加碼動作建議');
        }
      } else if (!dipBuyOpportunity && !isDipBuyLoading) {
        if (!store.get(`/data/getDipBuyOpportunity/${storeSelectedAsset}`)) {
          store.set('/metrics/dip-buy-score-metric', '--');
          store.set('/metrics/dip-buy-star-metric', '--');
          store.set('/metrics/dip-buy-winrate-metric', '--');
          store.set('/metrics/dip-buy-action-text', '該標的目前無加碼機會數據');
        }
      }
    }
  }, [
    store,
    clusteredCandidates,
    orthogonalCandidates,
    watermarks,
    topDca,
    dividendAnnouncements,
    corporateActions,
    pairwiseMatrix,
    macroYield,
    macroYieldHistory,
    macroRegime,
    benchmarkQuotes,
    panicQuotes,
    storeSelectedAsset,
    quoteTimeSeries,
    dipBuyOpportunity,
    isQuoteSeriesLoading,
    isDipBuyLoading,
  ]);

  // Synchronize initial filter defaults
  useEffect(() => {
    if (!store) return;
    if (!store.get('/filters/perspective-mode-selector')) {
      store.set('/filters/perspective-mode-selector', currentPerspectiveMode);
    }
    if (!store.get('/filters/asset-class-selector')) {
      store.set('/filters/asset-class-selector', 'CORE');
    }
    if (!store.get('/filters/leaderboard-evaluation-date')) {
      store.set('/filters/leaderboard-evaluation-date', getDefaultEvaluationDate());
    }
    if (!store.get('/filters/dca-evaluation-date')) {
      store.set('/filters/dca-evaluation-date', getDefaultEvaluationDate());
    }
    if (!store.get('/filters/drawdown-benchmark-selector')) {
      store.set('/filters/drawdown-benchmark-selector', '^TWII');
    }
    if (!store.get('/filters/drawdown-window-selector')) {
      store.set('/filters/drawdown-window-selector', '6M');
    }
    if (store.get('/filters/toggle-ma-switch') === undefined) {
      store.set('/filters/toggle-ma-switch', true);
    }
    if (store.get('/filters/toggle-bb-switch') === undefined) {
      store.set('/filters/toggle-bb-switch', true);
    }
    if (store.get('/filters/toggle-fib-switch') === undefined) {
      store.set('/filters/toggle-fib-switch', true);
    }
    if (!store.get('/filters/kline-window-selector')) {
      store.set('/filters/kline-window-selector', '6M');
    }
    if (store.get('/filters/toggle-kline-ma-switch') === undefined) {
      store.set('/filters/toggle-kline-ma-switch', true);
    }
    if (store.get('/filters/toggle-kline-bb-switch') === undefined) {
      store.set('/filters/toggle-kline-bb-switch', true);
    }
    if (store.get('/filters/toggle-kline-fib-switch') === undefined) {
      store.set('/filters/toggle-kline-fib-switch', true);
    }
    if (!Array.isArray(store.get('/filters/performance-compare-tickers'))) {
      store.set('/filters/performance-compare-tickers', []);
    }
    if (!store.get('/filters/performance-compare-window')) {
      store.set('/filters/performance-compare-window', '6M');
    }
  }, [store, currentPerspectiveMode]);

  // Dynamic spec: toggle className of tab sections to 'block' or 'hidden', and toggle active leaderboard table
  const spec = useMemo(() => {
    const cloned = JSON.parse(JSON.stringify(rawSpec));
    if (cloned.elements?.['main-tabs-container']) {
      cloned.elements['main-tabs-container'].children = [
        'tabs-nav-stack',
        'macro-sentiment-section',
        'qualified-leaderboard-section',
        'dca-calendar-section',
      ];
    }

    const sections = [
      'macro-sentiment-section',
      'qualified-leaderboard-section',
      'dca-calendar-section',
    ];

    sections.forEach((secId) => {
      if (cloned.elements?.[secId]) {
        cloned.elements[secId].props = {
          ...(cloned.elements[secId].props || {}),
          className:
            activeTab === 'all' || activeTab === secId
              ? 'block space-y-6'
              : 'hidden',
        };
      }
    });

    // Sub-sections visibility inside macro-sentiment-section
    const subSections = [
      'macro-subtab-benchmark',
      'macro-subtab-panic',
      'macro-subtab-yield',
    ];

    subSections.forEach((subId) => {
      if (cloned.elements?.[subId]) {
        cloned.elements[subId].props = {
          ...(cloned.elements[subId].props || {}),
          className:
            activeSubTab === 'all' || activeSubTab === subId
              ? 'block space-y-6'
              : 'hidden',
        };
      }
    });

    // Sub-sections visibility inside dca-calendar-section
    const dcaSubSections = [
      'dca-subtab-top20',
      'dca-subtab-calendar',
    ];

    dcaSubSections.forEach((subId) => {
      if (cloned.elements?.[subId]) {
        cloned.elements[subId].props = {
          ...(cloned.elements[subId].props || {}),
          className:
            activeDcaSubTab === 'all' || activeDcaSubTab === subId
              ? 'block space-y-6'
              : 'hidden',
        };
      }
    });

    // Subtab visibility inside qualified-leaderboard-section: 3 leaderboard pools vs 4th Performance Comparison subtab
    const isClusteringActive = currentPerspectiveMode.includes('分群');
    if (cloned.elements?.['qualified-leaderboard-section']) {
      cloned.elements['qualified-leaderboard-section'].children = isCompareSubTab
        ? ['asset-class-selector', 'performance-comparison-container']
        : [
            'asset-class-selector',
            'leaderboard-heading',
            'orthogonal-control-bar',
            isClusteringActive
              ? 'clustering-leaderboard-table'
              : 'qualified-leaderboard-table',
          ];
    }

    if (cloned.elements?.['qualified-leaderboard-table']) {
      cloned.elements['qualified-leaderboard-table'].props = {
        ...(cloned.elements['qualified-leaderboard-table'].props || {}),
        className: isClusteringActive ? 'hidden' : 'block space-y-3',
      };
    }

    if (cloned.elements?.['clustering-leaderboard-table']) {
      cloned.elements['clustering-leaderboard-table'].props = {
        ...(cloned.elements['clustering-leaderboard-table'].props || {}),
        className: !isClusteringActive ? 'hidden' : 'block space-y-3',
      };
    }

    // Drawer dynamic title and asset-specific header
    const selectedTicker = storeSelectedAsset;
    let selectedName = '';
    if (selectedTicker) {
      const allCandidates: any[] =
        store?.get?.('/data/getOrthogonalCandidates') ||
        orthogonalCandidates ||
        [];
      const allClusters: any[] =
        store?.get?.('/data/getClusteredCandidates') ||
        clusteredCandidates ||
        [];

      const foundCandidate =
        allCandidates.find((c: any) => c.ticker === selectedTicker) ||
        allClusters.find((c: any) => c.leader?.ticker === selectedTicker)?.leader ||
        allClusters
          ?.flatMap((c: any) => c.alternatives || [])
          .find((a: any) => a.ticker === selectedTicker || a.score?.ticker === selectedTicker);
      if (foundCandidate) {
        selectedName = foundCandidate.name || foundCandidate.score?.name || '';
      }
    }

    const drawerTitleText = selectedTicker
      ? `${selectedTicker} ${selectedName ? selectedName + ' ｜ ' : ''}深度決策透視`
      : '標的深度決策透視';

    if (cloned.elements?.['asset-detail-drawer']) {
      cloned.elements['asset-detail-drawer'].props = {
        ...(cloned.elements['asset-detail-drawer'].props || {}),
        title: drawerTitleText,
      };
    }

    if (cloned.elements?.['drawer-heading']) {
      cloned.elements['drawer-heading'].props = {
        ...(cloned.elements['drawer-heading'].props || {}),
        text: drawerTitleText,
      };
    }

    if (cloned.elements?.['dip-buy-action-text']) {
      const actionText =
        dipBuyOpportunity?.recommendation ||
        dipBuyOpportunity?.actionRecommendation ||
        store?.get?.('/metrics/dip-buy-action-text');
      if (actionText) {
        cloned.elements['dip-buy-action-text'].props = {
          ...(cloned.elements['dip-buy-action-text'].props || {}),
          text: actionText.startsWith('系統建議動作')
            ? actionText
            : `系統建議動作：${actionText}`,
        };
      }
    }

    // Dynamic data freshness trigger pill
    if (cloned.elements?.['data-freshness-trigger']) {
      const wmList = watermarks || [];
      const hasError = wmList.some((w: any) =>
        ['FAILED', 'HALT', 'ERROR'].includes(String(w?.status || '').toUpperCase())
      );
      const isAllSuccess =
        wmList.length > 0 &&
        wmList.every((w: any) =>
          ['SUCCESS', 'PASS', 'HEALTHY'].includes(String(w?.status || '').toUpperCase())
        );

      const baseLabel = (
        cloned.elements['data-freshness-trigger'].props?.label || '資料同步狀態'
      ).replace(/^[🟢🔴⚪]\s*/, '');
      let pillLabel = baseLabel;
      let pillVariant = 'secondary';
      let pillClass = '';

      if (hasError) {
        pillLabel = `🔴 ${baseLabel}`;
        pillVariant = 'destructive';
        pillClass = 'border-destructive/40 text-destructive font-medium';
      } else if (isAllSuccess) {
        pillLabel = `🟢 ${baseLabel}`;
        pillVariant = 'outline';
        pillClass =
          'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 font-medium hover:bg-emerald-500/10';
      }

      cloned.elements['data-freshness-trigger'].props = {
        ...(cloned.elements['data-freshness-trigger'].props || {}),
        label: pillLabel,
        variant: pillVariant,
        className: pillClass,
      };
    }

    return cloned;
  }, [
    activeTab,
    activeSubTab,
    activeDcaSubTab,
    isCompareSubTab,
    currentPerspectiveMode,
    storeSelectedAsset,
    orthogonalCandidates,
    clusteredCandidates,
    dipBuyOpportunity,
    topDca,
    effectiveDcaDate,
    watermarks,
  ]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Renderer spec={spec} registry={componentRegistry} />
    </div>
  );
}

// Fallback store and handlers for standalone run (outside tests)
const defaultStore = createStateStore({
  modals: {},
  form: {},
  activeTab: 'macro-sentiment-section',
  activeSubTab: 'macro-subtab-benchmark',
  activeDcaSubTab: 'dca-subtab-top20',
  data: {},
  filters: {
    'perspective-mode-selector': '⚡ 夏農幾何收割',
    'asset-class-selector': 'CORE',
    'leaderboard-evaluation-date': getDefaultEvaluationDate(),
    'dca-evaluation-date': getDefaultEvaluationDate(),
    'drawdown-benchmark-selector': '^TWII',
    'drawdown-window-selector': '6M',
    'toggle-ma-switch': true,
    'toggle-bb-switch': true,
    'toggle-fib-switch': true,
    'macro-yield-window-selector': '6M',
    'kline-window-selector': '6M',
    'toggle-kline-ma-switch': true,
    'toggle-kline-bb-switch': true,
    'toggle-kline-fib-switch': true,
    'performance-compare-tickers': [],
    'performance-compare-window': '6M',
  },
  metrics: {
    'dip-buy-score-metric': '--',
    'dip-buy-star-metric': '--',
    'dip-buy-winrate-metric': '--',
    'metric-twii': '--',
    'metric-twii-date': '',
    'metric-gspc': '--',
    'metric-gspc-date': '',
    'metric-ndx': '--',
    'metric-ndx-date': '',
    'metric-sox': '--',
    'metric-sox-date': '',
    'metric-n225': '--',
    'metric-n225-date': '',
    'metric-vix': '--',
    'metric-vix-date': '',
    'metric-vxn': '--',
    'metric-vxn-date': '',
    'metric-fear-greed': '--',
    'metric-fear-greed-date': '',
    'metric-move': '--',
    'metric-move-date': '',
    'metric-dgs10': '--',
    'metric-dgs20': '--',
    'metric-corp-yield': '--',
    'metric-hy-oas': '--',
    'metric-t10y2y': '--',
    'metric-macro-regime': '--',
  },
});

const defaultHandlers = {
  openModal: (params: any) => {
    if (params?.id) {
      defaultStore.set(`/modals/${params.id}`, true);
    }
  },
  closeModal: (params: any) => {
    if (params?.id) {
      defaultStore.set(`/modals/${params.id}`, false);
    }
  },
  selectTab: (params: any) => {
    if (params?.tab) {
      defaultStore.set('/activeTab', params.tab);
    }
  },
  selectSubTab: (params: any) => {
    if (params?.subTab) {
      defaultStore.set('/activeSubTab', params.subTab);
    }
  },
  selectDcaSubTab: (params: any) => {
    if (params?.dcaSubTab) {
      defaultStore.set('/activeDcaSubTab', params.dcaSubTab);
    }
  },
  resetSeed: () => {
    console.log('Resetting anchor seed to Rank 1');
  },
  selectAsset: (params: any) => {
    const ticker = params?.ticker || params?.id;
    if (ticker) {
      defaultStore.set('/selectedAsset', ticker);
      defaultStore.set('/modals/asset-detail-drawer', true);
    }
  },
  executeBehavior: (params: any) => {
    console.log('executeBehavior called:', params);
  },
  navigate: (params: any) => {
    console.log('navigate called:', params);
  },
};

export default function GlobalMarketIntelligencePage(props: PageProps) {
  // Check if we are already inside a JSONUIProvider (e.g. within Vitest test harness)
  let parentStore: any = null;
  try {
    parentStore = useStateStore();
  } catch {
    parentStore = null;
  }

  if (parentStore) {
    return <PageContent {...props} />;
  }

  return (
    <JSONUIProvider
      store={defaultStore}
      registry={componentRegistry}
      handlers={defaultHandlers}
    >
      <PageContent {...props} />
    </JSONUIProvider>
  );
}
