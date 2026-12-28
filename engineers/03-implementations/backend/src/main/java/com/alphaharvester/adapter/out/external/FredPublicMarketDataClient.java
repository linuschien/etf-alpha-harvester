package com.alphaharvester.adapter.out.external;

import com.alphaharvester.domain.entity.MacroYieldSnapshot;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.util.retry.Retry;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.util.*;

/**
 * Official client for Federal Reserve Economic Data (FRED), St. Louis Fed.
 * Queries the official JSON observations API (requires free FRED_API_KEY):
 * - BAMLC0A0CMEY: ICE BofA US Corporate Index Effective Yield (%)
 * - DGS10: Market Yield on U.S. Treasury Securities at 10-Year Constant Maturity (%)
 * - DGS20: Market Yield on U.S. Treasury Securities at 20-Year Constant Maturity (%)
 * - T10Y2Y: 10-Year Treasury Constant Maturity Minus 2-Year Treasury Constant Maturity (%)
 * - BAMLH0A0HYM2: ICE BofA US High Yield Index Option-Adjusted Spread (%)
 */
@Component
public class FredPublicMarketDataClient {

    private static final Logger log = LoggerFactory.getLogger(FredPublicMarketDataClient.class);
    private static final String FRED_API_BASE = "https://api.stlouisfed.org/fred/series/observations";

    private static final Retry RETRY_SPEC = Retry.backoff(3, Duration.ofSeconds(1))
            .maxBackoff(Duration.ofSeconds(4))
            .filter(t -> !(t instanceof IllegalStateException)
                    && !(t instanceof WebClientResponseException e && e.getStatusCode().is4xxClientError() && e.getStatusCode().value() != 429));

    private final WebClient webClient;
    private final ObjectMapper objectMapper;
    private final String apiKey;

    @Autowired
    public FredPublicMarketDataClient(WebClient webClient,
                                      @Autowired(required = false) ObjectMapper objectMapper,
                                      @Value("${app.fred.api-key:}") String apiKey) {
        this.webClient = webClient;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.apiKey = apiKey != null ? apiKey.trim() : "";
    }

    /**
     * Fetches all observations for a given series in the given date range [startDate, endDate]
     * from the official FRED API JSON endpoint.
     */
    public Mono<Map<LocalDate, BigDecimal>> fetchHistoricalObservations(String seriesId, LocalDate startDate, LocalDate endDate) {
        if (apiKey.isBlank()) {
            return Mono.error(new IllegalStateException(
                    "FRED_API_KEY is not configured; set environment variable FRED_API_KEY to fetch FRED series '" + seriesId + "'"));
        }

        String url = FRED_API_BASE
                + "?series_id=" + seriesId
                + "&observation_start=" + startDate
                + "&observation_end=" + endDate
                + "&api_key=" + apiKey
                + "&file_type=json";

        return webClient.get()
                .uri(url)
                .header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE)
                .retrieve()
                .bodyToMono(String.class)
                .map(this::parseAllObservationsFromJson)
                .retryWhen(RETRY_SPEC)
                .doOnError(e -> log.error("Failed to fetch historical FRED series '{}': {}", seriesId, sanitizeErrorMessage(e)));
    }

    /**
     * Parses all valid observations from official FRED API JSON output into a sorted Map.
     */
    public Map<LocalDate, BigDecimal> parseAllObservationsFromJson(String jsonContent) {
        if (jsonContent == null || jsonContent.isBlank()) {
            return Collections.emptyMap();
        }
        Map<LocalDate, BigDecimal> result = new TreeMap<>();
        try {
            JsonNode root = objectMapper.readTree(jsonContent);
            JsonNode observations = root.path("observations");
            if (observations.isArray()) {
                for (JsonNode obs : observations) {
                    String dateStr = obs.path("date").asText("").trim();
                    String valStr = obs.path("value").asText("").trim();
                    if (!dateStr.isEmpty() && !valStr.isEmpty() && !valStr.equals(".")) {
                        try {
                            LocalDate date = LocalDate.parse(dateStr);
                            BigDecimal val = new BigDecimal(valStr).setScale(4, RoundingMode.HALF_UP);
                            result.put(date, val);
                        } catch (Exception ignored) {
                        }
                    }
                }
            }
        } catch (Exception e) {
            log.error("Failed to parse FRED JSON observations: {}", e.getMessage());
        }
        return result;
    }

    private String sanitizeErrorMessage(Throwable e) {
        if (e == null || e.getMessage() == null) {
            return "Unknown error";
        }
        return e.getMessage().replaceAll("api_key=[^&\\s]+", "api_key=***");
    }

    /**
     * Assembles aligned MacroYieldSnapshots where all five series
     * (BAMLC0A0CMEY, DGS10, DGS20, T10Y2Y, BAMLH0A0HYM2)
     * are authentically present and non-null on the exact same observation date.
     * Never forward-fills or copies numbers from a previous date.
     */
    public List<MacroYieldSnapshot> assembleAlignedSnapshots(
            Map<LocalDate, BigDecimal> corpMap,
            Map<LocalDate, BigDecimal> y10Map,
            Map<LocalDate, BigDecimal> y20Map,
            Map<LocalDate, BigDecimal> spreadMap,
            Map<LocalDate, BigDecimal> hyOasMap) {
        if (corpMap == null || y10Map == null || y20Map == null || spreadMap == null || hyOasMap == null) {
            return Collections.emptyList();
        }

        TreeSet<LocalDate> commonDates = new TreeSet<>(corpMap.keySet());
        commonDates.retainAll(y10Map.keySet());
        commonDates.retainAll(y20Map.keySet());
        commonDates.retainAll(spreadMap.keySet());
        commonDates.retainAll(hyOasMap.keySet());

        List<MacroYieldSnapshot> snapshots = new ArrayList<>();
        for (LocalDate date : commonDates) {
            BigDecimal corp = corpMap.get(date);
            BigDecimal y10 = y10Map.get(date);
            BigDecimal y20 = y20Map.get(date);
            BigDecimal spread = spreadMap.get(date);
            BigDecimal hyOas = hyOasMap.get(date);

            if (corp != null && y10 != null && y20 != null && spread != null && hyOas != null) {
                snapshots.add(new MacroYieldSnapshot(
                        null,
                        date.atStartOfDay(),
                        corp,
                        y10,
                        y20,
                        spread,
                        hyOas
                ));
            }
        }
        return snapshots;
    }

    /**
     * Fetches complete 2-year (or specified range) historical macroeconomic treasury and corporate bond yields from FRED.
     */
    public Flux<MacroYieldSnapshot> fetchHistoricalMacroYields(LocalDate startDate, LocalDate endDate) {
        log.info("Fetching historical macro yields from FRED between {} and {}...", startDate, endDate);
        return Mono.zip(
                fetchHistoricalObservations("BAMLC0A0CMEY", startDate, endDate),
                fetchHistoricalObservations("DGS10", startDate, endDate),
                fetchHistoricalObservations("DGS20", startDate, endDate),
                fetchHistoricalObservations("T10Y2Y", startDate, endDate),
                fetchHistoricalObservations("BAMLH0A0HYM2", startDate, endDate)
        ).flatMapMany(tuple -> {
            List<MacroYieldSnapshot> snapshots = assembleAlignedSnapshots(
                    tuple.getT1(), tuple.getT2(), tuple.getT3(), tuple.getT4(), tuple.getT5()
            );
            log.info("Successfully assembled {} historical MacroYieldSnapshots between {} and {}", snapshots.size(), startDate, endDate);
            return Flux.fromIterable(snapshots);
        });
    }
}
