import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { REVIEW_SYSTEM_PROMPT, buildUserPrompt } from './reviewPrompt.js';

/**
 * The AI service. Exposes one function, `runReview`, that takes code and
 * returns { summary, findings }. Internally it either:
 *   - calls a real LLM (when AI_API_KEY is set), or
 *   - runs a deterministic MOCK analyser (when no key is set).
 *
 * The rest of the system doesn't know or care which path ran — the worker
 * just gets a structured result. That clean seam is why you can build and
 * demo the whole pipeline with zero API spend, then flip to real AI with a
 * single env var.
 */

// ---- Mock analyser -------------------------------------------------------
// Simple heuristic scan so the pipeline produces realistic-looking output
// without an API. NOT a real security tool — it just pattern-matches a few
// obvious smells so your demo has something to show.
function mockReview({ code, language }) {
  const findings = [];
  const lines = code.split('\n');

  lines.forEach((text, i) => {
    const line = i + 1;

    if (/(password|secret|api[_-]?key|token)\s*[:=]\s*['"][^'"]+['"]/i.test(text)) {
      findings.push({
        severity: 'high',
        category: 'security',
        line,
        message: 'Possible hardcoded secret or credential.',
        suggestion: 'Move secrets into environment variables, never commit them.',
      });
    }
    if (/console\.log|print\(|System\.out\.println/.test(text)) {
      findings.push({
        severity: 'low',
        category: 'style',
        line,
        message: 'Debug logging left in the code.',
        suggestion: 'Remove debug output or use a configurable logger.',
      });
    }
    if (/==(?!=)/.test(text) && /javascript|typescript/i.test(language || '')) {
      findings.push({
        severity: 'low',
        category: 'correctness',
        line,
        message: 'Loose equality (==) can cause type-coercion bugs.',
        suggestion: 'Use strict equality (===) unless coercion is intended.',
      });
    }
    if (/for\s*\(.*\)\s*\{?\s*$/.test(text) && /for\s*\(/.test(lines[i + 1] || '')) {
      findings.push({
        severity: 'medium',
        category: 'performance',
        line,
        message: 'Nested loop detected — potential O(n^2) complexity.',
        suggestion: 'Consider a hash map or a single pass if applicable.',
      });
    }
  });

  const summary =
    findings.length === 0
      ? 'Mock review: no obvious issues detected in a quick heuristic scan.'
      : `Mock review: found ${findings.length} potential issue(s) via heuristic scan.`;

  return { summary, findings };
}

// ---- Real LLM call -------------------------------------------------------
// Uses the Anthropic Messages API. We keep the fetch inline (no SDK) to
// avoid an extra dependency; swap the provider here if you use another.
async function realReview({ code, language }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.ai.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: env.ai.model,
      max_tokens: 1500,
      system: REVIEW_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildUserPrompt({ code, language }) }],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`AI API error ${res.status}: ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  const text = (data.content || [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n');

  return parseReviewJson(text);
}

/**
 * Robustly parse the model's JSON. LLMs sometimes wrap JSON in ```json
 * fences or add stray text, so we extract the outermost JSON object before
 * parsing. If parsing fails entirely we degrade gracefully to a single
 * "info" finding rather than crashing the worker.
 */
function parseReviewJson(text) {
  let cleaned = text.trim().replace(/^```json\s*/i, '').replace(/```$/, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start !== -1 && end !== -1) {
    cleaned = cleaned.slice(start, end + 1);
  }
  try {
    const parsed = JSON.parse(cleaned);
    return {
      summary: parsed.summary || 'Review completed.',
      findings: Array.isArray(parsed.findings) ? parsed.findings : [],
    };
  } catch {
    logger.warn('Could not parse AI JSON; returning raw text as summary.');
    return {
      summary: 'Review completed but output could not be parsed as structured data.',
      findings: [{ severity: 'info', category: 'general', message: text.slice(0, 500) }],
    };
  }
}

/**
 * Public entry point used by the worker.
 * Simulates realistic latency in mock mode so the async architecture is
 * visibly doing its job during a demo.
 */
export async function runReview({ code, language }) {
  if (env.ai.isMock) {
    logger.debug('Running review in MOCK mode');
    await new Promise((r) => setTimeout(r, 1500)); // simulate think time
    return mockReview({ code, language });
  }
  logger.debug(`Running review via ${env.ai.provider} (${env.ai.model})`);
  return realReview({ code, language });
}
