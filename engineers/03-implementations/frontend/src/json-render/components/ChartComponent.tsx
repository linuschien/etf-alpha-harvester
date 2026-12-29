import React, { useEffect, useState } from 'react';
import { useStateStore } from '@json-render/react';

export interface ChartProps {
  element?: {
    props?: {
      id?: string;
      label?: string;
      data_ref?: string;
      className?: string;
    };
  };
  props?: {
    id?: string;
    label?: string;
    data_ref?: string;
    className?: string;
  };
}

export default function ChartComponent({ element, props: directProps }: ChartProps) {
  const props = element?.props ?? directProps ?? {};
  const id = props.id ?? '';
  const label = props.label ?? '圖表視覺化';

  let store: any = null;
  try {
    store = useStateStore();
  } catch {
    store = null;
  }

  const [, setTick] = useState(0);
  useEffect(() => {
    if (!store?.subscribe) return;
    const unsub = store.subscribe(() => {
      setTick((t) => t + 1);
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [store]);

  // Hover state for interactive SVG charts
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  // Responsive chart width
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState(860);
  useEffect(() => {
    if (!containerRef.current) return;
    const updateWidth = () => {
      if (containerRef.current) {
        const w = containerRef.current.clientWidth;
        if (w > 300) setChartWidth(w);
      }
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(containerRef.current);
      return () => ro.disconnect();
    }
  }, []);

  // 1. Sparkline / Emotion Gauge Charts (Integrated Panic Sentiment Card)
  if (id.includes('vix') || id.includes('vxn') || id.includes('move') || id.includes('fear-greed')) {
    const isVix = id.includes('vix') && !id.includes('vxn');
    const isVxn = id.includes('vxn');
    const isFg = id.includes('fear-greed');

    const title = isVix
      ? '^VIX 波動率指數 (S&P 500)'
      : isVxn
      ? '^VXN 那指波動率指數 (那斯達克)'
      : isFg
      ? 'FEAR_GREED 恐懼貪婪指數 (CNN)'
      : '^MOVE 美債波動率指數 (美債期權)';

    // Golden Dual Threshold Channels
    const lower = isVix ? 15 : isVxn ? 15 : isFg ? 25 : 60;
    const upper = isVix ? 30 : isVxn ? 30 : isFg ? 75 : 120;

    const ticker = isVix ? '^VIX' : isVxn ? '^VXN' : isFg ? 'FEAR_GREED' : '^MOVE';
    const tickerKey = isVix ? 'vix' : isVxn ? 'vxn' : isFg ? 'fearGreed' : 'move';
    const quoteSeries: any[] =
      store?.get?.(`/data/quoteTimeSeries/${ticker}`) ||
      store?.get?.('/data/quoteTimeSeries')?.[tickerKey] ||
      [];

    if (!quoteSeries || quoteSeries.length === 0) {
      return (
        <div className="w-full rounded-xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between space-y-3 animate-pulse">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-muted-foreground">{title}</div>
              <div className="text-2xl font-bold font-mono tracking-tight text-foreground flex items-center gap-2 mt-1">
                --
              </div>
            </div>
            <div className="text-right text-xs font-mono text-muted-foreground">
              <div className="text-[11px] text-muted-foreground/70">常態通道</div>
              <div className="font-semibold text-foreground/80">{lower} ~ {upper}</div>
            </div>
          </div>
          <div className="w-full h-32 bg-muted/20 rounded flex items-center justify-center text-xs text-muted-foreground">
            載入走勢中...
          </div>
        </div>
      );
    }

    const sortedSeries = [...quoteSeries].sort((a: any, b: any) =>
      String(a.tradeDate || '').localeCompare(String(b.tradeDate || ''))
    );
    const points = sortedSeries.map((q: any) => Number(q.closePrice));
    const dates = sortedSeries.map((q: any) => (q.tradeDate ? String(q.tradeDate).slice(0, 10) : ''));
    const currentVal = points[points.length - 1];
    const latestDate = dates[dates.length - 1] || store?.get?.(`/metrics/${tickerKey}-date`) || '';

    // Channel Status Evaluation
    const isOverOptimistic = isFg ? currentVal > upper : currentVal < lower;
    const isPanicAlert = isFg ? currentVal < lower : currentVal > upper;

    const statusText = isPanicAlert
      ? (isFg ? '⚠️ 過度恐慌 (極度恐懼)' : '⚠️ 過度恐慌')
      : isOverOptimistic
      ? (isFg ? '⚠️ 過度樂觀 (極度貪婪)' : '⚠️ 過度樂觀 (市場自滿)')
      : '健康常態';

    const badgeClass = isPanicAlert
      ? 'bg-destructive/15 text-destructive border-destructive/30'
      : isOverOptimistic
      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';

    // Chart Dimensions & Layout
    const width = chartWidth && chartWidth > 200 ? chartWidth - 40 : 540;
    const height = 175;
    const paddingX = 14;
    const paddingTop = 18;
    const paddingBottom = 32;

    const min = Math.min(...points, lower) * 0.90;
    const max = Math.max(...points, upper) * 1.10;

    const coords = points.map((val, idx) => {
      const x = paddingX + (idx / Math.max(1, points.length - 1)) * (width - paddingX * 2);
      const y = height - paddingBottom - ((val - min) / (max - min)) * (height - paddingTop - paddingBottom);
      return { x, y, val };
    });

    const pathD = coords.reduce((acc, c, idx) => `${acc} ${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`, '');
    const lowerY = height - paddingBottom - ((lower - min) / (max - min)) * (height - paddingTop - paddingBottom);
    const upperY = height - paddingBottom - ((upper - min) / (max - min)) * (height - paddingTop - paddingBottom);

    const startDate = (dates[0] || '').replace(/-/g, '/');
    const midIdx = Math.floor((dates.length - 1) / 2);
    const midDate = (dates[midIdx] || '').replace(/-/g, '/');
    const endDate = (dates[dates.length - 1] || '').replace(/-/g, '/');

    return (
      <div ref={containerRef} className="w-full rounded-xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between space-y-3">
        {/* Header: Title, Date, Current Value, Badge, Channel Info */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-muted-foreground tracking-wide flex items-center gap-2">
              <span>{title}</span>
              {latestDate && (
                <span className="text-xs font-normal text-muted-foreground/80 font-mono">
                  交易日: {latestDate}
                </span>
              )}
            </div>
            <div className="text-2xl font-bold font-mono tracking-tight text-foreground flex items-center gap-2.5 mt-1">
              <span>{currentVal.toFixed(2)}</span>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${badgeClass}`}
              >
                {statusText}
              </span>
            </div>
          </div>
          <div className="text-right text-xs font-mono text-muted-foreground">
            <div className="text-xs text-muted-foreground/70">常態通道</div>
            <div className="text-sm font-bold font-mono text-foreground">{lower} ~ {upper}</div>
          </div>
        </div>

        {/* SVG Sparkline with Normal Channel band, dual threshold lines and X-axis dates */}
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 overflow-visible">
          <defs>
            <linearGradient id={`grad-${tickerKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isFg ? '#10b981' : '#3b82f6'} stopOpacity="0.35" />
              <stop offset="100%" stopColor={isFg ? '#10b981' : '#3b82f6'} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Normal Channel Shaded Band */}
          <rect
            x={paddingX}
            y={Math.min(upperY, lowerY)}
            width={width - paddingX * 2}
            height={Math.max(2, Math.abs(lowerY - upperY))}
            fill="currentColor"
            className="text-muted/10 dark:text-muted/15"
            rx="3"
          />

          {/* Upper Threshold Line */}
          <line
            x1={paddingX}
            y1={upperY}
            x2={width - paddingX}
            y2={upperY}
            stroke={isFg ? '#f59e0b' : '#ef4444'}
            strokeDasharray="4 4"
            strokeWidth="1.2"
            opacity="0.85"
          />
          <text
            x={width - paddingX}
            y={Math.max(paddingTop - 2, upperY - 5)}
            textAnchor="end"
            fontSize="13.5"
            fontWeight="600"
            fill={isFg ? '#d97706' : '#e11d48'}
            className="font-mono"
          >
            上限 {upper} ({isFg ? '過度樂觀' : '過度恐慌'})
          </text>

          {/* Lower Threshold Line */}
          <line
            x1={paddingX}
            y1={lowerY}
            x2={width - paddingX}
            y2={lowerY}
            stroke={isFg ? '#ef4444' : '#10b981'}
            strokeDasharray="4 4"
            strokeWidth="1.2"
            opacity="0.85"
          />
          <text
            x={width - paddingX}
            y={Math.min(height - paddingBottom + 12, lowerY + 16)}
            textAnchor="end"
            fontSize="13.5"
            fontWeight="600"
            fill={isFg ? '#e11d48' : '#059669'}
            className="font-mono"
          >
            下限 {lower} ({isFg ? '過度恐慌' : '過度樂觀'})
          </text>

          {/* Area Fill */}
          <path
            d={`${pathD} L ${coords[coords.length - 1].x} ${height - paddingBottom} L ${coords[0].x} ${
              height - paddingBottom
            } Z`}
            fill={`url(#grad-${tickerKey})`}
          />

          {/* Sparkline Stroke */}
          <path
            d={pathD}
            fill="none"
            stroke={isFg ? '#10b981' : '#3b82f6'}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* End Point Dot */}
          <circle
            cx={coords[coords.length - 1].x}
            cy={coords[coords.length - 1].y}
            r="4.5"
            fill={isFg ? '#10b981' : '#3b82f6'}
            className="animate-pulse"
          />

          {/* X-Axis Date Ticks */}
          <g fontSize="13" fontWeight="500" className="fill-muted-foreground font-mono">
            <text x={paddingX} y={height - 8} textAnchor="start">
              {startDate}
            </text>
            <text x={width / 2} y={height - 8} textAnchor="middle">
              {midDate}
            </text>
            <text x={width - paddingX} y={height - 8} textAnchor="end">
              {endDate}
            </text>
          </g>
        </svg>
      </div>
    );
  }

  // 2. Macro Yield Curves Chart (Stacked 3-Panel: Yields + High Yield OAS + 10Y-2Y Spread)
  if (id.includes('macro-yield-chart')) {
    const width = chartWidth || 860;
    const height = 470;
    const paddingLeft = 50;
    const paddingRight = 95;
    const topPanelTop = 20;
    const topPanelBottom = 195;
    const midPanelTop = 228;
    const midPanelBottom = 338;
    const bottomPanelTop = 372;
    const bottomPanelBottom = 440;
    const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_');

    const yieldHistory: any[] = store?.get?.('/data/listMacroYieldSnapshots') || [];
    const latestSnapshot: any = store?.get?.('/data/getLatestMacroYieldSnapshot') || null;
    const selectedWindow: string =
      store?.get?.('/filters/macro-yield-window-selector') || '6M';

    if (!yieldHistory || yieldHistory.length === 0) {
      return (
        <div className="w-full rounded-xl border border-border bg-card p-6 shadow-sm space-y-4 animate-pulse">
          <div className="text-base font-semibold tracking-tight text-foreground">{label}</div>
          <div className="h-[460px] w-full bg-muted/20 rounded flex items-center justify-center text-xs text-muted-foreground">
            宏觀殖利率時間序列載入中...
          </div>
        </div>
      );
    }

    // Sort yields ascending by recordDate and precompute HY OAS 20MA on full history
    const sortedYieldsRaw = [...yieldHistory].sort((a: any, b: any) =>
      String(a.recordDate || '').localeCompare(String(b.recordDate || ''))
    );
    const hyWindowBuf: number[] = [];
    let hyWindowSum = 0;
    const sortedYields = sortedYieldsRaw.map((s: any) => {
      const rawHy = s.usHighYieldOas;
      const hyVal =
        rawHy !== null && rawHy !== undefined && rawHy !== '' && Number.isFinite(Number(rawHy))
          ? Number(rawHy)
          : NaN;
      let hyOasMa20 = NaN;
      if (Number.isFinite(hyVal)) {
        hyWindowBuf.push(hyVal);
        hyWindowSum += hyVal;
        if (hyWindowBuf.length > 20) {
          hyWindowSum -= hyWindowBuf.shift()!;
        }
        if (hyWindowBuf.length === 20) {
          hyOasMa20 = hyWindowSum / 20;
        }
      }
      return { ...s, _hyOasVal: hyVal, _hyOasMa20: hyOasMa20 };
    });

    // Filter by selected window (1M, 3M, 6M, 1Y, MAX)
    let windowYields = sortedYields;
    const latestRec = sortedYields[sortedYields.length - 1];
    const latestTime = latestRec?.recordDate ? new Date(latestRec.recordDate).getTime() : NaN;

    if (!isNaN(latestTime) && selectedWindow !== 'MAX') {
      let dayRange = 183;
      if (selectedWindow === '1M') dayRange = 31;
      else if (selectedWindow === '3M') dayRange = 92;
      else if (selectedWindow === '6M') dayRange = 183;
      else if (selectedWindow === '1Y') dayRange = 366;
      else if (selectedWindow === '3Y') dayRange = 365 * 3;
      else if (selectedWindow === '5Y') dayRange = 365 * 5;

      const cutoff = latestTime - dayRange * 24 * 60 * 60 * 1000;
      const byDate = sortedYields.filter((s: any) => {
        if (!s.recordDate) return false;
        const t = new Date(s.recordDate).getTime();
        return !isNaN(t) && t >= cutoff;
      });

      if (byDate.length >= 2) {
        windowYields = byDate;
      } else {
        // Fallback to trading day count slicing if dates are sparse
        if (selectedWindow === '1M') windowYields = sortedYields.slice(-22);
        else if (selectedWindow === '3M') windowYields = sortedYields.slice(-66);
        else if (selectedWindow === '6M') windowYields = sortedYields.slice(-132);
        else if (selectedWindow === '1Y') windowYields = sortedYields.slice(-264);
      }
    } else if (selectedWindow !== 'MAX') {
      if (selectedWindow === '1M') windowYields = sortedYields.slice(-22);
      else if (selectedWindow === '3M') windowYields = sortedYields.slice(-66);
      else if (selectedWindow === '6M') windowYields = sortedYields.slice(-132);
      else if (selectedWindow === '1Y') windowYields = sortedYields.slice(-264);
    }
    if (windowYields.length === 0) windowYields = sortedYields;

    const pointsCount = Math.max(1, windowYields.length);
    const us10Y = windowYields.map((s: any) => Number(s.us10YearTreasuryYield));
    const us20Y = windowYields.map((s: any) => Number(s.us20YearTreasuryYield));
    const corpYield = windowYields.map((s: any) => Number(s.usCorporateBondEffectiveYield));
    const hyOas = windowYields.map((s: any) => s._hyOasVal as number);
    const hyOasMa20 = windowYields.map((s: any) => s._hyOasMa20 as number);
    const spread10y2y = windowYields.map((s: any) => Number(s.yieldSpread10yMinus2y));

    const activeIndex =
      hoverIndex !== null && hoverIndex >= 0 && hoverIndex < pointsCount
        ? hoverIndex
        : null;
    const latestWindowItem = windowYields[windowYields.length - 1];
    const activeItem =
      activeIndex !== null
        ? windowYields[activeIndex]
        : (latestSnapshot ? { ...latestWindowItem, ...latestSnapshot } : latestWindowItem);
    const activeDate = activeItem?.recordDate
      ? String(activeItem.recordDate).slice(0, 10).replace(/-/g, '/')
      : '--';
    const isHovering = activeIndex !== null;

    const formatYieldPct = (val: unknown) => {
      if (val === null || val === undefined || val === '') return '--';
      const n = Number(val);
      return Number.isFinite(n) ? `${n.toFixed(2)}%` : '--';
    };
    const activeHyRaw = activeItem?.usHighYieldOas;
    const activeHyNum =
      activeHyRaw !== null && activeHyRaw !== undefined && activeHyRaw !== '' && Number.isFinite(Number(activeHyRaw))
        ? Number(activeHyRaw)
        : null;
    const isHyStress = activeHyNum !== null && activeHyNum >= 4.0;
    const activeHyMa20 =
      activeIndex !== null ? hyOasMa20[activeIndex] : hyOasMa20[hyOasMa20.length - 1];

    const activeSpreadRaw = activeItem?.yieldSpread10yMinus2y;
    const activeSpreadNum =
      activeSpreadRaw !== null && activeSpreadRaw !== undefined && activeSpreadRaw !== '' && Number.isFinite(Number(activeSpreadRaw))
        ? Number(activeSpreadRaw)
        : null;
    const isSpreadInverted = activeSpreadNum !== null && activeSpreadNum < 0;
    const activeSpreadText =
      activeSpreadNum !== null
        ? `${activeSpreadNum >= 0 ? '+' : ''}${activeSpreadNum.toFixed(2)}%`
        : '--';

    // Dynamic Y-axis for Upper Panel (10Y / 20Y / Corp Yield, always enclosing 3.5% & 5.0% reference lines)
    const validYields = [...us10Y, ...us20Y, ...corpYield].filter((v) => Number.isFinite(v));
    const rawYieldMin = validYields.length > 0 ? Math.min(...validYields, 3.5) : 3.5;
    const rawYieldMax = validYields.length > 0 ? Math.max(...validYields, 5.0) : 5.0;
    const yieldMinY = Math.floor((rawYieldMin - 0.25) * 2) / 2;
    let yieldMaxY = Math.ceil((rawYieldMax + 0.25) * 2) / 2;
    if (yieldMaxY - yieldMinY < 1.0) {
      yieldMaxY = yieldMinY + 1.0;
    }

    const yieldStep = yieldMaxY - yieldMinY > 4.0 ? 1.0 : 0.5;
    const yieldTicks: number[] = [];
    for (
      let t = Math.round(yieldMinY * 10);
      t <= Math.round(yieldMaxY * 10);
      t += Math.round(yieldStep * 10)
    ) {
      yieldTicks.push(t / 10);
    }

    // Dynamic Y-axis for Middle Panel (High Yield OAS, always enclosing 2.8% & 4.0% reference lines)
    const validHy = hyOas.filter((v) => Number.isFinite(v));
    const hasHyData = validHy.length > 0;
    const rawHyMin = hasHyData ? Math.min(...validHy, 2.8) : 2.5;
    const rawHyMax = hasHyData ? Math.max(...validHy, 4.0) : 4.5;
    const hyMinY = Math.floor((rawHyMin - 0.2) * 2) / 2;
    let hyMaxY = Math.ceil((rawHyMax + 0.2) * 2) / 2;
    if (hyMaxY - hyMinY < 1.5) {
      hyMaxY = hyMinY + 1.5;
    }
    const hyStep = hyMaxY - hyMinY > 3.5 ? 1.0 : 0.5;
    const hyTicks: number[] = [];
    for (
      let t = Math.round(hyMinY * 10);
      t <= Math.round(hyMaxY * 10);
      t += Math.round(hyStep * 10)
    ) {
      hyTicks.push(t / 10);
    }

    // Dynamic Y-axis for Lower Panel (10Y-2Y Spread, always enclosing 0.0% inversion baseline)
    const validSpreads = spread10y2y.filter((v) => Number.isFinite(v));
    const rawSpreadMin = validSpreads.length > 0 ? Math.min(...validSpreads, 0) : -0.5;
    const rawSpreadMax = validSpreads.length > 0 ? Math.max(...validSpreads, 0) : 0.5;
    const spreadSpan = Math.max(0.2, rawSpreadMax - rawSpreadMin);
    const spreadPad = Math.max(0.08, spreadSpan * 0.18);
    const spreadMinY = Math.floor((rawSpreadMin - spreadPad) * 10) / 10;
    let spreadMaxY = Math.ceil((rawSpreadMax + spreadPad) * 10) / 10;
    if (spreadMaxY - spreadMinY < 0.4) {
      spreadMaxY = Math.round((spreadMinY + 0.4) * 10) / 10;
    }

    const spreadRange = spreadMaxY - spreadMinY;
    const spreadTicks = Array.from(new Set([spreadMaxY, 0, spreadMinY])).filter(
      (tick) => tick === 0 || Math.abs(tick) >= spreadRange * 0.18
    );

    const scaleYieldY = (v: number) =>
      topPanelTop + ((yieldMaxY - v) / (yieldMaxY - yieldMinY)) * (topPanelBottom - topPanelTop);
    const scaleHyY = (v: number) =>
      midPanelTop + ((hyMaxY - v) / (hyMaxY - hyMinY)) * (midPanelBottom - midPanelTop);
    const scaleSpreadY = (v: number) =>
      bottomPanelTop + ((spreadMaxY - v) / (spreadMaxY - spreadMinY)) * (bottomPanelBottom - bottomPanelTop);
    const scaleX = (idx: number) =>
      paddingLeft + (idx / Math.max(1, pointsCount - 1)) * (width - paddingLeft - paddingRight);

    const makePathWith = (arr: number[], yFn: (v: number) => number) => {
      let path = '';
      let penDown = false;
      for (let idx = 0; idx < arr.length; idx++) {
        const v = arr[idx];
        if (!Number.isFinite(v)) {
          penDown = false;
          continue;
        }
        path += `${penDown ? ' L' : (path ? ' M' : 'M')} ${scaleX(idx)} ${yFn(v)}`;
        penDown = true;
      }
      return path;
    };

    const hyLinePath = makePathWith(hyOas, scaleHyY);
    const hyMa20Path = makePathWith(hyOasMa20, scaleHyY);
    const hyAlertY = scaleHyY(4.0);
    const hyComplacencyY = scaleHyY(2.8);
    const firstHyIdx = hyOas.findIndex((v) => Number.isFinite(v));
    let lastHyIdx = -1;
    for (let i = hyOas.length - 1; i >= 0; i--) {
      if (Number.isFinite(hyOas[i])) {
        lastHyIdx = i;
        break;
      }
    }
    const hyAlertAreaPath =
      hyLinePath && firstHyIdx >= 0 && lastHyIdx > firstHyIdx
        ? `${hyLinePath} L ${scaleX(lastHyIdx)} ${hyAlertY} L ${scaleX(firstHyIdx)} ${hyAlertY} Z`
        : '';

    const spreadLinePath = makePathWith(spread10y2y, scaleSpreadY);
    const spreadZeroY = scaleSpreadY(0);
    const firstSpreadIdx = spread10y2y.findIndex((v) => Number.isFinite(v));
    let lastSpreadIdx = -1;
    for (let i = spread10y2y.length - 1; i >= 0; i--) {
      if (Number.isFinite(spread10y2y[i])) {
        lastSpreadIdx = i;
        break;
      }
    }
    const spreadAreaPath =
      spreadLinePath && firstSpreadIdx >= 0 && lastSpreadIdx >= firstSpreadIdx
        ? `${spreadLinePath} L ${scaleX(lastSpreadIdx)} ${spreadZeroY} L ${scaleX(firstSpreadIdx)} ${spreadZeroY} Z`
        : '';

    const plotWidth = Math.max(0, width - paddingLeft - paddingRight);

    // Decimated clean Date ticks on X axis (4-5 labels max, evenly spaced, never overlapping)
    const tickIndices =
      pointsCount <= 5
        ? Array.from({ length: pointsCount }, (_, i) => i)
        : [
            0,
            Math.floor(pointsCount * 0.25),
            Math.floor(pointsCount * 0.5),
            Math.floor(pointsCount * 0.75),
            pointsCount - 1,
          ];
    const uniqueTickIndices = Array.from(new Set(tickIndices));

    return (
      <div ref={containerRef} className="w-full rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
        <div className="space-y-3 border-b border-border pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-foreground">{label}</span>
              <span className="px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-muted text-muted-foreground border border-border">
                週期: {selectedWindow} ({windowYields.length} 筆)
              </span>
            </div>
          </div>

          {/* Interactive Inspection Readout Strip (Aligned 1-to-1 with 5 Metric Cards, Zero Chart Obstruction) */}
          <div
            data-testid="macro-yield-inspection-strip"
            className={`min-h-[40px] flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3.5 py-2 rounded-lg border transition-colors ${
              isHovering
                ? 'bg-muted/70 border-primary/40 shadow-xs'
                : 'bg-muted/40 border-border'
            }`}
          >
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-bold tracking-tight ${
                  isHovering
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-background text-muted-foreground border border-border'
                }`}
              >
                {isHovering ? '📍 檢視' : '最新記錄'}
              </span>
              <span className="font-mono tabular-nums text-xs font-semibold text-foreground min-w-[78px]">
                {activeDate}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0"></span>
                <span className="text-muted-foreground">10年美債</span>
                <strong className="inline-block min-w-[50px] text-right font-mono tabular-nums text-sm font-bold text-blue-600 dark:text-blue-400">
                  {formatYieldPct(activeItem?.us10YearTreasuryYield)}
                </strong>
              </span>

              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-500 shrink-0"></span>
                <span className="text-muted-foreground">20年美債</span>
                <strong className="inline-block min-w-[50px] text-right font-mono tabular-nums text-sm font-bold text-purple-600 dark:text-purple-400">
                  {formatYieldPct(activeItem?.us20YearTreasuryYield)}
                </strong>
              </span>

              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"></span>
                <span className="text-muted-foreground">公司債</span>
                <strong className="inline-block min-w-[50px] text-right font-mono tabular-nums text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  {formatYieldPct(activeItem?.usCorporateBondEffectiveYield)}
                </strong>
              </span>

              <span className="flex items-center gap-1.5">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    isHyStress ? 'bg-red-500' : 'bg-rose-500'
                  }`}
                ></span>
                <span className="text-muted-foreground">高收益債利差</span>
                <strong
                  className={`inline-block min-w-[50px] text-right font-mono tabular-nums text-sm font-bold ${
                    isHyStress
                      ? 'text-red-500'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatYieldPct(activeHyRaw)}
                </strong>
                {Number.isFinite(activeHyMa20) && (
                  <span className="font-mono tabular-nums text-[11px] text-muted-foreground">
                    (20MA {activeHyMa20.toFixed(2)}%)
                  </span>
                )}
              </span>

              <span className="flex items-center gap-1.5">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    isSpreadInverted ? 'bg-red-500' : 'bg-amber-500'
                  }`}
                ></span>
                <span className="text-muted-foreground">10Y-2Y利差</span>
                <strong
                  className={`inline-block min-w-[56px] text-right font-mono tabular-nums text-sm font-bold ${
                    isSpreadInverted
                      ? 'text-red-500'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {activeSpreadText}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="w-full h-[460px] overflow-visible cursor-crosshair select-none"
          onMouseMove={(e) => {
            const svg = e.currentTarget;
            const chartAreaWidth = width - paddingLeft - paddingRight;
            let svgX: number | null = null;

            if (typeof svg.createSVGPoint === 'function' && typeof svg.getScreenCTM === 'function') {
              const pt = svg.createSVGPoint();
              pt.x = e.clientX;
              pt.y = e.clientY;
              const ctm = svg.getScreenCTM();
              if (ctm) {
                svgX = pt.matrixTransform(ctm.inverse()).x;
              }
            }

            if (svgX === null) {
              const rect = svg.getBoundingClientRect();
              const domX = e.clientX - rect.left;
              svgX = (domX / (rect.width || 1)) * width;
            }

            if (svgX >= paddingLeft - 20 && svgX <= width - paddingRight + 20) {
              const ratio = Math.max(0, Math.min(1, (svgX - paddingLeft) / (chartAreaWidth || 1)));
              const idx = Math.min(
                pointsCount - 1,
                Math.max(0, Math.round(ratio * (pointsCount - 1)))
              );
              setHoverIndex(idx);
            } else {
              setHoverIndex(null);
            }
          }}
          onMouseLeave={() => setHoverIndex(null)}
        >
          <defs>
            <clipPath id={`macro-hy-alert-${safeId}`}>
              <rect
                x={paddingLeft}
                y={midPanelTop}
                width={plotWidth}
                height={Math.max(0, hyAlertY - midPanelTop)}
              />
            </clipPath>
            <clipPath id={`macro-hy-normal-${safeId}`}>
              <rect
                x={paddingLeft}
                y={hyAlertY}
                width={plotWidth}
                height={Math.max(0, midPanelBottom - hyAlertY)}
              />
            </clipPath>
            <clipPath id={`macro-spread-pos-${safeId}`}>
              <rect
                x={paddingLeft}
                y={bottomPanelTop}
                width={plotWidth}
                height={Math.max(0, spreadZeroY - bottomPanelTop)}
              />
            </clipPath>
            <clipPath id={`macro-spread-neg-${safeId}`}>
              <rect
                x={paddingLeft}
                y={spreadZeroY}
                width={plotWidth}
                height={Math.max(0, bottomPanelBottom - spreadZeroY)}
              />
            </clipPath>
          </defs>

          {/* ── Upper Panel: Yield Curves Grid & Dynamic Y-Axis ── */}
          {yieldTicks.map((tick) => (
            <g key={`yield-tick-${tick}`}>
              <line
                x1={paddingLeft}
                y1={scaleYieldY(tick)}
                x2={width - paddingRight}
                y2={scaleYieldY(tick)}
                stroke="currentColor"
                strokeOpacity="0.1"
                strokeDasharray={tick === 3.5 || tick === 5.0 ? '4 4' : undefined}
              />
              <text
                x={paddingLeft - 8}
                y={scaleYieldY(tick) + 4}
                textAnchor="end"
                className="text-[10px] font-mono fill-muted-foreground"
              >
                {tick.toFixed(1)}%
              </text>
            </g>
          ))}

          {/* Upper Panel Reference Lines */}
          <line
            x1={paddingLeft}
            y1={scaleYieldY(5.0)}
            x2={width - paddingRight}
            y2={scaleYieldY(5.0)}
            stroke="#ef4444"
            strokeDasharray="4 4"
            strokeWidth="1.2"
          />
          <text x={width - paddingRight + 5} y={scaleYieldY(5.0) + 3} className="text-[10px] fill-red-500 font-semibold">
            5.0% 蓄水線
          </text>

          <line
            x1={paddingLeft}
            y1={scaleYieldY(3.5)}
            x2={width - paddingRight}
            y2={scaleYieldY(3.5)}
            stroke="#10b981"
            strokeDasharray="4 4"
            strokeWidth="1.2"
          />
          <text x={width - paddingRight + 5} y={scaleYieldY(3.5) + 3} className="text-[10px] fill-emerald-500 font-semibold">
            3.5% 收割線
          </text>

          {/* Upper Panel Lines */}
          <path d={makePathWith(corpYield, scaleYieldY)} fill="none" stroke="#10b981" strokeWidth="2.5" />
          <path d={makePathWith(us20Y, scaleYieldY)} fill="none" stroke="#8b5cf6" strokeWidth="2.5" />
          <path d={makePathWith(us10Y, scaleYieldY)} fill="none" stroke="#3b82f6" strokeWidth="2.5" />

          {/* ── Divider & Middle Sub-panel Header: High Yield OAS (BAMLH0A0HYM2) ── */}
          <line
            x1={paddingLeft}
            y1={midPanelTop - 16}
            x2={width - paddingRight}
            y2={midPanelTop - 16}
            stroke="currentColor"
            strokeOpacity="0.15"
          />
          <text
            x={paddingLeft}
            y={midPanelTop - 4}
            className="text-[10px] font-medium fill-muted-foreground"
          >
            高收益債利差 (HY OAS) · 虛線 20MA
          </text>

          {/* Middle Panel Dynamic Y-Axis & Grid */}
          {hyTicks.map((tick) => (
            <g key={`hy-tick-${tick}`}>
              <line
                x1={paddingLeft}
                y1={scaleHyY(tick)}
                x2={width - paddingRight}
                y2={scaleHyY(tick)}
                stroke="currentColor"
                strokeOpacity="0.08"
              />
              <text
                x={paddingLeft - 8}
                y={scaleHyY(tick) + 3}
                textAnchor="end"
                className="text-[10px] font-mono fill-muted-foreground"
              >
                {tick.toFixed(1)}%
              </text>
            </g>
          ))}

          {/* Middle Panel Reference Lines: 4.0% Alert & 2.8% Complacency */}
          <line
            x1={paddingLeft}
            y1={hyAlertY}
            x2={width - paddingRight}
            y2={hyAlertY}
            stroke="#ef4444"
            strokeDasharray="4 4"
            strokeWidth="1.2"
          />
          <text x={width - paddingRight + 5} y={hyAlertY + 3} className="text-[10px] fill-red-500 font-semibold">
            4.0% 警戒線
          </text>

          <line
            x1={paddingLeft}
            y1={hyComplacencyY}
            x2={width - paddingRight}
            y2={hyComplacencyY}
            stroke="#f59e0b"
            strokeDasharray="4 4"
            strokeWidth="1.2"
          />
          <text x={width - paddingRight + 5} y={hyComplacencyY + 3} className="text-[10px] fill-amber-500 font-semibold">
            2.8% 自滿線
          </text>

          {/* Middle Panel Alert Fill (>= 4.0%), Main HY OAS Line & 20MA Dashed Line */}
          {hyAlertAreaPath && (
            <path
              d={hyAlertAreaPath}
              fill="#ef4444"
              fillOpacity="0.20"
              clipPath={`url(#macro-hy-alert-${safeId})`}
            />
          )}
          {hyMa20Path && (
            <path
              d={hyMa20Path}
              fill="none"
              stroke="#64748b"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              strokeOpacity="0.85"
            />
          )}
          {hyLinePath && (
            <>
              <path
                d={hyLinePath}
                fill="none"
                stroke="#f43f5e"
                strokeWidth="2.2"
                clipPath={`url(#macro-hy-normal-${safeId})`}
              />
              <path
                d={hyLinePath}
                fill="none"
                stroke="#ef4444"
                strokeWidth="2.4"
                clipPath={`url(#macro-hy-alert-${safeId})`}
              />
            </>
          )}
          {validHy.length === 1 && firstHyIdx >= 0 && (
            <circle
              cx={scaleX(firstHyIdx)}
              cy={scaleHyY(hyOas[firstHyIdx])}
              r="3.5"
              fill={hyOas[firstHyIdx] >= 4.0 ? '#ef4444' : '#f43f5e'}
              stroke="#fff"
              strokeWidth="1.5"
            />
          )}
          {!hasHyData && (
            <text
              x={paddingLeft + plotWidth / 2}
              y={(midPanelTop + midPanelBottom) / 2 + 3}
              textAnchor="middle"
              className="text-[11px] fill-muted-foreground"
            >
              高收益債利差尚待同步回補
            </text>
          )}

          {/* ── Divider & Lower Sub-panel Header: 10Y-2Y Spread ── */}
          <line
            x1={paddingLeft}
            y1={bottomPanelTop - 16}
            x2={width - paddingRight}
            y2={bottomPanelTop - 16}
            stroke="currentColor"
            strokeOpacity="0.15"
          />
          <text
            x={paddingLeft}
            y={bottomPanelTop - 4}
            className="text-[10px] font-medium fill-muted-foreground"
          >
            10Y-2Y 利差
          </text>

          {/* Lower Panel Dynamic Y-Axis & Grid */}
          {spreadTicks.map((tick) => (
            <g key={`spread-tick-${tick}`}>
              <line
                x1={paddingLeft}
                y1={scaleSpreadY(tick)}
                x2={width - paddingRight}
                y2={scaleSpreadY(tick)}
                stroke="currentColor"
                strokeOpacity={tick === 0 ? '0.25' : '0.08'}
                strokeDasharray={tick === 0 ? '3 3' : undefined}
              />
              <text
                x={paddingLeft - 8}
                y={scaleSpreadY(tick) + 3}
                textAnchor="end"
                className="text-[10px] font-mono fill-muted-foreground"
              >
                {tick > 0 ? `+${tick.toFixed(1)}%` : `${tick.toFixed(1)}%`}
              </text>
            </g>
          ))}

          {/* 0.0% Inversion Baseline */}
          <line
            x1={paddingLeft}
            y1={spreadZeroY}
            x2={width - paddingRight}
            y2={spreadZeroY}
            stroke="#6b7280"
            strokeDasharray="3 3"
            strokeWidth="1.1"
          />
          <text
            x={width - paddingRight + 5}
            y={spreadZeroY + 3}
            className="text-[10px] fill-muted-foreground font-semibold"
          >
            0.0% 倒掛線
          </text>

          {/* Spread Positive (>= 0) Amber Area & Line, Negative (< 0) Red Inversion Area & Line */}
          {spreadAreaPath && (
            <>
              <path
                d={spreadAreaPath}
                fill="#f59e0b"
                fillOpacity="0.18"
                clipPath={`url(#macro-spread-pos-${safeId})`}
              />
              <path
                d={spreadAreaPath}
                fill="#ef4444"
                fillOpacity="0.22"
                clipPath={`url(#macro-spread-neg-${safeId})`}
              />
            </>
          )}
          {spreadLinePath && (
            <>
              <path
                d={spreadLinePath}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2"
                clipPath={`url(#macro-spread-pos-${safeId})`}
              />
              <path
                d={spreadLinePath}
                fill="none"
                stroke="#ef4444"
                strokeWidth="2"
                clipPath={`url(#macro-spread-neg-${safeId})`}
              />
            </>
          )}

          {/* Shared Decimated Date labels on X axis */}
          {uniqueTickIndices.map((idx, i) => {
            const item = windowYields[idx];
            if (!item) return null;
            const raw = item.recordDate ? String(item.recordDate).slice(0, 10) : '';
            if (!raw) return null;
            const formatted = raw.replace(/-/g, '/');
            const textAnchor =
              i === 0 ? 'start' : i === uniqueTickIndices.length - 1 ? 'end' : 'middle';
            return (
              <text
                key={`macro-x-tick-${idx}-${raw}`}
                x={scaleX(idx)}
                y={bottomPanelBottom + 18}
                textAnchor={textAnchor}
                className="text-[10px] font-mono fill-muted-foreground"
              >
                {formatted}
              </text>
            );
          })}

          {/* Shared Interactive Hover Crosshair and Dots across all 3 panels */}
          {isHovering && activeIndex !== null && (
            <g>
              <line
                x1={scaleX(activeIndex)}
                y1={topPanelTop}
                x2={scaleX(activeIndex)}
                y2={bottomPanelBottom}
                stroke="#94a3b8"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              {Number.isFinite(corpYield[activeIndex]) && (
                <circle cx={scaleX(activeIndex)} cy={scaleYieldY(corpYield[activeIndex])} r="4" fill="#10b981" stroke="#fff" strokeWidth="2" />
              )}
              {Number.isFinite(us20Y[activeIndex]) && (
                <circle cx={scaleX(activeIndex)} cy={scaleYieldY(us20Y[activeIndex])} r="4" fill="#8b5cf6" stroke="#fff" strokeWidth="2" />
              )}
              {Number.isFinite(us10Y[activeIndex]) && (
                <circle cx={scaleX(activeIndex)} cy={scaleYieldY(us10Y[activeIndex])} r="4" fill="#3b82f6" stroke="#fff" strokeWidth="2" />
              )}
              {Number.isFinite(hyOas[activeIndex]) && (
                <circle
                  cx={scaleX(activeIndex)}
                  cy={scaleHyY(hyOas[activeIndex])}
                  r="4"
                  fill={hyOas[activeIndex] >= 4.0 ? '#ef4444' : '#f43f5e'}
                  stroke="#fff"
                  strokeWidth="2"
                />
              )}
              {Number.isFinite(spread10y2y[activeIndex]) && (
                <circle
                  cx={scaleX(activeIndex)}
                  cy={scaleSpreadY(spread10y2y[activeIndex])}
                  r="4"
                  fill={spread10y2y[activeIndex] < 0 ? '#ef4444' : '#f59e0b'}
                  stroke="#fff"
                  strokeWidth="2"
                />
              )}
            </g>
          )}
        </svg>
      </div>
    );
  }

  // 3. Price Trend & Channel Chart (Unified for Benchmark Index & ETF Drawer)
  if (id.includes('drawdown-radar-chart') || id.includes('kline-chart')) {
    const isEtfDrawer = id.includes('kline-chart');
    const selectedBenchmark: string =
      store?.get?.('/filters/drawdown-benchmark-selector') || '^TWII';
    const selectedAsset: string =
      store?.get?.('/selectedAsset') || '^TWII';
    const activeTicker = isEtfDrawer ? selectedAsset : selectedBenchmark;

    const selectedWindow: string = isEtfDrawer
      ? (store?.get?.('/filters/kline-window-selector') || '6M')
      : (store?.get?.('/filters/drawdown-window-selector') || '6M');
    const showMA: boolean = isEtfDrawer
      ? (store?.get?.('/filters/toggle-kline-ma-switch') !== false)
      : (store?.get?.('/filters/toggle-ma-switch') !== false);
    const showBB: boolean = isEtfDrawer
      ? (store?.get?.('/filters/toggle-kline-bb-switch') !== false)
      : (store?.get?.('/filters/toggle-bb-switch') !== false);
    const showFib: boolean = isEtfDrawer
      ? (store?.get?.('/filters/toggle-kline-fib-switch') !== false)
      : (store?.get?.('/filters/toggle-fib-switch') !== false);

    const benchmarkKeyMap: Record<string, string> = {
      '^TWII': 'twii',
      '^GSPC': 'gspc',
      '^NDX': 'ndx',
      '^SOX': 'sox',
      '^N225': 'n225',
    };
    const benchmarkNameMap: Record<string, string> = {
      '^TWII': '台股加權指數',
      '^GSPC': '標普 500 指數',
      '^NDX': '那斯達克 100 指數',
      '^SOX': '費城半導體指數',
      '^N225': '日經 225 指數',
    };

    const bKey = benchmarkKeyMap[activeTicker] || activeTicker.toLowerCase();
    const bName = benchmarkNameMap[activeTicker] || activeTicker;
    const isBenchmark = activeTicker.startsWith('^');
    const chartHeaderTitle = isEtfDrawer
      ? `${activeTicker} 52 週回撤雷達`
      : `${bName} (${activeTicker}) 52 週回撤雷達`;

    let allQuotes: any[] =
      store?.get?.(`/data/quoteTimeSeries/${activeTicker}`) ||
      store?.get?.('/data/quoteTimeSeries')?.[activeTicker] ||
      store?.get?.('/data/quoteTimeSeries')?.[bKey] ||
      [];

    if (!allQuotes || allQuotes.length === 0) {
      const isLoading = store?.get?.('/loading/quoteTimeSeries');
      return (
        <div className="w-full rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
          <div className="text-base font-semibold tracking-tight text-foreground">{chartHeaderTitle}</div>
          <div className="h-80 w-full bg-muted/20 rounded-lg flex flex-col items-center justify-center text-xs text-muted-foreground gap-2 p-4 text-center">
            {isLoading ? (
              <div className="flex flex-col items-center gap-2 animate-pulse">
                <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <span className="font-medium text-foreground">
                  {isEtfDrawer ? `${activeTicker} 歷史行情序列載入中...` : `${bName} (${activeTicker}) 時間序列載入中...`}
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <span className="text-sm font-semibold text-foreground">
                  {isEtfDrawer ? `未取得 ${activeTicker} 歷史行情數據` : `未取得 ${bName} (${activeTicker}) 指數歷史數據`}
                </span>
                <span className="text-xs text-muted-foreground max-w-sm">
                  {isEtfDrawer
                    ? `後端 getQuoteTimeSeries API 尚未提供此標的之歷史行情時間序列。`
                    : `後端尚未回傳該基準指數的時間序列數據。`}
                </span>
              </div>
            )}
          </div>
        </div>
      );
    }

    // Sort quotes ascending by tradeDate
    const sortedQuotes = [...allQuotes].sort((a, b) =>
      String(a.tradeDate || '').localeCompare(String(b.tradeDate || ''))
    );

    // Full series 52-week peak from cache
    const peak52W = Math.max(
      ...sortedQuotes.map((q) => Number(q.highPrice || q.closePrice || 0))
    );

    // Slice window
    let windowQuotes = sortedQuotes;
    if (selectedWindow === '1M') windowQuotes = sortedQuotes.slice(-22);
    else if (selectedWindow === '3M') windowQuotes = sortedQuotes.slice(-66);
    else if (selectedWindow === '6M') windowQuotes = sortedQuotes.slice(-132);
    else if (selectedWindow === '1Y') windowQuotes = sortedQuotes.slice(-264);
    if (windowQuotes.length === 0) windowQuotes = sortedQuotes;

    const pointsCount = Math.max(2, windowQuotes.length);
    const latestQuote = windowQuotes[windowQuotes.length - 1];
    const latestPrice = Number(latestQuote.closePrice);

    // Window extremes (anchor for Fibonacci Retracement within active Time Window)
    const windowPriceMax = Math.max(
      ...windowQuotes.map((q) => Number(q.highPrice || q.closePrice || 0))
    );
    const windowPriceMin = Math.min(
      ...windowQuotes.map((q) => Number(q.lowPrice || q.closePrice || 0))
    );
    const windowRange = Math.max(1, windowPriceMax - windowPriceMin);

    // Current Retracement on the Fibonacci Retracement Base:
    // Retracement % = ((Price - windowPriceMax) / windowRange) * 100
    // Top (windowPriceMax) = 0.0%, Floor (windowPriceMin) = -100.0%
    const currentFibDD = Number(
      (((latestPrice - windowPriceMax) / windowRange) * 100).toFixed(2)
    );

    // Fibonacci Drawdown map for each quote in window
    const fibDDMap = new Map<any, number>();
    windowQuotes.forEach((q) => {
      const price = Number(q.closePrice || 0);
      const dd = ((price - windowPriceMax) / windowRange) * 100;
      fibDDMap.set(q, Number(dd.toFixed(2)));
    });

    // Fibonacci Retracement: 7 Levels anchored to Time Window [windowPriceMin, windowPriceMax]
    const fibLevels = [
      { pct: 0.0, label: '0.0% 頂部', color: '#64748b', pts: windowPriceMax },
      { pct: -23.6, label: '-23.6% 呼吸線', color: '#10b981', pts: windowPriceMax - 0.236 * windowRange },
      { pct: -38.2, label: '-38.2% 撈底線', color: '#f59e0b', pts: windowPriceMax - 0.382 * windowRange },
      { pct: -50.0, label: '-50.0% 平衡線', color: '#3b82f6', pts: windowPriceMax - 0.500 * windowRange },
      { pct: -61.8, label: '-61.8% 超跌線', color: '#8b5cf6', pts: windowPriceMax - 0.618 * windowRange },
      { pct: -76.4, label: '-76.4% 救災線', color: '#ef4444', pts: windowPriceMax - 0.764 * windowRange },
      { pct: -100.0, label: '-100.0% 地板', color: '#64748b', pts: windowPriceMin },
    ];

    // Compute Y-Axis Domain [yMin, yMax] based on all visible/active indicators
    let domainMax = windowPriceMax;
    let domainMin = windowPriceMin;

    if (showMA) {
      windowQuotes.forEach((q) => {
        if (q.ma20) { domainMax = Math.max(domainMax, Number(q.ma20)); domainMin = Math.min(domainMin, Number(q.ma20)); }
        if (q.ma60) { domainMax = Math.max(domainMax, Number(q.ma60)); domainMin = Math.min(domainMin, Number(q.ma60)); }
        if (q.ma120) { domainMax = Math.max(domainMax, Number(q.ma120)); domainMin = Math.min(domainMin, Number(q.ma120)); }
        if (q.ma240) { domainMax = Math.max(domainMax, Number(q.ma240)); domainMin = Math.min(domainMin, Number(q.ma240)); }
      });
    }

    if (showBB) {
      windowQuotes.forEach((q) => {
        if (q.bbUpper) domainMax = Math.max(domainMax, Number(q.bbUpper));
        if (q.bbLower) domainMin = Math.min(domainMin, Number(q.bbLower));
      });
    }

    // Calculate "Nice Round Numbers" for Y-Axis (e.g. 30000, 35000, 40000, 45000, 50000)
    const calculateNiceTicks = (dataMin: number, dataMax: number, targetCount = 5) => {
      const range = Math.max(1, dataMax - dataMin);
      const rawStep = range / (targetCount - 1);
      const power = Math.floor(Math.log10(rawStep));
      const magnitude = Math.pow(10, power);
      const normalized = rawStep / magnitude;

      let step = magnitude;
      if (normalized < 1.5) {
        step = 1 * magnitude;
      } else if (normalized < 3) {
        step = 2 * magnitude;
      } else if (normalized < 7) {
        step = 5 * magnitude;
      } else {
        step = 10 * magnitude;
      }

      const niceMin = Math.floor(dataMin / step) * step;
      const niceMax = Math.ceil(dataMax / step) * step;

      const ticks: number[] = [];
      for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
        ticks.push(Math.round(v));
      }

      return { ticks, niceMin, niceMax };
    };

    const { ticks: yTicks, niceMin: yMin, niceMax: yMax } = calculateNiceTicks(domainMin, domainMax, 5);

    // Layout coordinates - symmetric padding ensures chart is geometrically centered
    const width = chartWidth || 860;
    const height = 340;
    const paddingLeft = 125;
    const paddingRight = 125;
    const paddingTop = 32;
    const paddingBottom = 42;

    const scaleY = (v: number) =>
      paddingTop + ((yMax - v) / (yMax - yMin)) * (height - paddingTop - paddingBottom);
    const scaleX = (idx: number) =>
      paddingLeft + (idx / (pointsCount - 1)) * (width - paddingLeft - paddingRight);

    // Close price path & gradient area
    const pricePath = windowQuotes.reduce(
      (acc, q, idx) =>
        `${acc} ${idx === 0 ? 'M' : 'L'} ${scaleX(idx)} ${scaleY(Number(q.closePrice))}`,
      ''
    );
    const priceAreaPath = `${pricePath} L ${scaleX(pointsCount - 1)} ${scaleY(yMin)} L ${scaleX(0)} ${scaleY(yMin)} Z`;

    // 4 Moving Average paths (20MA, 60MA, 120MA, 240MA)
    const makeMaPath = (key: 'ma20' | 'ma60' | 'ma120' | 'ma240') => {
      const valid = windowQuotes
        .map((q, idx) => ({ idx, val: q[key] ? Number(q[key]) : null }))
        .filter((p) => p.val !== null);
      if (valid.length === 0) return '';
      return valid.reduce(
        (acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${scaleX(p.idx)} ${scaleY(p.val!)}`,
        ''
      );
    };

    const ma20Path = makeMaPath('ma20');
    const ma60Path = makeMaPath('ma60');
    const ma120Path = makeMaPath('ma120');
    const ma240Path = makeMaPath('ma240');

    // Bollinger Band envelope & lines (Upper, Middle 20MA, Lower)
    const bbValid = windowQuotes
      .map((q, idx) => ({
        idx,
        upper: q.bbUpper ? Number(q.bbUpper) : null,
        middle: q.bbMiddle ? Number(q.bbMiddle) : (q.ma20 ? Number(q.ma20) : null),
        lower: q.bbLower ? Number(q.bbLower) : null,
      }))
      .filter((p) => p.upper !== null && p.lower !== null);

    let bbAreaPath = '';
    let bbUpperPath = '';
    let bbMiddlePath = '';
    let bbLowerPath = '';

    if (bbValid.length > 0) {
      const upperPart = bbValid.reduce(
        (acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${scaleX(p.idx)} ${scaleY(p.upper!)}`,
        ''
      );
      const lowerPart = bbValid
        .slice()
        .reverse()
        .reduce(
          (acc, p) => `${acc} L ${scaleX(p.idx)} ${scaleY(p.lower!)}`,
          ''
        );
      bbAreaPath = `${upperPart} ${lowerPart} Z`;

      bbUpperPath = upperPart;
      bbLowerPath = bbValid.reduce(
        (acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${scaleX(p.idx)} ${scaleY(p.lower!)}`,
        ''
      );
      bbMiddlePath = bbValid
        .filter((p) => p.middle !== null)
        .reduce(
          (acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${scaleX(p.idx)} ${scaleY(p.middle!)}`,
          ''
        );
    }

    // X Axis Date Labels
    const tickIndices = [
      0,
      Math.floor(pointsCount * 0.25),
      Math.floor(pointsCount * 0.5),
      Math.floor(pointsCount * 0.75),
      pointsCount - 1,
    ];
    const dateLabels = tickIndices.map((idx) => {
      const q = windowQuotes[Math.min(idx, pointsCount - 1)];
      return q?.tradeDate ? String(q.tradeDate).slice(5, 10) : '';
    });

    const formatPoints = (pts: number) => {
      return isBenchmark
        ? `${Math.round(pts).toLocaleString()} 點`
        : `${pts.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 元`;
    };

    // Status badge anchored to Fibonacci Retracement zones
    let statusBadge = {
      text: `🛡️ 多頭呼吸區 (回撤 ${currentFibDD}%)`,
      color: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    };
    if (currentFibDD <= -76.4) {
      statusBadge = {
        text: `🚨 黑天鵝救災區 (回撤 ${currentFibDD}%)`,
        color: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
      };
    } else if (currentFibDD <= -61.8) {
      statusBadge = {
        text: `💎 超跌黃金坑 (回撤 ${currentFibDD}%)`,
        color: 'bg-purple-500/15 text-purple-600 dark:text-purple-400',
      };
    } else if (currentFibDD <= -50.0) {
      statusBadge = {
        text: `⚡ 多空平衡修正 (回撤 ${currentFibDD}%)`,
        color: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
      };
    } else if (currentFibDD <= -38.2) {
      statusBadge = {
        text: `⚠️ 黃金防守線加碼 (回撤 ${currentFibDD}%)`,
        color: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
      };
    } else if (currentFibDD <= -23.6) {
      statusBadge = {
        text: `📉 拉回修正區 (回撤 ${currentFibDD}%)`,
        color: 'bg-teal-500/15 text-teal-600 dark:text-teal-400',
      };
    }

    const hoverQuote = hoverIndex !== null ? windowQuotes[hoverIndex] : null;
    const hoverPrice = hoverQuote ? Number(hoverQuote.closePrice) : null;
    const hoverDate = hoverQuote?.tradeDate ? String(hoverQuote.tradeDate).slice(0, 10) : '';
    const hoverDD =
      hoverQuote && fibDDMap.has(hoverQuote)
        ? fibDDMap.get(hoverQuote)!
        : null;

    return (
      <div ref={containerRef} className="w-full rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
        {/* Dynamic Header with Key Indicators - Prominently showing Index Points and Fibonacci Retracement */}
        <div className="flex flex-wrap items-center justify-between border-b border-border pb-3 gap-2">
          <div>
            <div className="text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
              <span>{chartHeaderTitle}</span>
              <span className="text-xs px-2 py-0.5 rounded font-mono bg-secondary text-secondary-foreground font-normal">
                視窗: {selectedWindow}
              </span>
            </div>
            <div className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>{isBenchmark ? '最新指數點數' : '最新市價'}: <strong className="text-sm font-mono font-bold text-rose-600 dark:text-rose-400">{formatPoints(latestPrice)}</strong></span>
              <span>視窗頂部 (0.0%): <strong className="text-foreground font-mono font-semibold">{formatPoints(windowPriceMax)}</strong></span>
              <span>視窗地板 (-100.0%): <strong className="text-foreground font-mono font-semibold">{formatPoints(windowPriceMin)}</strong></span>
              <span>當前黃金分割回撤: <strong className="text-rose-600 dark:text-rose-400 font-mono font-bold">{currentFibDD}%</strong></span>
              <span>{isBenchmark ? '52 週最高點數' : '52 週最高價'}: <strong className="text-foreground font-mono font-semibold">{formatPoints(peak52W)}</strong></span>
            </div>
          </div>
          <span className={`text-xs px-3 py-1 rounded-md font-semibold ${statusBadge.color}`}>
            {statusBadge.text}
          </span>
        </div>

        {/* Legend Toolbar with 4 MAs, BB, and Fib 7 Levels */}
        <div className="flex flex-wrap items-center justify-between text-xs text-muted-foreground gap-2">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5 font-medium text-foreground">
              <span className="w-3 h-1 bg-rose-500 rounded-full inline-block"></span>
              收盤走勢
            </span>
            {showMA && (
              <>
                <span className="flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
                  <span className="w-3 h-0.5 bg-amber-500 inline-block"></span>
                  20MA (月線)
                </span>
                <span className="flex items-center gap-1.5 font-medium text-purple-600 dark:text-purple-400">
                  <span className="w-3 h-0.5 bg-purple-500 inline-block"></span>
                  60MA (季線)
                </span>
                <span className="flex items-center gap-1.5 font-medium text-orange-600 dark:text-orange-400">
                  <span className="w-3 h-0.5 bg-orange-500 inline-block"></span>
                  120MA (半年線)
                </span>
                <span className="flex items-center gap-1.5 font-medium text-blue-600 dark:text-blue-400">
                  <span className="w-3 h-0.5 bg-blue-500 inline-block"></span>
                  240MA (年線)
                </span>
              </>
            )}
            {showBB && (
              <span className="flex items-center gap-1.5 font-medium text-sky-600 dark:text-sky-400">
                <span className="w-3 h-2 bg-sky-500/20 border border-sky-400 rounded-sm inline-block"></span>
                布林通道 (上軌 / 中線20MA / 下軌)
              </span>
            )}
            {showFib && (
              <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
                <span className="w-3 h-0.5 border-b border-dashed border-foreground inline-block"></span>
                黃金分割 7 級防線 (0% ~ -100%)
              </span>
            )}
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">
            52W Peak: {formatPoints(peak52W)} | 視窗區間: {formatPoints(windowPriceMin)} ~ {formatPoints(windowPriceMax)}
          </span>
        </div>

        {/* Interactive Hover Inspection Strip - Positioned Directly Above Chart Canvas */}
        <div className="min-h-[38px] flex items-center justify-between px-3.5 py-1.5 rounded-lg bg-muted/40 border border-border text-xs">
          {hoverQuote && hoverPrice !== null ? (
            <div className="flex flex-wrap items-center gap-3 font-mono">
              <span className="px-2 py-0.5 rounded bg-primary text-primary-foreground text-[11px] font-bold flex items-center gap-1 shadow-sm">
                📍 游標檢視
              </span>
              <span className="font-semibold text-foreground">📅 {hoverDate}</span>
              <span className="text-muted-foreground/50">|</span>
              <span>
                {isBenchmark ? '游標點數' : '游標價格'}: <strong className="text-rose-600 dark:text-rose-400 font-bold text-sm">{formatPoints(hoverPrice)}</strong>
              </span>
              <span className="text-muted-foreground/50">|</span>
              <span>
                回撤幅度: <strong className="text-foreground font-bold">{hoverDD !== null ? (hoverDD === 0 ? '0.0% (頂部)' : `${hoverDD}%`) : '0.0%'}</strong>
              </span>
            </div>
          ) : (
            <div className="text-muted-foreground flex items-center gap-2 font-mono text-[11px]">
              <span className="text-primary font-bold">💡 互動反饋:</span>
              <span>
                {isBenchmark
                  ? '滑鼠移動於圖表上方時，此處即時回傳歷史點位、收盤點數與黃金分割回撤幅度'
                  : '滑鼠移動於圖表上方時，此處即時回傳歷史走勢、收盤價格與黃金分割回撤幅度'}
              </span>
            </div>
          )}
          <span className="font-mono text-[11px] text-muted-foreground hidden sm:inline-block">
            {hoverQuote ? `${activeTicker} 錨點` : `視窗資料共 ${pointsCount} 筆`}
          </span>
        </div>

        {/* SVG Chart - Responsive Full Width & 0-Drift Precision Coordinates */}
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="w-full h-80 overflow-visible cursor-crosshair"
          onMouseMove={(e) => {
            const svg = e.currentTarget;
            const pt = svg.createSVGPoint();
            pt.x = e.clientX;
            pt.y = e.clientY;
            const ctm = svg.getScreenCTM();
            if (!ctm) return;
            const svgP = pt.matrixTransform(ctm.inverse());
            const chartAreaWidth = width - paddingLeft - paddingRight;
            if (svgP.x >= paddingLeft && svgP.x <= width - paddingRight) {
              const ratio = (svgP.x - paddingLeft) / chartAreaWidth;
              const idx = Math.min(
                pointsCount - 1,
                Math.max(0, Math.round(ratio * (pointsCount - 1)))
              );
              setHoverIndex(idx);
            }
          }}
          onMouseLeave={() => setHoverIndex(null)}
        >
          <defs>
            <linearGradient id="price-radar-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ef4444" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#ef4444" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Left Y Axis Title */}
          <text
            x={paddingLeft - 8}
            y={paddingTop - 12}
            textAnchor="end"
            className="text-[10px] font-bold font-mono fill-muted-foreground"
          >
            {isBenchmark ? '指數點數' : '市價 (元)'}
          </text>

          {/* Left Y Axis Ticks (Real Points) */}
          {yTicks.map((tickVal) => (
            <g key={tickVal}>
              <line
                x1={paddingLeft}
                y1={scaleY(tickVal)}
                x2={width - paddingRight}
                y2={scaleY(tickVal)}
                stroke="currentColor"
                strokeOpacity="0.08"
              />
              <text
                x={paddingLeft - 8}
                y={scaleY(tickVal) + 4}
                textAnchor="end"
                className="text-[10px] font-mono fill-muted-foreground"
              >
                {formatPoints(tickVal)}
              </text>
            </g>
          ))}

          {/* Fibonacci Retracement Lines (7 Levels within Time Window) */}
          {showFib &&
            fibLevels.map((lvl) => {
              const y = scaleY(lvl.pts);
              return (
                <g key={lvl.pct}>
                  <line
                    x1={paddingLeft}
                    y1={y}
                    x2={width - paddingRight}
                    y2={y}
                    stroke={lvl.color}
                    strokeDasharray="4 4"
                    strokeWidth="1.2"
                  />
                  <text
                    x={width - paddingRight + 8}
                    y={y + 3}
                    style={{ fill: lvl.color }}
                    className="text-[10px] font-mono font-semibold"
                  >
                    {lvl.label} ({formatPoints(lvl.pts)})
                  </text>
                </g>
              );
            })}

          {/* Bollinger Band System (Upper, Middle 20MA, Lower, and Shaded Cloud) */}
          {showBB && (
            <g>
              {bbAreaPath && (
                <path
                  d={bbAreaPath}
                  fill="#0ea5e9"
                  fillOpacity="0.12"
                />
              )}
              {bbUpperPath && (
                <path
                  d={bbUpperPath}
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.85"
                />
              )}
              {bbLowerPath && (
                <path
                  d={bbLowerPath}
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.85"
                />
              )}
              {bbMiddlePath && (
                <path
                  d={bbMiddlePath}
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth="1.8"
                  strokeDasharray="4 2"
                />
              )}
            </g>
          )}

          {/* Close Price Area Gradient */}
          <path d={priceAreaPath} fill="url(#price-radar-grad)" />

          {/* 4 Moving Average Curves */}
          {showMA && (
            <>
              {ma20Path && <path d={ma20Path} fill="none" stroke="#eab308" strokeWidth="1.8" />}
              {ma60Path && <path d={ma60Path} fill="none" stroke="#a855f7" strokeWidth="1.8" />}
              {ma120Path && <path d={ma120Path} fill="none" stroke="#f97316" strokeWidth="1.8" />}
              {ma240Path && <path d={ma240Path} fill="none" stroke="#3b82f6" strokeWidth="1.8" />}
            </>
          )}

          {/* Primary Close Price Curve */}
          <path d={pricePath} fill="none" stroke="#ef4444" strokeWidth="2.5" />

          {/* Latest Point Marker (Clean static indicator) */}
          <circle
            cx={scaleX(pointsCount - 1)}
            cy={scaleY(latestPrice)}
            r="4.5"
            fill="#ef4444"
            stroke="#ffffff"
            strokeWidth="2"
          />

          {/* Interactive Hover Crosshair with Non-Obtrusive TradingView-Style Axis Badges */}
          {hoverIndex !== null && hoverQuote && hoverPrice !== null && (
            <g>
              {/* Vertical Crosshair Line */}
              <line
                x1={scaleX(hoverIndex)}
                y1={paddingTop}
                x2={scaleX(hoverIndex)}
                y2={height - paddingBottom}
                stroke="#64748b"
                strokeDasharray="3 3"
                strokeWidth="1.2"
              />
              {/* Horizontal Crosshair Line */}
              <line
                x1={paddingLeft}
                y1={scaleY(hoverPrice)}
                x2={width - paddingRight}
                y2={scaleY(hoverPrice)}
                stroke="#64748b"
                strokeDasharray="3 3"
                strokeWidth="1.2"
              />
              {/* Intersection Dot */}
              <circle
                cx={scaleX(hoverIndex)}
                cy={scaleY(hoverPrice)}
                r="4.5"
                fill="#3b82f6"
                stroke="#ffffff"
                strokeWidth="2"
              />

              {/* Left Y-axis Price Axis Pill (TradingView-style) */}
              <g>
                <rect
                  x={paddingLeft - 82}
                  y={scaleY(hoverPrice) - 10}
                  width="74"
                  height="20"
                  rx="4"
                  fill="#0f172a"
                  stroke="#3b82f6"
                  strokeWidth="1"
                />
                <text
                  x={paddingLeft - 45}
                  y={scaleY(hoverPrice) + 4}
                  textAnchor="middle"
                  fill="#ffffff"
                  className="text-[10px] font-mono font-bold"
                >
                  {formatPoints(hoverPrice)}
                </text>
              </g>

              {/* Right Y-axis Drawdown Axis Pill (TradingView-style) */}
              {hoverDD !== null && (
                <g>
                  <rect
                    x={width - paddingRight + 8}
                    y={scaleY(hoverPrice) - 10}
                    width="64"
                    height="20"
                    rx="4"
                    fill="#0f172a"
                    stroke="#ef4444"
                    strokeWidth="1"
                  />
                  <text
                    x={width - paddingRight + 40}
                    y={scaleY(hoverPrice) + 4}
                    textAnchor="middle"
                    fill="#f87171"
                    className="text-[10px] font-mono font-bold"
                  >
                    {hoverDD === 0 ? '0.0%' : `${hoverDD}%`}
                  </text>
                </g>
              )}

              {/* Bottom X-axis Date Axis Pill (TradingView-style) */}
              {(() => {
                const pillW = 80;
                const pillX = Math.max(
                  paddingLeft,
                  Math.min(width - paddingRight - pillW, scaleX(hoverIndex) - pillW / 2)
                );
                return (
                  <g>
                    <rect
                      x={pillX}
                      y={height - paddingBottom + 3}
                      width={pillW}
                      height="20"
                      rx="4"
                      fill="#0f172a"
                      stroke="#3b82f6"
                      strokeWidth="1"
                    />
                    <text
                      x={pillX + pillW / 2}
                      y={height - paddingBottom + 17}
                      textAnchor="middle"
                      fill="#ffffff"
                      className="text-[10px] font-mono font-semibold"
                    >
                      {hoverDate}
                    </text>
                  </g>
                );
              })()}
            </g>
          )}

          {/* X Axis Date Labels */}
          {dateLabels.map((lbl, idx) => {
            const x =
              paddingLeft +
              (idx / (dateLabels.length - 1)) *
                (width - paddingLeft - paddingRight);
            return (
              <text
                key={`${lbl}-${idx}`}
                x={x}
                y={height - paddingBottom + 16}
                textAnchor="middle"
                className="text-[10px] font-mono fill-muted-foreground"
              >
                {lbl}
              </text>
            );
          })}
        </svg>
      </div>
    );
  }

  // 4. Pairwise Matrix Heatmap Chart
  if (id.includes('pairwise-matrix-chart')) {
    const rawMatrix: any[] = store?.get?.('/data/listPairwiseMatrix') || [];
    return <PairwiseMatrixHeatmap label={label} rawMatrix={rawMatrix} store={store} />;
  }

  // 5. Spider / Radar Chart
  if (id.includes('spider-radar-chart')) {
    const selectedTicker = store?.get?.('/selectedAsset') || store?.get?.('/filters/seedTicker');
    const candidates: any[] = store?.get?.('/data/getOrthogonalCandidates') || [];
    let current = candidates.find((c: any) => c.ticker === selectedTicker);
    if (!current) {
      const clusters: any[] = store?.get?.('/data/getClusteredCandidates') || [];
      for (const cl of clusters) {
        if (cl.leader?.ticker === selectedTicker) {
          current = cl.leader;
          break;
        }
        const alt = cl.alternatives?.find((a: any) => a.ticker === selectedTicker || a.score?.ticker === selectedTicker);
        if (alt) {
          current = alt.score || alt;
          break;
        }
      }
    }
    if (!current) {
      current = candidates[0];
    }

    if (!current) {
      return (
        <div className="w-full rounded-xl border border-border bg-card p-6 shadow-sm flex flex-col items-center space-y-3 animate-pulse">
          <div className="w-full flex items-center justify-between border-b border-border pb-3">
            <div className="text-base font-semibold tracking-tight text-foreground">{label}</div>
            <span className="text-xs font-mono text-muted-foreground">多因子評分</span>
          </div>
          <div className="w-64 h-64 bg-muted/20 rounded-full flex items-center justify-center text-xs text-muted-foreground">
            請自天梯榜點擊標的查看因子透視
          </div>
        </div>
      );
    }

    const tickerTitle = `${current.ticker || selectedTicker || ''} ${current.name || ''}`.trim();
    const activeAssetClass =
      current.assetClass ||
      current.score?.assetClass ||
      store?.get?.('/filters/asset-class-selector') ||
      (String(current.ticker || '').endsWith('B') ? 'DEFENSIVE' : 'CORE');

    const isCore = activeAssetClass === 'CORE';
    const isDefensive = activeAssetClass === 'DEFENSIVE' || String(current.ticker || '').endsWith('B');

    // Mathematical scoring models strictly aligned with domain GlobalAssetScoreEvaluationService:
    // 1. CORE: 1/3 R² + 1/3 DCA Rank + 1/3 AUM (No Return, No Sharpe)
    // 2. SATELLITE: 50% MOM(12M) + 25% KER + 25% Sharpe (Gate: 90D Vol >= 18% & MOM > 0; NO AUM)
    // 3. DEFENSIVE: 70% YTM + 30% AUM (No Return, No DCA)

    if (isDefensive) {
      const hasYtm = current.ytm !== undefined && current.ytm !== null;
      const ytmVal = hasYtm ? Number(current.ytm) : null;
      const hasAum = current.fundSizeTwd !== undefined && current.fundSizeTwd !== null;
      const aumVal = hasAum ? Number(current.fundSizeTwd) : null;
      // Objective domain benchmarks:
      // YTM: 0% = 3.5% (FRED LOW_YIELD_HARVEST floor), 100% = 5.0% (FRED HIGH_YIELD_ACCUMULATION threshold), can exceed 100%
      const ytmPct = ytmVal !== null ? Math.max(0, ((ytmVal - 0.035) / (0.05 - 0.035)) * 100) : 0;
      // AUM: 0% = 20億 (Stage 1 gate), 100% = 2,000億 (100x gate, log10 ratio = 2), can exceed 100%
      const aumPct = aumVal !== null && aumVal > 20e8 ? Math.max(0, (Math.log10(aumVal / 20e8) / 2) * 100) : 0;
      const compScore =
        current.compositeScore !== undefined && current.compositeScore !== null
          ? Number(current.compositeScore).toFixed(1)
          : '--';

      return (
        <div className="w-full rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between border-b border-border pb-3 gap-2">
            <div>
              <div className="text-base font-semibold tracking-tight text-foreground">
                {tickerTitle || label} · 雙因子防禦定價透視
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                防禦標的嚴格依循 70% YTM + 30% AUM 雙因子模型（不採納歷史報酬與散戶 DCA 評分）
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs px-2.5 py-1 rounded-md font-mono bg-blue-500/15 text-blue-600 dark:text-blue-400 font-semibold">
                綜合評分: {compScore !== '--' ? `${compScore} 分` : '--'}
              </span>
              <span className="text-xs px-2.5 py-1 rounded-md font-medium bg-secondary text-secondary-foreground">
                防禦債券模型
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            {/* Factor 1: YTM */}
            <div className="p-4 rounded-lg border border-border bg-card shadow-xs space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  💎 YTM 實質到期殖利率
                </span>
                <span className="font-mono font-bold text-primary">權重 70.0%</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono tracking-tight text-foreground">
                  {ytmVal !== null ? `${(ytmVal * 100).toFixed(2)}%` : '--'}
                </span>
                <span className="text-xs text-muted-foreground font-mono">
                  {ytmVal !== null ? `基準達成 ${ytmPct.toFixed(0)}%` : '無數據'}
                </span>
              </div>
              <div className="w-full bg-muted/40 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, ytmPct)}%` }}
                ></div>
              </div>
              <div className="text-[11px] text-muted-foreground">
                債券 ETF 預期持有至到期年化殖利率（收益核心權重 70%，3.5%~5.0% 基準）
              </div>
            </div>

            {/* Factor 2: AUM */}
            <div className="p-4 rounded-lg border border-border bg-card shadow-xs space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                  🛡️ AUM 規模深度安全墊
                </span>
                <span className="font-mono font-bold text-primary">權重 30.0%</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono tracking-tight text-foreground">
                  {aumVal !== null ? `${(aumVal / 1e8).toFixed(1)} 億` : '--'}
                </span>
                <span className="text-xs text-muted-foreground font-mono">
                  {aumVal !== null ? `基準達成 ${aumPct.toFixed(0)}%` : '無數據'}
                </span>
              </div>
              <div className="w-full bg-muted/40 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-blue-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, aumPct)}%` }}
                ></div>
              </div>
              <div className="text-[11px] text-muted-foreground">
                基金總資產規模、初級市場造市深度與流動性安全墊（權重 30%，20億~2,000億對數基準）
              </div>
            </div>
          </div>
        </div>
      );
    }

    const factors = isCore
      ? [
          {
            name: 'R² 基準擬合 (33.3%)',
            label: 'R² 貼合度',
            weight: '33.3%',
            // 0% = 0.90 (Stage 1 Core gate), 100% = 0.95 (empirical TAIEX R² ceiling)
            val: current.rSquared !== undefined && current.rSquared !== null
              ? Math.min(1, Math.max(0, (Number(current.rSquared) - 0.9) / 0.05))
              : 0,
            display: current.rSquared !== undefined && current.rSquared !== null
              ? Number(current.rSquared).toFixed(4)
              : '--',
            desc: '加權指數擬合判定係數 R²',
          },
          {
            name: 'DCA 定額人氣 (33.3%)',
            label: '定額人氣',
            weight: '33.3%',
            // 0% = unranked (>20 or null), 100% = Rank #1, capped at 100%
            val:
              current.dcaRank !== undefined &&
              current.dcaRank !== null &&
              Number(current.dcaRank) > 0 &&
              Number(current.dcaRank) <= 20
                ? Math.min(1, Math.max(0, (21 - Number(current.dcaRank)) / 20))
                : 0,
            display: current.dcaRank !== undefined && current.dcaRank !== null && Number(current.dcaRank) > 0
              ? `第 ${current.dcaRank} 名`
              : '--',
            desc: '散戶定期定額戶數人氣黏著度',
          },
          {
            name: 'AUM 規模深度 (33.3%)',
            label: '規模流動性',
            weight: '33.3%',
            // 0% = 20億 (Stage 1 gate), 100% = 2,000億 (100x gate, log10 ratio = 2), can exceed 100%
            val:
              current.fundSizeTwd !== undefined &&
              current.fundSizeTwd !== null &&
              Number(current.fundSizeTwd) > 20e8
                ? Math.max(0, Math.log10(Number(current.fundSizeTwd) / 20e8) / 2)
                : 0,
            display: current.fundSizeTwd !== undefined && current.fundSizeTwd !== null
              ? `${(Number(current.fundSizeTwd) / 1e8).toFixed(1)} 億`
              : '--',
            desc: '基金資產總規模造市流動性',
          },
        ]
      : [
          {
            name: '12M 動能 (50.0%)',
            label: '12M 動能 MOM',
            weight: '50.0%',
            // 0% = 0% (Stage 1 gate), 100% = +100% (1.0), can exceed 100%
            val: current.momentum12m !== undefined && current.momentum12m !== null
              ? Math.max(0, Number(current.momentum12m) / 1.0)
              : 0,
            display: current.momentum12m !== undefined && current.momentum12m !== null
              ? `${(Number(current.momentum12m) * 100).toFixed(1)}%`
              : '--',
            desc: '近 12 個月價格超額動能表現',
          },
          {
            name: 'KER 趨勢平滑 (25.0%)',
            label: '考夫曼效率',
            weight: '25.0%',
            // 0% = 0.00, 100% = 0.25 (daily bar trend ceiling), can exceed 100%
            val: current.kaufmanEr !== undefined && current.kaufmanEr !== null
              ? Math.max(0, Number(current.kaufmanEr) / 0.25)
              : 0,
            display: current.kaufmanEr !== undefined && current.kaufmanEr !== null
              ? Number(current.kaufmanEr).toFixed(3)
              : '--',
            desc: '考夫曼效率比 (趨勢順滑度)',
          },
          {
            name: '夏普比率 Sharpe (25.0%)',
            label: '夏普比率',
            weight: '25.0%',
            // 0% = 0.00, 100% = 3.00, can exceed 100%
            val: current.sharpeRatio !== undefined && current.sharpeRatio !== null
              ? Math.max(0, Number(current.sharpeRatio) / 3.0)
              : 0,
            display: current.sharpeRatio !== undefined && current.sharpeRatio !== null
              ? Number(current.sharpeRatio).toFixed(2)
              : '--',
            desc: '風險調整後超額報酬能力',
          },
        ];

    const size = 260;
    const center = size / 2;
    const radius = 80;
    const numAxes = factors.length;
    const angleSlice = (Math.PI * 2) / numAxes;

    const coords = factors.map((f, i) => {
      const angle = angleSlice * i - Math.PI / 2;
      const x = center + radius * f.val * Math.cos(angle);
      const y = center + radius * f.val * Math.sin(angle);
      return { x, y, ...f };
    });

    const polygonPath =
      coords.reduce((acc, c, idx) => `${acc} ${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`, '') + ' Z';

    const modelBadgeText = isCore
      ? '核心大盤模型 (33.3% R² + 33.3% DCA + 33.3% AUM)'
      : '動能衛星模型 (50% 12M動能 + 25% KER + 25% 夏普)';

    const modelExplanation = isCore
      ? '核心標的嚴格依循 1/3 R² + 1/3 DCA 人氣 + 1/3 AUM 規模評分，不採納短期報酬或夏普評分。'
      : '衛星標的嚴格依循 50% 12M動能 + 25% KER + 25% 夏普評分（門檻: 90D波動 >= 18% & MOM > 0，不採納 AUM 規模評分）。';

    return (
      <div className="w-full rounded-xl border border-border bg-card p-6 shadow-sm flex flex-col items-center space-y-4">
        <div className="w-full flex flex-wrap items-center justify-between border-b border-border pb-3 gap-2">
          <div>
            <div className="text-base font-semibold tracking-tight text-foreground">
              {tickerTitle || label} · 多因子體質透視
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">{modelExplanation}</div>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-md font-mono bg-secondary text-secondary-foreground font-medium">
            {modelBadgeText}
          </span>
        </div>

        {/* 3-Axis Triangle Radar SVG */}
        <svg viewBox={`0 0 ${size} ${size}`} className="w-64 h-64 overflow-visible">
          {/* Concentric Triangles */}
          {[0.25, 0.5, 0.75, 1.0].map((level) => {
            const poly = factors
              .map((_, i) => {
                const angle = angleSlice * i - Math.PI / 2;
                return `${center + radius * level * Math.cos(angle)},${center + radius * level * Math.sin(angle)}`;
              })
              .join(' ');
            return (
              <polygon
                key={level}
                points={poly}
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.15"
                strokeWidth="1"
              />
            );
          })}

          {/* Axes & Labels */}
          {factors.map((f, i) => {
            const angle = angleSlice * i - Math.PI / 2;
            const x2 = center + radius * Math.cos(angle);
            const y2 = center + radius * Math.sin(angle);
            const labelX = center + (radius + 26) * Math.cos(angle);
            const labelY = center + (radius + 18) * Math.sin(angle);

            return (
              <g key={f.name}>
                <line x1={center} y1={center} x2={x2} y2={y2} stroke="currentColor" strokeOpacity="0.25" />
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor="middle"
                  className="text-[10px] font-semibold fill-foreground"
                >
                  {f.name}
                </text>
              </g>
            );
          })}

          {/* Factor Polygon Area */}
          <path d={polygonPath} fill="#3b82f6" fillOpacity="0.35" stroke="#3b82f6" strokeWidth="2.5" />

          {/* Vertex Circles */}
          {coords.map((c) => (
            <circle key={c.name} cx={c.x} cy={c.y} r="4" fill="#3b82f6" stroke="#ffffff" strokeWidth="2" />
          ))}
        </svg>

        {/* 3 Factor Breakdown Detail Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full pt-1">
          {factors.map((f) => (
            <div key={f.name} className="p-3 rounded-lg border border-border bg-card/60 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">{f.label}</span>
                <span className="font-mono text-[11px] font-bold text-primary">{f.weight}</span>
              </div>
              <div className="text-lg font-bold font-mono tracking-tight text-foreground">{f.display}</div>
              <div className="text-[10px] text-muted-foreground">{f.desc}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Fallback Generic Clean SVG Chart
  return (
    <div className="w-full rounded-xl border border-border bg-card p-6 shadow-sm flex flex-col items-center justify-center text-center space-y-2">
      <div className="text-xl font-bold font-mono text-foreground">{label}</div>
      <div className="text-xs text-muted-foreground">數據流來源: {props.data_ref || '自動整合指標'}</div>
    </div>
  );
}

// ============================================================================
// Pairwise Matrix Heatmap Component
// ============================================================================
export interface PairwiseMatrixHeatmapProps {
  label: string;
  rawMatrix: any[];
  store?: any;
}

export function PairwiseMatrixHeatmap({ label, rawMatrix, store }: PairwiseMatrixHeatmapProps) {
  const [scope, setScope] = useState<'top10' | 'top20' | 'all'>('top10');
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredCell, setHoveredCell] = useState<{
    base: string;
    target: string;
    r2: number;
    category: 'ORTHOGONAL' | 'NEUTRAL' | 'COLLINEAR';
    corr?: number;
  } | null>(null);

  if (!rawMatrix || rawMatrix.length === 0) {
    return (
      <div id="pairwise-matrix-chart" className="w-full rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
        <div className="text-base font-semibold tracking-tight text-foreground">{label}</div>
        <div className="h-48 w-full bg-muted/15 border border-dashed border-border rounded-lg flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground p-6">
          <span className="text-base">📊</span>
          <span className="font-medium text-foreground">尚無兩兩正交檢驗矩陣資料</span>
          <span className="text-[11px] text-muted-foreground">
            （債券防禦型標的無需共線剔除；若為核心大盤或動能衛星，請確認評估月份數據是否已同步）
          </span>
        </div>
      </div>
    );
  }

  // Extract unique tickers
  const tickerSet = new Set<string>();
  rawMatrix.forEach((m: any) => {
    if (m.baseTicker) tickerSet.add(m.baseTicker);
    if (m.targetTicker) tickerSet.add(m.targetTicker);
  });

  // Preserve rank order from candidate store if available
  const rankedCandidates: any[] =
    store?.get?.('/data/getOrthogonalCandidates') ||
    store?.get?.('/data/getClusteredCandidates') ||
    [];
  const rankedTickers = rankedCandidates
    .map((c: any) => c.ticker)
    .filter((t: string) => tickerSet.has(t));

  const allTickers = rankedTickers.length > 0
    ? [...rankedTickers, ...Array.from(tickerSet).filter((t) => !rankedTickers.includes(t))]
    : Array.from(tickerSet).sort();

  // If total tickers <= 10, lock to 'all'
  const isLargeSet = allTickers.length > 10;
  const activeScope = !isLargeSet ? 'all' : scope;

  const displayedTickers =
    activeScope === 'top10'
      ? allTickers.slice(0, 10)
      : activeScope === 'top20'
      ? allTickers.slice(0, 20)
      : allTickers;

  const r2Lookup = new Map<string, { r2: number; corr?: number }>();
  rawMatrix.forEach((m: any) => {
    const r2 = Number(m.rSquared ?? 0);
    const corr =
      m.correlationCoefficient != null
        ? Number(m.correlationCoefficient)
        : m.correlationCoeff != null
        ? Number(m.correlationCoeff)
        : undefined;
    r2Lookup.set(`${m.baseTicker}-${m.targetTicker}`, { r2, corr });
    r2Lookup.set(`${m.targetTicker}-${m.baseTicker}`, { r2, corr });
  });

  // Stats calculation: 3 tiers (<0.50, 0.50~0.80, >=0.80)
  const totalPairs = (displayedTickers.length * (displayedTickers.length - 1)) / 2;
  let orthogonalCount = 0; // R^2 < 0.50
  let neutralCount = 0;    // 0.50 <= R^2 < 0.80
  let collinearCount = 0;  // R^2 >= 0.80

  for (let i = 0; i < displayedTickers.length; i++) {
    for (let j = i + 1; j < displayedTickers.length; j++) {
      const p = r2Lookup.get(`${displayedTickers[i]}-${displayedTickers[j]}`);
      const r2 = p ? p.r2 : 0.5;
      if (r2 >= 0.80) {
        collinearCount++;
      } else if (r2 >= 0.50) {
        neutralCount++;
      } else {
        orthogonalCount++;
      }
    }
  }

  const query = searchQuery.trim().toUpperCase();

  const cellSizeClass =
    displayedTickers.length > 20
      ? 'min-w-[48px] h-8 text-[11px] p-1'
      : displayedTickers.length > 10
      ? 'min-w-[56px] h-9 text-xs p-1.5'
      : 'min-w-[64px] h-10 text-xs p-2';

  const headerCellSizeClass =
    displayedTickers.length > 20
      ? 'min-w-[48px] text-[11px] p-1'
      : displayedTickers.length > 10
      ? 'min-w-[56px] text-xs p-1.5'
      : 'min-w-[64px] text-xs p-2';

  return (
    <div id="pairwise-matrix-chart" className="w-full rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-border pb-3">
        <div>
          <div className="text-base font-bold tracking-tight text-foreground flex items-center gap-2">
            <span>{label}</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-mono font-semibold">
              {displayedTickers.length} × {displayedTickers.length} 維度
            </span>
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">
            兩兩資產判定係數 R² 檢驗（🟢 R² &lt; 0.50 夏農正交 ｜ ⚪ 0.50 ≤ R² &lt; 0.80 中性連動 ｜ 🟣 R² ≥ 0.80 高度共線冗餘）
          </div>
        </div>

        {/* Legend: 3 tiers */}
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-emerald-500"></span>
            夏農正交 (R² &lt; 0.50)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-muted-foreground/30 border border-border"></span>
            中性連動 (0.50 ≤ R² &lt; 0.80)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-purple-500"></span>
            高度共線 (R² ≥ 0.80)
          </span>
        </div>
      </div>

      {/* Controls Bar: Scope Selector & Search Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-muted/30 p-2.5 rounded-lg border border-border/60">
        {/* Scope Selector */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-muted-foreground mr-1">顯示範圍:</span>
          {isLargeSet ? (
            <>
              <button
                type="button"
                onClick={() => setScope('top10')}
                className={`text-xs px-2.5 py-1 rounded-md font-semibold transition-colors border ${
                  activeScope === 'top10'
                    ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                    : 'bg-background hover:bg-muted text-foreground border-border'
                }`}
              >
                前 10 檔 (Top 10)
              </button>
              {allTickers.length > 10 && (
                <button
                  type="button"
                  onClick={() => setScope('top20')}
                  className={`text-xs px-2.5 py-1 rounded-md font-semibold transition-colors border ${
                    activeScope === 'top20'
                      ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                      : 'bg-background hover:bg-muted text-foreground border-border'
                  }`}
                >
                  前 20 檔 (Top 20)
                </button>
              )}
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`text-xs px-2.5 py-1 rounded-md font-semibold transition-colors border ${
                  activeScope === 'all'
                    ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                    : 'bg-background hover:bg-muted text-foreground border-border'
                }`}
              >
                全部標的 ({allTickers.length} 檔)
              </button>
            </>
          ) : (
            <span className="text-xs font-semibold text-foreground px-2 py-0.5 rounded bg-background border border-border">
              全數顯示 (共 {allTickers.length} 檔)
            </span>
          )}
        </div>

        {/* Search / Highlight Input */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜尋標的代碼 (如 0052)..."
            className="text-xs px-2.5 py-1 rounded-md border border-input bg-background text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-ring w-44 font-mono"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs text-muted-foreground hover:text-foreground px-1"
            >
              ✕ 清除
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Badges: 4 slots */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="p-2 rounded-md bg-muted/20 border border-border flex flex-col">
          <span className="text-muted-foreground text-[11px]">當前矩陣標的</span>
          <span className="font-bold font-mono text-sm text-foreground">{displayedTickers.length} 檔</span>
        </div>
        <div className="p-2 rounded-md bg-emerald-500/10 border border-emerald-500/20 flex flex-col">
          <span className="text-emerald-700 dark:text-emerald-300 text-[11px]">🟢 夏農正交 (幾何收割)</span>
          <span className="font-bold font-mono text-sm text-emerald-700 dark:text-emerald-300">
            {orthogonalCount} 對 ({totalPairs > 0 ? ((orthogonalCount / totalPairs) * 100).toFixed(0) : 0}%)
          </span>
        </div>
        <div className="p-2 rounded-md bg-muted/30 border border-border flex flex-col">
          <span className="text-muted-foreground text-[11px]">⚪ 中性常態連動</span>
          <span className="font-bold font-mono text-sm text-foreground">
            {neutralCount} 對 ({totalPairs > 0 ? ((neutralCount / totalPairs) * 100).toFixed(0) : 0}%)
          </span>
        </div>
        <div className="p-2 rounded-md bg-purple-500/10 border border-purple-500/20 flex flex-col">
          <span className="text-purple-700 dark:text-purple-300 text-[11px]">🟣 高度共線 (同質冗餘)</span>
          <span className="font-bold font-mono text-sm text-purple-700 dark:text-purple-300">
            {collinearCount} 對 ({totalPairs > 0 ? ((collinearCount / totalPairs) * 100).toFixed(0) : 0}%)
          </span>
        </div>
      </div>

      {/* Matrix Table with Sticky Frozen Panes */}
      <div className="overflow-auto max-h-[55vh] border border-border rounded-lg relative">
        <table className="text-center font-mono border-collapse w-max min-w-full">
          <thead>
            <tr>
              {/* Top-Left intersection frozen corner */}
              <th className="sticky top-0 left-0 z-30 p-2.5 border border-border bg-muted font-bold text-xs text-foreground min-w-[76px] shadow-xs">
                基準 \ 目標
              </th>
              {displayedTickers.map((t) => {
                const isMatch = query && t.toUpperCase().includes(query);
                return (
                  <th
                    key={t}
                    className={`sticky top-0 z-20 font-bold shadow-xs border border-border ${headerCellSizeClass} ${
                      isMatch
                        ? 'bg-primary text-primary-foreground font-black'
                        : 'bg-muted/95 text-foreground'
                    }`}
                  >
                    {t}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {displayedTickers.map((rowTicker, rIdx) => {
              const rowMatch = query && rowTicker.toUpperCase().includes(query);
              return (
                <tr key={rowTicker}>
                  {/* Left Column Frozen Header */}
                  <td
                    className={`sticky left-0 z-20 font-bold shadow-xs border border-border min-w-[76px] p-2 text-xs ${
                      rowMatch
                        ? 'bg-primary text-primary-foreground font-black'
                        : 'bg-muted/95 text-foreground'
                    }`}
                  >
                    {rowTicker}
                  </td>
                  {displayedTickers.map((colTicker, cIdx) => {
                    const isSelf = rIdx === cIdx;
                    const pairData = r2Lookup.get(`${rowTicker}-${colTicker}`);
                    const r2 = isSelf ? 1.0 : pairData?.r2 ?? 0.5;
                    const corr = isSelf ? 1.0 : pairData?.corr;

                    // 3 Tiers Classification
                    const isCollinear = !isSelf && r2 >= 0.80;
                    const isNeutral = !isSelf && r2 >= 0.50 && r2 < 0.80;
                    const isOrthogonal = !isSelf && r2 < 0.50;

                    const cellCategory: 'ORTHOGONAL' | 'NEUTRAL' | 'COLLINEAR' = isCollinear
                      ? 'COLLINEAR'
                      : isNeutral
                      ? 'NEUTRAL'
                      : 'ORTHOGONAL';

                    const cellMatch =
                      query && (rowMatch || colTicker.toUpperCase().includes(query));

                    const bgColor = isSelf
                      ? 'bg-muted/40 text-muted-foreground/60'
                      : isCollinear
                      ? 'bg-purple-500/25 hover:bg-purple-500/40 text-purple-700 dark:text-purple-300 font-bold'
                      : isNeutral
                      ? 'bg-muted/30 hover:bg-muted/50 text-foreground/80 font-medium'
                      : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-medium';

                    return (
                      <td
                        key={colTicker}
                        onMouseEnter={() =>
                          setHoveredCell({
                            base: rowTicker,
                            target: colTicker,
                            r2,
                            category: cellCategory,
                            corr,
                          })
                        }
                        onMouseLeave={() => setHoveredCell(null)}
                        className={`border border-border transition-colors cursor-crosshair font-mono ${cellSizeClass} ${bgColor} ${
                          cellMatch ? 'ring-2 ring-primary ring-inset font-black' : ''
                        }`}
                      >
                        <div className="leading-tight">{r2.toFixed(2)}</div>
                        {isCollinear && (
                          <div className="text-[9px] text-purple-700 dark:text-purple-300 leading-tight font-sans font-bold">
                            共線
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Inspector / Hover Details Card */}
      <div className="p-3 rounded-lg border border-border bg-muted/20 text-xs">
        {hoveredCell ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="font-bold text-foreground">
                <span className="font-mono text-primary">{hoveredCell.base}</span>
                <span className="text-muted-foreground mx-1.5">⟷</span>
                <span className="font-mono text-primary">{hoveredCell.target}</span>
              </span>
              <span className="font-mono text-muted-foreground">
                判定係數 R²: <strong className="text-foreground">{hoveredCell.r2.toFixed(3)}</strong>
              </span>
              {hoveredCell.corr != null && (
                <span className="font-mono text-muted-foreground">
                  相關係數 ρ: <strong className="text-foreground">{hoveredCell.corr.toFixed(3)}</strong>
                </span>
              )}
            </div>
            <div>
              {hoveredCell.base === hoveredCell.target ? (
                <span className="text-muted-foreground font-medium">同一標的自相關 (R² = 1.0)</span>
              ) : hoveredCell.category === 'COLLINEAR' ? (
                <span className="px-2 py-0.5 rounded font-semibold bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                  🟣 高度共線 (R² ≥ 0.80) — 走勢高度同質，分群模式觸發替代歸組
                </span>
              ) : hoveredCell.category === 'NEUTRAL' ? (
                <span className="px-2 py-0.5 rounded font-semibold bg-muted text-foreground/80 border border-border">
                  ⚪ 中性連動 (0.50 ≤ R² &lt; 0.80) — 常態市場連動，非正交收割亦非同質冗餘
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded font-semibold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  🟢 夏農正交 (R² &lt; 0.50) — 具幾何互補性，適合夏農再平衡收割
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="text-muted-foreground flex items-center gap-1.5">
            <span>💡</span>
            <span>滑鼠懸停於任一交叉格，可即時查看雙標的代碼、相關係數與三態判定詳情。</span>
          </div>
        )}
      </div>
    </div>
  );
}
