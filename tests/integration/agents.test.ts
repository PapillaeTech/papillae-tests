// tests/integration/agents.test.ts
import { PaymentOrchestrator, OrchestratorConfig } from '@papillae/core';
import { PersonalAgent, EnterpriseAgent, DAOAgent, AgentContext } from '@papillae/agents';
import { getAgentById, getTestAgents } from '@papillae/fixtures';

const config: OrchestratorConfig = {
    cantonLedgerUrl: 'http://localhost:6865',
    cantonAdminToken: 'test-token',
    complianceServiceUrl: 'http://localhost:8081',
    useMockCompliance: true,
    useMockRouting: true,
    useMockExecution: true,
    mockFailureRate: 0.0,
};

describe('Agent Integration Tests', () => {
    let orchestrator: PaymentOrchestrator;

    beforeEach(() => {
        orchestrator = new PaymentOrchestrator(config);
    });

    describe('PersonalAgent', () => {
        test('should process valid payment within limits', async () => {
            const persona = getAgentById('agent_001')!; // Miguel's agent, max $500
            const context: AgentContext = { orchestrator, persona, sessionId: `test_${Date.now()}` };
            const agent = new PersonalAgent(context);

            const response = await agent.handleMessage('Send $200 to Mom');
            expect(response).toContain('✅');
        });

        test('should reject payment exceeding single transfer limit', async () => {
            const persona = getAgentById('agent_001')!; // max $500
            const context: AgentContext = { orchestrator, persona, sessionId: `test_${Date.now()}` };
            const agent = new PersonalAgent(context);

            const response = await agent.handleMessage('Send $600 to Mom');
            expect(response).toContain('EXCEEDS_SINGLE_LIMIT');
        });
    });

    describe('TestAgent — Limits Enforcement', () => {
        test('test agent with low limits should reject above threshold', () => {
            const persona = getAgentById('agent_006')!; // max $100 single
            const context: AgentContext = { orchestrator, persona, sessionId: `test_${Date.now()}` };
            const agent = new PersonalAgent(context);

            const limitCheck = agent.checkLimits(150, 'USD-PHP');
            expect(limitCheck.allowed).toBe(false);
            expect(limitCheck.reason).toContain('EXCEEDS_SINGLE_LIMIT');
        });

        test('test agent should require approval above $50', () => {
            const persona = getAgentById('agent_006')!; // requiresApprovalAbove: 50
            const context: AgentContext = { orchestrator, persona, sessionId: `test_${Date.now()}` };
            const agent = new PersonalAgent(context);

            const limitCheck = agent.checkLimits(75, 'USD-PHP');
            expect(limitCheck.allowed).toBe(true);
            expect(limitCheck.requiresApproval).toBe(true);
        });
    });

    describe('TestAgent — Corridor Restriction', () => {
        test('should reject payment to wrong corridor', () => {
            const persona = getAgentById('agent_008')!; // Only USD-NGN allowed
            const context: AgentContext = { orchestrator, persona, sessionId: `test_${Date.now()}` };
            const agent = new PersonalAgent(context);

            const limitCheck = agent.checkLimits(100, 'USD-PHP');
            expect(limitCheck.allowed).toBe(false);
            expect(limitCheck.reason).toContain('CORRIDOR_NOT_PERMITTED');
        });

        test('should allow payment to correct corridor', () => {
            const persona = getAgentById('agent_008')!;
            const context: AgentContext = { orchestrator, persona, sessionId: `test_${Date.now()}` };
            const agent = new PersonalAgent(context);

            const limitCheck = agent.checkLimits(100, 'USD-NGN');
            expect(limitCheck.allowed).toBe(true);
        });
    });

    describe('EnterpriseAgent — Batch Payroll', () => {
        test('should process batch payroll', async () => {
            const persona = getAgentById('agent_002')!;
            const context: AgentContext = { orchestrator, persona, sessionId: `test_${Date.now()}` };
            const agent = new EnterpriseAgent(context);

            const result = await agent.processBatchPayroll([
                { recipientRef: 'rec_php_001', recipientName: 'Maria', amountUSD: 500, corridor: 'USD-PHP' },
                { recipientRef: 'rec_ngn_001', recipientName: 'Chioma', amountUSD: 400, corridor: 'USD-NGN' },
            ]);

            expect(result.total).toBe(2);
            expect(result.settled).toBeGreaterThanOrEqual(1);
        });
    });
});
