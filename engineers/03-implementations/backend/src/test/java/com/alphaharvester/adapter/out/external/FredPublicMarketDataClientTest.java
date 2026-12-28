package com.alphaharvester.adapter.out.external;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FredPublicMarketDataClientTest {

    @Mock
    private WebClient webClient;

    @Mock
    private WebClient.RequestHeadersUriSpec requestHeadersUriSpec;

    @Mock
    private WebClient.RequestHeadersSpec requestHeadersSpec;

    @Mock
    private WebClient.ResponseSpec responseSpec;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private FredPublicMarketDataClient client;

    @BeforeEach
    void setUp() {
        client = new FredPublicMarketDataClient(webClient, objectMapper, "test-fred-key");
    }

    @Test
    @DisplayName("Should parse all valid observations from official FRED API JSON into Map and skip '.' gaps")
    void shouldParseAllObservationsFromJson() {
        String json = """
                {
                  "observations": [
                    { "date": "2026-09-21", "value": "4.96" },
                    { "date": "2026-09-22", "value": "4.96" },
                    { "date": "2026-09-23", "value": "." },
                    { "date": "2026-09-24", "value": "5.18" }
                  ]
                }
                """;
        var map = client.parseAllObservationsFromJson(json);
        assertThat(map).hasSize(3);
        assertThat(map.get(LocalDate.of(2026, 9, 21))).isEqualByComparingTo(new BigDecimal("4.96"));
        assertThat(map.get(LocalDate.of(2026, 9, 22))).isEqualByComparingTo(new BigDecimal("4.96"));
        assertThat(map.get(LocalDate.of(2026, 9, 24))).isEqualByComparingTo(new BigDecimal("5.18"));
    }

    @Test
    @DisplayName("Should fetch and assemble historical macro yields from official FRED JSON API")
    void shouldFetchHistoricalMacroYields() {
        when(webClient.get()).thenReturn(requestHeadersUriSpec);
        when(requestHeadersUriSpec.uri(anyString())).thenReturn(requestHeadersSpec);
        when(requestHeadersSpec.header(anyString(), anyString())).thenReturn(requestHeadersSpec);
        when(requestHeadersSpec.retrieve()).thenReturn(responseSpec);

        String bamlcJson = """
                {"observations":[{"date":"2026-09-22","value":"5.69"},{"date":"2026-09-23","value":"5.83"}]}
                """;
        String dgs10Json = """
                {"observations":[{"date":"2026-09-22","value":"4.96"},{"date":"2026-09-23","value":"5.11"}]}
                """;
        String dgs20Json = """
                {"observations":[{"date":"2026-09-22","value":"5.33"},{"date":"2026-09-23","value":"5.45"}]}
                """;
        String t10y2yJson = """
                {"observations":[{"date":"2026-09-22","value":"0.25"},{"date":"2026-09-23","value":"0.26"}]}
                """;
        String hyOasJson = """
                {"observations":[{"date":"2026-09-22","value":"3.12"},{"date":"2026-09-23","value":"3.24"}]}
                """;

        when(responseSpec.bodyToMono(String.class)).thenReturn(
                Mono.just(bamlcJson),
                Mono.just(dgs10Json),
                Mono.just(dgs20Json),
                Mono.just(t10y2yJson),
                Mono.just(hyOasJson)
        );

        StepVerifier.create(client.fetchHistoricalMacroYields(LocalDate.of(2026, 9, 22), LocalDate.of(2026, 9, 23)))
                .assertNext(s1 -> {
                    assertThat(s1.getRecordDate().toLocalDate()).isEqualTo(LocalDate.of(2026, 9, 22));
                    assertThat(s1.getUsCorporateBondEffectiveYield()).isEqualByComparingTo(new BigDecimal("5.69"));
                    assertThat(s1.getUs10YearTreasuryYield()).isEqualByComparingTo(new BigDecimal("4.96"));
                    assertThat(s1.getUs20YearTreasuryYield()).isEqualByComparingTo(new BigDecimal("5.33"));
                    assertThat(s1.getYieldSpread10yMinus2y()).isEqualByComparingTo(new BigDecimal("0.25"));
                    assertThat(s1.getUsHighYieldOas()).isEqualByComparingTo(new BigDecimal("3.12"));
                })
                .assertNext(s2 -> {
                    assertThat(s2.getRecordDate().toLocalDate()).isEqualTo(LocalDate.of(2026, 9, 23));
                    assertThat(s2.getUsCorporateBondEffectiveYield()).isEqualByComparingTo(new BigDecimal("5.83"));
                    assertThat(s2.getUsHighYieldOas()).isEqualByComparingTo(new BigDecimal("3.24"));
                })
                .verifyComplete();

        verify(requestHeadersUriSpec).uri(contains("api.stlouisfed.org/fred/series/observations?series_id=BAMLC0A0CMEY"));
        verify(requestHeadersUriSpec).uri(contains("series_id=T10Y2Y&observation_start=2026-09-22&observation_end=2026-09-23&api_key=test-fred-key&file_type=json"));
        verify(requestHeadersUriSpec).uri(contains("series_id=BAMLH0A0HYM2&observation_start=2026-09-22&observation_end=2026-09-23&api_key=test-fred-key&file_type=json"));
    }

    @Test
    @DisplayName("Should fail fast with IllegalStateException without HTTP call when FRED_API_KEY is missing")
    void shouldFailFastWhenApiKeyIsMissing() {
        FredPublicMarketDataClient unconfiguredClient = new FredPublicMarketDataClient(webClient, objectMapper, "   ");

        StepVerifier.create(unconfiguredClient.fetchHistoricalObservations("T10Y2Y", LocalDate.of(2026, 12, 10), LocalDate.of(2026, 12, 21)))
                .expectErrorMatches(e -> e instanceof IllegalStateException && e.getMessage().contains("FRED_API_KEY"))
                .verify();

        verify(webClient, never()).get();
    }

    @Test
    @DisplayName("Should strictly intersect all five series dates and not forward-fill when any series misses a date")
    void shouldStrictlyIntersectDatesWithoutForwardFilling() {
        LocalDate d1 = LocalDate.of(2026, 9, 22);
        LocalDate d2 = LocalDate.of(2026, 9, 23);

        java.util.Map<LocalDate, BigDecimal> corp = java.util.Map.of(d1, new BigDecimal("5.69"), d2, new BigDecimal("5.75"));
        java.util.Map<LocalDate, BigDecimal> y10 = java.util.Map.of(d1, new BigDecimal("4.96"), d2, new BigDecimal("5.01"));
        java.util.Map<LocalDate, BigDecimal> y20 = java.util.Map.of(d1, new BigDecimal("5.33"), d2, new BigDecimal("5.40"));
        java.util.Map<LocalDate, BigDecimal> spread = java.util.Map.of(d1, new BigDecimal("0.25"), d2, new BigDecimal("0.28"));
        java.util.Map<LocalDate, BigDecimal> hyOas = java.util.Map.of(d1, new BigDecimal("3.12")); // d2 missing in HY OAS

        var snapshots = client.assembleAlignedSnapshots(corp, y10, y20, spread, hyOas);
        assertThat(snapshots).hasSize(1);
        assertThat(snapshots.get(0).getRecordDate().toLocalDate()).isEqualTo(d1);
        assertThat(snapshots.get(0).getUsCorporateBondEffectiveYield()).isEqualByComparingTo(new BigDecimal("5.69"));
        assertThat(snapshots.get(0).getYieldSpread10yMinus2y()).isEqualByComparingTo(new BigDecimal("0.25"));
        assertThat(snapshots.get(0).getUsHighYieldOas()).isEqualByComparingTo(new BigDecimal("3.12"));
    }

    @Test
    @DisplayName("Should return empty list if any input map is null in assembleAlignedSnapshots")
    void shouldReturnEmptyIfAnyMapNull() {
        assertThat(client.assembleAlignedSnapshots(null, java.util.Map.of(), java.util.Map.of(), java.util.Map.of(), java.util.Map.of())).isEmpty();
        assertThat(client.assembleAlignedSnapshots(java.util.Map.of(), java.util.Map.of(), java.util.Map.of(), java.util.Map.of(), null)).isEmpty();
    }
}
