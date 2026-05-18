import { v4 as uuidv4 } from 'uuid';
import config from '../config.js';
import { query } from '../db/pool.js';
import { generate } from './ollamaClient.js';
import { verifyModelAvailable } from './modelManager.js';
import { getDocumentPair, getLatestMatch } from './matchingService.js';

const activeSessions = new Map();

function buildSystemPrompt(pair) {
  return `You are a professional technical interviewer conducting a live interview.
Job Description summary: ${pair.jd_text.slice(0, 3000)}
Candidate CV summary: ${pair.cv_text.slice(0, 3000)}
Rules:
- Ask ONE question at a time aligned with the JD
- Reference specific CV claims when relevant
- Escalate difficulty based on answers
- Do not make hiring decisions
- Keep questions concise`;
}

/** Fast: create DB session and register — returns before Ollama call */
export async function prepareInterviewSession(pairId, modelName) {
  await verifyModelAvailable(modelName);

  const pair = await getDocumentPair(pairId);
  if (!pair) throw new Error('Document pair not found');

  const match = await getLatestMatch(pairId);
  if (!match || !match.eligible) {
    throw new Error(
      `Interview requires match score >= ${config.matchThreshold}. Current: ${match?.overall_score ?? 'N/A'}`
    );
  }

  const sessionId = uuidv4();
  const durationMin = config.interviewDurationMinutes;
  const startedAt = new Date();
  const endsAt = new Date(startedAt.getTime() + durationMin * 60 * 1000);

  await query(
    `INSERT INTO interview_sessions
     (id, pair_id, match_result_id, status, model_used, duration_minutes, started_at, ends_at)
     VALUES (?, ?, ?, 'active', ?, ?, ?, ?)`,
    [sessionId, pairId, match.id, modelName, durationMin, startedAt, endsAt]
  );

  const systemPrompt = buildSystemPrompt(pair);
  await saveMessage(sessionId, 'system', systemPrompt);

  const session = {
    id: sessionId,
    pairId,
    modelName,
    systemPrompt,
    pair,
    endsAt,
    questionNumber: 0,
  };
  activeSessions.set(sessionId, session);

  return {
    sessionId,
    endsAt: endsAt.toISOString(),
    model_used: modelName,
    timeRemainingSec: Math.floor((endsAt - Date.now()) / 1000),
    match_score: match.overall_score,
  };
}

/** Slow: generate first question via Ollama (call after session_started is sent) */
export async function generateOpeningQuestion(sessionId) {
  const session = activeSessions.get(sessionId);
  if (!session) throw new Error('Session not found');

  const opening = await generate({
    prompt:
      'Greet the candidate briefly (1 sentence) and ask your first interview question based on the JD and CV.',
    systemPrompt: session.systemPrompt,
    model: session.modelName,
    operationType: 'interview',
  });

  if (!opening.success) {
    throw new Error(opening.response);
  }

  await saveMessage(sessionId, 'assistant', opening.response);
  session.questionNumber = 1;

  return {
    text: opening.response,
    questionNumber: 1,
    timeRemainingSec: Math.max(
      0,
      Math.floor((session.endsAt.getTime() - Date.now()) / 1000)
    ),
    model_verification: opening.model_verification,
  };
}

/** @deprecated Use prepareInterviewSession + generateOpeningQuestion */
export async function startInterview(pairId, modelName) {
  const prepared = await prepareInterviewSession(pairId, modelName);
  const opening = await generateOpeningQuestion(prepared.sessionId);
  return {
    ...prepared,
    firstQuestion: opening.text,
    model_verification: opening.model_verification,
    timeRemainingSec: opening.timeRemainingSec,
  };
}

export async function handleUserMessage(sessionId, text) {
  let session = activeSessions.get(sessionId);
  if (!session) {
    const dbSession = await getSession(sessionId);
    if (!dbSession || dbSession.status !== 'active') {
      throw new Error('Session not found or ended');
    }
    const pair = await getDocumentPair(dbSession.pair_id);
    session = {
      id: sessionId,
      pairId: dbSession.pair_id,
      modelName: dbSession.model_used,
      systemPrompt: buildSystemPrompt(pair),
      pair,
      endsAt: new Date(dbSession.ends_at),
      questionNumber: 0,
    };
    activeSessions.set(sessionId, session);
  }

  const now = Date.now();
  if (now >= session.endsAt.getTime()) {
    return endSession(sessionId, 'time_limit');
  }

  await saveMessage(sessionId, 'user', text);

  const history = await getMessages(sessionId);
  const historyText = history
    .filter((m) => m.role !== 'system')
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'Candidate' : 'Interviewer'}: ${m.content}`)
    .join('\n');

  const result = await generate({
    prompt: `Interview so far:\n${historyText}\n\nCandidate's latest answer: ${text}\n\nAsk the next single interview question only.`,
    systemPrompt: session.systemPrompt,
    model: session.modelName,
    operationType: 'interview',
  });

  if (!result.success) {
    throw new Error(result.response);
  }

  await saveMessage(sessionId, 'assistant', result.response);
  session.questionNumber += 1;

  const timeRemainingSec = Math.max(
    0,
    Math.floor((session.endsAt.getTime() - Date.now()) / 1000)
  );

  if (timeRemainingSec <= 0) {
    const ended = await endSession(sessionId, 'time_limit');
    return {
      type: 'session_ended',
      ...ended,
      lastMessage: result.response,
    };
  }

  return {
    type: 'assistant_message',
    text: result.response,
    questionNumber: session.questionNumber,
    timeRemainingSec,
    model_verification: result.model_verification,
  };
}

export async function endSession(sessionId, reason = 'completed') {
  const session = activeSessions.get(sessionId);
  activeSessions.delete(sessionId);

  const history = await getMessages(sessionId);
  const transcript = history
    .filter((m) => m.role !== 'system')
    .map((m) => `${m.role}: ${m.content.slice(0, 200)}`)
    .join('\n');

  let summary = 'Interview session ended.';
  if (session && transcript) {
    const result = await generate({
      prompt: `Summarize this interview in 3-4 sentences for the recruiter:\n${transcript}`,
      systemPrompt: 'You are a concise interview summarizer.',
      model: session.modelName,
      operationType: 'interview',
    });
    if (result.success) summary = result.response;
  }

  await query(
    `UPDATE interview_sessions SET status = ?, ended_at = NOW() WHERE id = ?`,
    [reason === 'time_limit' ? 'expired' : 'ended', sessionId]
  );

  return {
    reason,
    summary,
    model_used: session?.modelName,
  };
}

async function saveMessage(sessionId, role, content) {
  await query(
    `INSERT INTO interview_messages (session_id, role, content) VALUES (?, ?, ?)`,
    [sessionId, role, content]
  );
}

async function getMessages(sessionId) {
  return query(
    `SELECT role, content FROM interview_messages WHERE session_id = ? ORDER BY id ASC`,
    [sessionId]
  );
}

async function getSession(sessionId) {
  const rows = await query(`SELECT * FROM interview_sessions WHERE id = ?`, [sessionId]);
  return rows[0] || null;
}

export function getTimeRemaining(sessionId) {
  const session = activeSessions.get(sessionId);
  if (!session) return 0;
  return Math.max(0, Math.floor((session.endsAt.getTime() - Date.now()) / 1000));
}
