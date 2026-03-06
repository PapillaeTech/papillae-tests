// tests/integration/routing.test.ts
import { RoutingService } from '@papillae/core';
import { getCircuitBrokenRoutes } from '@papillae/fixtures';

const config = {
    cantonLedgerUrl: '',
    cantonAdminToken: '',
    complianceServiceUrl: '',
    useMockCompliance: true,
    useMockRouting: true,
    useMockExecution: true,
    mockFailureRate: 0,
};

describe('Routing Integration Tests', () => {
    let routing: RoutingService;

    beforeEach(() => {
        routing = new RoutingService(config);
    });

    test.each(['USD-PHP', 'USD-NGN', 'USD-MXN', 'USD-KES', 'USD-GHS'])(
        'should find active routes for corridor %s',
        (corridor) => {
            const routes = routing.getAllRoutes(corridor);
            expect(routes.length).toBeGreaterThan(0);
        }
    );

    test('should select best route by speed priority', () => {
        const route = routing.selectRoute('USD-PHP', 'speed');
        expect(route).toBeDefined();
        expect(route!.totalLatencyMs).toBeLessThan(200000); // Less than 3.3 min
    });

    test('should select cheapest route by cost priority', () => {
        const route = routing.selectRoute('USD-MXN', 'cost');
        expect(route).toBeDefined();
        expect(route!.totalCostBps).toBeLessThan(90);
    });

    test('should never select circuit-broken routes', () => {
        const broken = getCircuitBrokenRoutes();
        expect(broken.length).toBeGreaterThan(0); // Verify we have some

        // Verify none of them appear in active selections
        for (const corridor of ['USD-PHP', 'USD-NGN', 'USD-MXN', 'USD-KES', 'USD-GHS']) {
            const selected = routing.selectRoute(corridor, 'balanced');
            if (selected) {
                const brokenIds = broken.map(b => b.id);
                expect(brokenIds).not.toContain(selected.id);
            }
        }
    });

    test('should return null for non-existent corridor', () => {
        const route = routing.selectRoute('USD-JPY', 'balanced');
        expect(route).toBeNull();
    });
});
