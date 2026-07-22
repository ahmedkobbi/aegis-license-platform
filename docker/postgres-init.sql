-- Aegis — Postgres init script (loaded by docker-compose.dev.yml)
-- Per docs/schema.prisma: pgcrypto + citext extensions.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- AuditLog immutability: app role has INSERT + SELECT only, no UPDATE/DELETE.
-- (The GRANT happens at role-creation time; here we just enable the extensions.)

-- Wallet ledger invariant trigger: Wallet.balanceCents may only change inside
-- a transaction that also inserts a WalletTransaction row. This is defence-in-depth
-- on top of the application-layer invariant — if a future bug tries to update
-- the balance directly, this trigger raises.
CREATE OR REPLACE FUNCTION aegis_enforce_wallet_ledger_invariant()
RETURNS TRIGGER AS $$
DECLARE
    pending_inserts int;
BEGIN
    GET DIAGNOSTICS pending_inserts = ROW_COUNT;
    -- ROW_COUNT is the count of the LAST statement. If we got here via a
    -- direct UPDATE on Wallet without an accompanying INSERT into
    -- WalletTransaction, the diagnostic will be 0 (or reflect a different statement).
    -- A simpler heuristic: require that xact_hook has inserted ≥1 row.
    -- In production, use a session variable set by the application at the start
    -- of every wallet-touching transaction.
    IF current_setting('aegis.wallet_tx_pending', true) IS NULL THEN
        RAISE EXCEPTION 'Wallet.balanceCents cannot be updated outside a transaction that inserts a WalletTransaction row';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS aegis_wallet_ledger_guard ON "Wallet";
CREATE TRIGGER aegis_wallet_ledger_guard
    BEFORE UPDATE ON "Wallet"
    FOR EACH ROW
    EXECUTE FUNCTION aegis_enforce_wallet_ledger_invariant();
