import http from 'http';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import config from './config.js';
import healthRouter from './routes/health.js';
import modelsRouter from './routes/models.js';
import documentsRouter from './routes/documents.js';
import matchRouter from './routes/match.js';
import {
  prepareInterviewSession,
  generateOpeningQuestion,
  handleUserMessage,
  endSession,
} from './services/interviewService.js';

const app = express();
app.use(
  cors({
    origin: [config.corsOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  })
);
app.use(express.json());

app.use('/api/health', healthRouter);
app.use('/api/models', modelsRouter);
app.use('/api/documents', documentsRouter);
app.use('/api/match', matchRouter);

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/api/interview/ws' });

wss.on('connection', (ws) => {
  let sessionId = null;

  ws.on('message', async (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      const { type } = msg;

      if (type === 'start_interview') {
        const { pairId, model_name } = msg;
        if (!pairId || !model_name) {
          ws.send(JSON.stringify({ type: 'error', code: 'INVALID', message: 'pairId and model_name required' }));
          return;
        }
        const prepared = await prepareInterviewSession(pairId, model_name);
        sessionId = prepared.sessionId;
        ws.send(
          JSON.stringify({
            type: 'session_started',
            ...prepared,
            status: 'preparing',
          })
        );
        try {
          const opening = await generateOpeningQuestion(sessionId);
          ws.send(
            JSON.stringify({
              type: 'assistant_message',
              ...opening,
            })
          );
        } catch (openErr) {
          ws.send(
            JSON.stringify({
              type: 'error',
              code: 'OPENING_FAILED',
              message: openErr.message,
            })
          );
        }
        return;
      }

      if (type === 'user_message') {
        if (!sessionId) {
          ws.send(JSON.stringify({ type: 'error', code: 'NO_SESSION', message: 'Start interview first' }));
          return;
        }
        const result = await handleUserMessage(sessionId, msg.text || '');
        if (result.type === 'session_ended') {
          ws.send(
            JSON.stringify({
              type: 'session_ended',
              reason: result.reason,
              summary: result.summary,
              model_used: result.model_used,
              lastMessage: result.lastMessage,
            })
          );
          sessionId = null;
        } else {
          ws.send(
            JSON.stringify({
              type: 'assistant_message',
              text: result.text,
              questionNumber: result.questionNumber,
              timeRemainingSec: result.timeRemainingSec,
              model_verification: result.model_verification,
            })
          );
        }
        return;
      }

      if (type === 'end_interview') {
        if (sessionId) {
          const ended = await endSession(sessionId, 'completed');
          ws.send(JSON.stringify({ type: 'session_ended', ...ended }));
          sessionId = null;
        }
        return;
      }

      ws.send(JSON.stringify({ type: 'error', code: 'UNKNOWN', message: `Unknown type: ${type}` }));
    } catch (err) {
      ws.send(JSON.stringify({ type: 'error', code: 'SERVER', message: err.message }));
    }
  });

  ws.on('close', async () => {
    if (sessionId) {
      try {
        await endSession(sessionId, 'completed');
      } catch {
        /* ignore */
      }
    }
  });
});

server.listen(config.port, () => {
  console.log(`JD-CV Matcher API running on http://localhost:${config.port}`);
  console.log(`WebSocket: ws://localhost:${config.port}/api/interview/ws`);
  console.log(`Match threshold: ${config.matchThreshold} | Interview: ${config.interviewDurationMinutes} min`);
});
