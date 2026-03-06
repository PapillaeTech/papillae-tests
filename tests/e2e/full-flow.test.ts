// tests/e2e/full-flow.test.ts — End-to-end payment flow tests
import { PaymentOrchestrator, OrchestratorConfig } from '@papillae/core';
import { accounts, corridorsData } from '@papillae/fixtures';

const config: OrchestratorConfig = {
    cantonLedgerUrl: 'http://localhost:6865',
    cantonAdminToken: 'test-token',
    complianceServiceUrl: 'http://localhost:8081',
    useMockCompliance: true,
    useMockRouting: true,
    useMockExecution: true,
    mockFailureRate: 0.0,
};

describe('End-to-End Payment Flow', () => {
    let orchestrator: PaymentOrchestrator;

    beforeEach(() => {
        orchestrator = new PaymentOrchestrator(config);
    });

    test.each([
        { corridor: 'USD-PHP', currency: 'PHP', recipientRef: 'rec_php_001', accountIndex: 0 },
        { corridor: 'USD-NGN', currency: 'NGN', recipientRef: 'rec_ngn_001', accountIndex: 1 },
        { corridor: 'USD-MXN', currency: 'MXN', recipientRef: 'rec_mxn_001', accountIndex: 2 },
    ])(
        'complete payment flow through $corridor corridor',
        async ({ corridor, currency, recipientRef, accountIndex }) => {
            const account = accounts[accountIndex];

            const payment = await orchestrator.submitPayment({
                intentText: `E2E test: Send to ${corridor}`,
                amountUSD: 200,
                destCurrency: currency,
                corridor,
                recipientRef,
                senderAddress: account.primaryWalletAddress,
                senderAccountId: account.id,
                priority: 'balanced',
                idempotencyKey: `e2e_${corridor}_${Date.now()}`,
            });

            expect(payment.status).toBe('submitted');

            const result = await orchestrator.processPayment(payment.id);

            // Should complete the full lifecycle
            expect(result.status).toBe('settled');
            expect(result.complianceProofHash).toBeDefined();
            expect(result.selectedRouteId).toBeDefined();
            expect(result.txHashes.length).toBeGreaterThan(0);
            expect(result.fxRateUsed).toBeGreaterThan(0);
            expect(result.actualOutput).toBeGreaterThan(0);
            expect(result.feesPaidBps).toBeGreaterThan(0);
        }
    );

    test('fixture data integrity', () => {
        expect(accounts.length).toBe(30);

        const corridors = corridorsData.corridors;
        expect(corridors.length).toBe(5);

        // All corridors should have active routes
        for (const c of corridors) {
            expect(c.isActive).toBe(true);
        }
    });
});
