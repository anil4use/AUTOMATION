import express from 'express';
import cors from 'cors';
import { env } from './config/env';
// Trigger ts-node-dev auto-reload for PDF support updates

import authRoutes from './modules/auth/auth.routes';
import userRoutes from './modules/users/user.routes';
import workflowRoutes from './modules/workflows/workflow.routes';
import connectorRoutes from './modules/connectors/connector.routes';
import aiAgentRoutes from './modules/ai-agent/ai-agent.routes';
import executionRoutes from './modules/executions/execution.routes';
import billingRoutes from './modules/billing/billing.routes';
import dashboardRoutes from './modules/dashboard/dashboard.routes';
import whatsappAgentRoutes from './modules/whatsapp-agent/whatsapp-agent.routes';
import webhookGatewayRoutes from './modules/webhooks/webhook-gateway.routes';
import agentChatRoutes from './modules/agent-chat/agent-chat.routes';
import browserSessionRoutes from './modules/connectors/browser-session.routes';
import connectorV2Routes from './modules/connectors/connector-v2.routes';
import storageRoutes from './modules/storage/storage.routes';
import vaultRoutes from './modules/vault/vault.routes';
import { aiControlPlaneRoutes } from './modules/ai-runtime/ai-control-plane.routes';
import { systemConfigRouter } from './modules/system-config/system-config.controller';
import { AIRuntimeService } from './modules/ai-runtime/ai-runtime.service';

import { errorMiddleware } from './middleware/error.middleware';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (mobile apps, curl, postman, webhooks) or localhost origins
        if (!origin || origin.includes('localhost') || origin.includes('127.0.0.1') || origin === env.clientUrl) {
          callback(null, true);
        } else {
          callback(null, true); // Allow dev origins cleanly
        }
      },
      credentials: true,
    })
  );
  app.use(express.json());

  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/users', userRoutes);
  app.use('/api/v1/workflows', workflowRoutes);
  app.use('/api/v1/connectors/browser-session', browserSessionRoutes);
  app.use('/api/v1/connectors', connectorRoutes);
  app.use('/api/v2/connectors', connectorV2Routes);
  app.use('/api/v1/storage', storageRoutes);
  app.use('/api/v2/vault', vaultRoutes);
  app.use('/api/v1/ai-agent', aiAgentRoutes);
  app.use('/api/v1/executions', executionRoutes);
  app.use('/api/v1/billing', billingRoutes);
  // /logs is an alias for /executions — same controller (listLogs/getLogById/streamLiveLogs)
  app.use('/api/v1/logs', executionRoutes);
  app.use('/api/v1/dashboard', dashboardRoutes);

  // Universal Webhook Catch Gateway
  app.use('/api/v1/webhooks', webhookGatewayRoutes);

  // WhatsApp Agent Automation
  app.use('/api/v1/wa', whatsappAgentRoutes);

  // Dynamic Agent Chat — Connected Apps Natural Language Executor
  app.use('/api/v1/agent-chat', agentChatRoutes);

  // Universal AI Control Plane
  app.use('/api/v1/ai-control-plane', aiControlPlaneRoutes);
  app.use('/api/v1/system/config', systemConfigRouter);

  app.use(errorMiddleware as any);

  return app;
}

export const app = createApp();
