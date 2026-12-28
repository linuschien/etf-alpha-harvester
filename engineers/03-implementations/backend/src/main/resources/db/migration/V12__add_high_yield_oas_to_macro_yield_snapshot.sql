-- V12__add_high_yield_oas_to_macro_yield_snapshot.sql
-- Add ICE BofA US High Yield Index Option-Adjusted Spread (BAMLH0A0HYM2) column.

ALTER TABLE macro_yield_snapshot
    ADD COLUMN us_high_yield_oas DECIMAL(6,4);
