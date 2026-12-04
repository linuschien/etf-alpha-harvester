# ETF Alpha Harvester — Known Issues & TODO 清單

最後更新日期：2026-12-04

---

## 總覽表

| # | 端別 | 嚴重度 | 議題名稱 | 觸發條件 / 現象 | 對系統的影響（副作用） | 目前狀態 |
| :-: | :-: | :-: | :--- | :--- | :--- | :-: |
| **1** | 後端 | 🔴 **高** | **月中新掛牌 ETF 觸發 Foreign Key 崩潰** | 月中新上市 ETF（如 `009831`、`009833`）已出現在證交所收盤報價 API，但尚未同步進 `global_asset_metadata` 表 | `upsertDailyQuote` 寫入新代號時拋出 `CONSTRAINT_54` FK 例外，**腰斬後續所有櫃買債券 ETF（如 `00679B`）的報價寫入**，且 Watermark 卡在 `FAILED` | **✅ 已修復**<br>*(2026-11-20)* |
| **2** | 後端 | 🟢 **低** | **無交易日／停牌／零成交產生 ETF `vol=0` 假平盤日 K** | 1. 突發颱風假無交易（`7/10`, `10/23`）<br>2. 分割前短暫暫停交易（如 `00662` `11/11~11/16`）<br>3. 冷門標的當日零成交或已下市 | 每日 5d fallback 與 `14d` 回補會從 Yahoo 寫入 `vol=0` 平盤假 K 線（且每日對已下市／無交易標的白打 Yahoo API） | **✅ 已修復**<br>*(2026-12-02)* |
| **3** | 後端 | 🟢 **低** | **Yahoo 配息 `payment_date` 為推估值 & 指數 `volume` 單位不一** | Yahoo API 不提供配息發放日（原用 `exDate + 30d` 易落於週末）；各國指數 `volume` 單位不一或恆為 `0` | 改用 `exDate + 28d`（4 週，永不落週末且覆蓋 92.7% 真實發放日）＋前端標註「預計發放 (估)」；指數 `volume` 系統未讀取採 Won't Fix | **✅ 已結案**<br>*(2026-11-25)* |
| **4** | 後端 | 🟢 **低** | **月中 ETF 分割若在收錄前先點開 UI 抽屜，會使 Ehcache 錯過 Path 3 重刷** | ETF 於月中（如 `10/08`）分割，但 `DIVIDENDS_AND_SPLITS` 要到下月初（`11/01`）才同步進 DB；若在 `10/08 ~ 10/31` 空窗期先點開該 ETF 的 K 線抽屜，`cacheDate` 會推進至 `> splitDate` | 寫入新分割（或比例變更）時主動清除該標的近 13 個月快取（heap + `monthly_quote_cache` DB 持久化表）；另已於 `MarketDataSyncService` 保護 Yahoo backfill 不覆蓋既有 TWSE/TPEx 原價 | **✅ 已修復**<br>*(2026-12-04)* |

---

## 各項細節與關鍵程式位置

