import { v4 as uuidv4 } from 'uuid';
import config from '../config.js';
import { query } from '../db/pool.js';
import { generate } from './ollamaClient.js';
import { verifyModelAvailable } from './modelManager.js';
import { extractJsonFromText, normalizeMatchScores } from '../utils/jsonParser.js';

const MAX_EXCERPT = 6000;

function truncate(text, max = MAX_EXCERPT) {
  if (!text || text.length <= max) return text || '';
  return text.slice(0, max) + '\n...[truncated]';
}

function parseMatchResponse(raw) {
  const parsed = extractJsonFromText(raw);
  return normalizeMatchScores(parsed);
}

const MATCH_SCHEMA = `{
  "overall_score": 0,
  "skills_score": 0,
  "experience_score": 0,
  "education_score": 0,
  "strengths": ["string"],
  "gaps": ["string"],
  "summary": "string"
}`;

const SYSTEM_PROMPT = `You are an expert technical recruiter. Compare the job description (JD) and CV.
You MUST respond with a single JSON object only — no markdown, no explanation, no extra text.
Use integer scores from 0 to 100 for all score fields.
Schema:
${MATCH_SCHEMA}`;

export async function getDocumentPair(pairId) {
  const rows = await query('SELECT * FROM document_pairs WHERE id = ?', [pairId]);
  return rows[0] || null;
}

async function callMatchModel(pair, modelName) {
  const userPrompt = `Analyze this JD vs CV and return the JSON scores object.

JOB DESCRIPTION:
${truncate(pair.jd_text)}

CV:
${truncate(pair.cv_text)}`;

  return generate({
    prompt: userPrompt,
    systemPrompt: SYSTEM_PROMPT,
    model: modelName,
    operationType: 'match',
    jsonMode: true,
  });
}

export async function runMatch(pairId, modelName) {
  await verifyModelAvailable(modelName);

  const pair = await getDocumentPair(pairId);
  if (!pair) throw new Error('Document pair not found');

  let result = await callMatchModel(pair, modelName);

  if (!result.success) {
    return { success: false, error: result.response, model_verification: result.model_verification };
  }

  let parsed;
  let lastRaw = result.response;

  try {
    parsed = parseMatchResponse(result.response);
  } catch (firstErr) {
    // Retry once with explicit instruction (still JSON mode)
    result = await generate({
      prompt: `Return ONLY valid JSON matching this schema for JD vs CV match:\n${MATCH_SCHEMA}\n\nJD excerpt:\n${truncate(pair.jd_text, 2000)}\n\nCV excerpt:\n${truncate(pair.cv_text, 2000)}`,
      systemPrompt: 'Output JSON only. No other text.',
      model: modelName,
      operationType: 'match',
      jsonMode: true,
    });

    if (!result.success) {
      return { success: false, error: result.response, model_verification: result.model_verification };
    }

    lastRaw = result.response;
    try {
      parsed = parseMatchResponse(result.response);
    } catch {
      throw new Error(
        `${firstErr.message} (retry also failed). Raw: ${String(lastRaw).slice(0, 300)}`
      );
    }
  }

  const eligible = parsed.overall_score >= config.matchThreshold;
  const matchId = uuidv4();

  await query(
    `INSERT INTO match_results
     (id, pair_id, overall_score, skills_score, experience_score, education_score,
      strengths, gaps, summary, model_used, raw_response)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      matchId,
      pairId,
      parsed.overall_score,
      parsed.skills_score,
      parsed.experience_score,
      parsed.education_score,
      JSON.stringify(parsed.strengths),
      JSON.stringify(parsed.gaps),
      parsed.summary,
      modelName,
      lastRaw,
    ]
  );

  return {
    success: true,
    match_id: matchId,
    pair_id: pairId,
    ...parsed,
    eligible,
    threshold: config.matchThreshold,
    model_used: modelName,
    execution_time: result.execution_time,
    model_verification: result.model_verification,
  };
}

export async function getLatestMatch(pairId) {
  const rows = await query(
    `SELECT * FROM match_results WHERE pair_id = ? ORDER BY created_at DESC LIMIT 1`,
    [pairId]
  );
  if (!rows[0]) return null;
  return formatMatchRow(rows[0]);
}

export async function getMatchHistory(pairId) {
  const rows = await query(
    `SELECT * FROM match_results WHERE pair_id = ? ORDER BY created_at DESC`,
    [pairId]
  );
  return rows.map(formatMatchRow);
}

function formatMatchRow(row) {
  return {
    ...row,
    strengths: typeof row.strengths === 'string' ? JSON.parse(row.strengths) : row.strengths,
    gaps: typeof row.gaps === 'string' ? JSON.parse(row.gaps) : row.gaps,
    eligible: row.overall_score >= config.matchThreshold,
    threshold: config.matchThreshold,
    model_used: row.model_used,
  };
}
