/**
 * Extract and parse JSON from LLM responses (markdown fences, prose, partial JSON).
 */
export function extractJsonFromText(raw) {
  if (!raw || typeof raw !== 'string') {
    throw new Error('Empty model response');
  }

  let text = raw.trim();

  // Markdown code block: ```json ... ```
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    text = fenceMatch[1].trim();
  }

  // Direct parse
  try {
    return JSON.parse(text);
  } catch {
    /* continue */
  }

  // First { to last }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end > start) {
    const candidate = text.slice(start, end + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      // Try fixing trailing commas
      const fixed = candidate.replace(/,\s*}/g, '}').replace(/,\s*]/g, ']');
      try {
        return JSON.parse(fixed);
      } catch {
        /* continue */
      }
    }
  }

  // Fallback: extract key fields with regex from prose
  const overall = text.match(/overall[_\s]?score["\s:]*(\d{1,3})/i);
  if (overall) {
    const skills = text.match(/skills[_\s]?score["\s:]*(\d{1,3})/i);
    const experience = text.match(/experience[_\s]?score["\s:]*(\d{1,3})/i);
    const education = text.match(/education[_\s]?score["\s:]*(\d{1,3})/i);
    return {
      overall_score: parseInt(overall[1], 10),
      skills_score: skills ? parseInt(skills[1], 10) : 0,
      experience_score: experience ? parseInt(experience[1], 10) : 0,
      education_score: education ? parseInt(education[1], 10) : 0,
      strengths: [],
      gaps: [],
      summary: text.slice(0, 500),
    };
  }

  throw new Error(
    `No JSON in model response. Preview: ${raw.slice(0, 200).replace(/\s+/g, ' ')}...`
  );
}

export function normalizeMatchScores(parsed) {
  const overall = Math.min(
    100,
    Math.max(0, parseInt(parsed.overall_score ?? parsed.overallScore, 10) || 0)
  );
  return {
    overall_score: overall,
    skills_score: Math.min(100, parseInt(parsed.skills_score ?? parsed.skillsScore, 10) || 0),
    experience_score: Math.min(
      100,
      parseInt(parsed.experience_score ?? parsed.experienceScore, 10) || 0
    ),
    education_score: Math.min(
      100,
      parseInt(parsed.education_score ?? parsed.educationScore, 10) || 0
    ),
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    gaps: Array.isArray(parsed.gaps) ? parsed.gaps : [],
    summary: String(parsed.summary || '').trim(),
  };
}