### 1. [後端 🔴 高] 月中新掛牌 ETF 觸發 Foreign Key (`CONSTRAINT_54`) 崩潰 — ✅ 已修復 (2026-11-20)
- **相關檔案與行號**：
  - [`MarketDataSyncService.syncTaiwanEtfQuotes()`](engineers/03-implementations/backend/src/main/java/com/alphaharvester/application/service/MarketDataSyncService.java#L270-L285)
  - [`MarketDataSyncServiceTest.shouldSkipUnregisteredNewlyListedEtfQuoteWithoutInterruptingSubsequentQuotes()`](engineers/03-implementations/backend/src/test/java/com/alphaharvester/service/MarketDataSyncServiceTest.java#L595-L645)
- **詳細原因**：
  1. `TWSE_ETF_METADATA` 僅在每月初同步一次；當月中出現新掛牌 ETF（如 `2026-10-29` 上市的 `009831`、`2026-11-19` 上市的 `009833`，代號符合 Stage 0 白名單 `^00\d{2,4}B?$`）時，證交所盤後 API `STOCK_DAY_ALL` 當天就會回傳該代號，但 `global_asset_metadata` 表尚無該代號紀錄。
  2. 原本 `primaryFlux` 未以 `monitoredSet`（`monitoredTickers`）過濾，直接嘗試寫入 `market_daily_quote`，觸發外鍵 `CONSTRAINT_54` 例外。
  3. 因為 `Flux.concat` 是依序串流，一旦在 `twseQuotes` 中途拋錯中斷，排在該代號之後的上市 ETF 與**整批上櫃債券 ETF (`tpexQuotes`)** 在月底前每天都會被取消而漏寫入；同時外層 `.onErrorResume(...)` 吞掉例外導致 `@Transactional` 不會 Rollback 前半段已寫入的紀錄，且 `TAIWAN_ETF_QUOTES` Watermark 停留在 `FAILED`。
- **實際修復內容（方案 A）**：
  - 於 `MarketDataSyncService.syncTaiwanEtfQuotes()` 的 `primaryFlux` 進 `upsertDailyQuote` 前，以有淨值與規模的 `monitoredSet` 過濾（`monitoredSet.contains(q.getTicker())`）；尚未建檔或未具淨值的新上市 ETF 印出 `WARN` 日誌並安全跳過，不影響後續所有上市與櫃買債券 ETF 入庫，待次月 1 日月度 Metadata 同步後自動納入每日收價。
  - 已補上 `MarketDataSyncServiceTest` 回歸單元測試並通過 `mvn clean test`（183/183 tests passed，JaCoCo 達標）。

---

### 2. [後端 🟢 低] 無交易日／停牌／零成交產生 ETF `vol=0` 假平盤日 K — ✅ 已修復 (2026-12-02)
- **相關檔案與行號**：
  - [`YahooFinanceClient.fetchTaiwanEtfHistoricalQuotes()`](engineers/03-implementations/backend/src/main/java/com/alphaharvester/adapter/out/external/YahooFinanceClient.java#L139-L152)
  - [`CompositeExternalMarketDataAdapter.fetchTaiwanEtfDailyQuotes()`](engineers/03-implementations/backend/src/main/java/com/alphaharvester/adapter/out/external/CompositeExternalMarketDataAdapter.java#L102-L127)
- **詳細原因（三大場景）**：
  1. **突發颱風假無交易**（如 `7/10`、`10/23`）：隔天觸發 `hasGap` 向 Yahoo 回補時，Yahoo 對台股 ETF 回傳 `volume = 0` 的平盤假 K 棒。
  2. **分割前短暫暫停交易**（如 `00662` `11/11 ~ 11/16`）：TWSE 無該日紀錄，觸發每日 Yahoo 5d fallback 或 `14d` 回補而寫入 `volume = 0` 假 K 棒。
  3. **冷門零成交或已下市標的**：TWSE/TPEx 本身不回傳無成交紀錄，原每日 5d fallback 會反覆打 Yahoo API 並寫入 `volume = 0` 平盤假 K 線或退回前一日資料。
- **實際修復內容**：
  1. 於 `YahooFinanceClient.fetchTaiwanEtfHistoricalQuotes()` 加上 `.filter(q -> q.getVolumeShares() != null && q.getVolumeShares() > 0)`（僅限台股 ETF，不動底層 `fetchHistoricalQuotes`，故 `^VIX`、`^VXN`、`^MOVE` 等指數不受影響）。
  2. 移除 `CompositeExternalMarketDataAdapter.fetchTaiwanEtfDailyQuotes()` 的每日 Yahoo 5d fallback（改保留 `WARN` log 記錄當日無官方報價之標的），並刪除已無呼叫點的 `YahooFinanceClient.fetchTaiwanEtfQuote()`；若遇交易所整包 API 異常，由既有 Watermark `FAILED` → `14d` 回補機制兜底。

---

### 3. [後端 🟢 低] Yahoo 配息 `payment_date` 為推估值 & 指數 `volume` 單位不一 — ✅ 已結案 (2026-11-25)
- **相關檔案與行號**：
  - [`YahooFinanceClient.parseDividendsAndSplits()`](engineers/03-implementations/backend/src/main/java/com/alphaharvester/adapter/out/external/YahooFinanceClient.java#L241-L244)
  - [`V11__normalize_estimated_payment_date_28d.sql`](engineers/03-implementations/backend/src/main/resources/db/migration/V11__normalize_estimated_payment_date_28d.sql)
  - [`EventCalendar.tsx`](engineers/03-implementations/frontend/src/json-render/components/EventCalendar.tsx#L475-L695)
- **實際處理結果**：
  - **配息發放日 (`payment_date`)**：實測櫃買中心近 5 個月 286 筆真實配息紀錄，92.7% 於 28 天（4 週）內發放（中位數 24 天、P90 為 27 天）。已將推估公式由 `exDate.plusDays(30)` 改為 **`exDate.plusDays(28)`**（精準 4 週，星期幾與除息日一致，100% 不落週末），並新增 Flyway `V11` 遷移同步既有歷史紀錄；前端 `EventCalendar` 標註為 **`🔵 預計發放 (除息+4週)`** / **`發放(估)`** / **`預計發放日 (估)`**。
  - **大盤指數 (`benchmark_index`) 的 `volume_shares`**：採 **Won't Fix (B2)**，因全系統對 8 大基準指數僅使用 `close_price`，未讀取其 `volume_shares` / `trade_value_twd`。
- **備選官方 RWD JSON API（若未來 Personal Scope P-03 需精確入帳日）**：
  - 上市除息：`GET https://www.twse.com.tw/rwd/zh/ETF/etfDiv?response=json`
  - 上櫃除息：`POST https://info.tpex.org.tw/api/etfExDiv`（Form data: `stkNo=&startDate=YYYYMMDD&endDate=YYYYMMDD&lang=zh-tw`）

---

### 4. [後端 🟢 低] 月中 ETF 分割若在收錄前先點開 UI 抽屜，會使 Ehcache 錯過 Path 3 重刷 — ✅ 已修復 (2026-12-04)
- **相關檔案與行號**：
  - [`MonthlyQuoteCacheService.evictTicker()`](engineers/03-implementations/backend/src/main/java/com/alphaharvester/application/service/MonthlyQuoteCacheService.java#L384-L403)
  - [`MarketDataSyncService.executeSyncDividendsAndSplits()`](engineers/03-implementations/backend/src/main/java/com/alphaharvester/application/service/MarketDataSyncService.java#L712-L735)
  - [`MarketDataSyncService.upsertDailyQuote()`](engineers/03-implementations/backend/src/main/java/com/alphaharvester/application/service/MarketDataSyncService.java#L473-L497)
- **詳細原因與影響評估**：
  1. `MonthlyQuoteCacheService` 內建有分割偵測條件 `cacheDate.isBefore(splitDate) && !dbDate.isBefore(splitDate)`（當 `cacheDate < splitDate <= dbDate` 時自動觸發 Path 3 全量重算歷史均線）。
  2. 但因 `DIVIDENDS_AND_SPLITS` 排程為每月一次（UTC 1 號 22:00 / 台灣 2 號 06:00），且 Yahoo Chart API 僅回傳已發生的歷史分割，若某檔 ETF 在月中（例如 `10/08`）發生分割並於收錄前被點開 UI 抽屜，`cacheDate` 會推進至 `>= splitDate`，導致下月初補錄分割時不再觸發 Path 3 重刷。
- **實際修復內容**：
  1. **補強 `MonthlyQuoteCacheService.evictTicker()`**：除了清除 heap 內相符前綴的 key，直接對該標的近 13 個月（`currentYm.minusMonths(0..12)`）呼叫 `monthlyQuoteCache.remove(key)`，確保即使容器冷啟動（heap 為空），也能透過 `MonthlyQuoteDbCacheLoaderWriter.delete()` 一併清掉 `monthly_quote_cache` DB 持久化表中的髒快取。
  2. **寫入分割後主動清除快取**：在 `MarketDataSyncService` 注入 `MonthlyQuoteCacheService`，並於 `executeSyncDividendsAndSplits()` 將 `.switchIfEmpty(...)` 包裝 `Mono.defer(...)`；凡 **INSERT 新分割成功**或 **UPDATE 分割比例有變動**後即呼叫 `quoteCacheService.evictTicker(ticker)`，下次查詢必走一次 Path 3 重算並隨即恢復 Path 1/Path 2。
  3. **併同補強 Yahoo Backfill 防覆蓋**：`syncTaiwanEtfQuotes()` 的 `backfillFlux` 改呼叫 `upsertDailyQuote(q, false)`，避免 Yahoo 對分割停牌前兩日提早除權（如 `00662` `11/09~11/10`）覆蓋 DB 既有的 TWSE/TPEx 未除權原價。


