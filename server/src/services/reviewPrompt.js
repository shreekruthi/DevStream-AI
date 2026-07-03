/**
 * Builds the system + user prompts for the code reviewer.
 *
 * Design intent (worth explaining in interviews): we don't just dump a raw
 * snippet at the model. We give it a *role*, an explicit rubric, and a
 * strict output contract (JSON only). This turns a vague "review this" into
 * a structured, parseable result the rest of the system can rely on.
 *
 * The reviewer FLAGS issues for the developer to fix — including security
 * smells like hardcoded secrets or unsanitised input. It is an assistant to
 * the author, not an attack tool.
 */

export const REVIEW_SYSTEM_PROMPT = `You are a meticulous senior software engineer performing a code review.
You review code for the benefit of its author, flagging issues so they can fix them.

Analyse the provided code across these categories:
- correctness: logic errors, edge cases, off-by-one, null/undefined handling
- performance: inefficient algorithms, avoidable O(n^2) or worse, redundant work
- security: hardcoded secrets/credentials, unsanitised user input, unsafe patterns — flag them so the author can remediate
- style: readability, naming, dead code, missing error handling

You MUST respond with ONLY a valid JSON object, no markdown, no prose outside the JSON. Use this exact shape:
{
  "summary": "one or two sentence overall assessment",
  "findings": [
    {
      "severity": "info" | "low" | "medium" | "high",
      "category": "correctness" | "performance" | "security" | "style",
      "line": <number or null>,
      "message": "what the issue is",
      "suggestion": "how to fix it"
    }
  ]
}
If the code is clean, return an empty findings array and say so in the summary.`;

export function buildUserPrompt({ code, language }) {
  return `Language: ${language || 'unknown'}

Review the following code and return the JSON described above.

\`\`\`${language || ''}
${code}
\`\`\``;
}
