// tests/integration/compliance.test.ts
import { PaymentOrchestrator, OrchestratorConfig } from '@papillae/core';
import { accounts, getFlaggedAccounts } from '@papillae/fixtures';

const config: OrchestratorConfig = {
    cantonLedgerUrl: 'http://localhost:6865',
    cantonAdminToken: 'test-token',
    complianceServiceUrl: 'http://localhost:8081',
    useMockCompliance: true,
    useMockRouting: true,
    useMockExecution: true,
    mockFailureRate: 0.0,
};

describe('Compliance Integration Tests', () => {
    let orchestrator: PaymentOrchestrator;

    beforeEach(() => {
        orchestrator = new PaymentOrchestrator(config);
    });

    test('clean account payment should pass compliance', async () => {
        const account = accounts[0]; // Miguel Santos — clean
        const payment = await orchestrator.submitPayment({
            intentText: 'Test payment',
            amountUSD: 100,
            destCurrency: 'PHP',
            corridor: 'USD-PHP',
            recipientRef: 'rec_php_001',
            senderAddress: account.primaryWalletAddress,
            senderAccountId: account.id,
            priority: 'balanced',
            idempotencyKey: `test_clean_${Date.now()}`,
        });

        const result = await orchestrator.processPayment(payment.id);
        expect(result.status).toBe('settled');
        expect(result.actualOutput).toBeGreaterThan(0);
    });

    test('AML-flagged account should be denied', async () => {
        const flagged = getFlaggedAccounts()[0]; // acc_aml_001 — high velocity structuring
        const payment = await orchestrator.submitPayment({
            intentText: 'Flagged test payment',
            amountUSD: 529,
            destCurrency: 'NGN',
            corridor: 'USD-NGN',
            recipientRef: 'rec_ngn_001',
            senderAddress: flagged.primaryWalletAddress,
            senderAccountId: flagged.id,
            priority: 'balanced',
            idempotencyKey: `test_flagged_${Date.now()}`,
        });

        const result = await orchestrator.processPayment(payment.id);
        expect(result.status).toBe('compliance_check_failed');
        expect(result.failureReason).toBeDefined();
    });

    test('sanctioned address should be denied immediately', async () => {
        const payment = await orchestrator.submitPayment({
            intentText: 'Sanctions test',
            amountUSD: 100,
            destCurrency: 'NGN',
            corridor: 'USD-NGN',
            recipientRef: 'rec_ngn_001',
            senderAddress: '0xSANCTIONED000000000000000000000000000001',
            senderAccountId: 'test',
            priority: 'balanced',
            idempotencyKey: `test_sanctions_${Date.now()}`,
        });

        const result = await orchestrator.processPayment(payment.id);
        expect(result.status).toBe('compliance_check_failed');
        expect(result.failureReason).toContain('SANCTIONS');
    });

    test('idempotency key prevents duplicate payments', async () => {
        const key = `idempotent_${Date.now()}`;
        const p1 = await orchestrator.submitPayment({
            intentText: 'First submission',
            amountUSD: 100,
            destCurrency: 'PHP',
            corridor: 'USD-PHP',
            recipientRef: 'rec_php_001',
            senderAddress: accounts[0].primaryWalletAddress,
            senderAccountId: accounts[0].id,
            priority: 'balanced',
            idempotencyKey: key,
        });
        const p2 = await orchestrator.submitPayment({
            intentText: 'Duplicate submission',
            amountUSD: 200,
            destCurrency: 'PHP',
            corridor: 'USD-PHP',
            recipientRef: 'rec_php_001',
            senderAddress: accounts[0].primaryWalletAddress,
            senderAccountId: accounts[0].id,
            priority: 'balanced',
            idempotencyKey: key,
        });

        expect(p1.id).toBe(p2.id);
        expect(p2.amountUSD).toBe(100); // Original amount preserved
    });
});
