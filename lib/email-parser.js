const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic();

async function parseAlertEmail(subject, body) {
  const response = await client.messages.create({
    model: 'claude-opus-4-8',
    max_tokens: 512,
    system: 'You parse Toronto Island Ferry service alert emails from the City of Toronto Parks, Forestry & Recreation department. Return ONLY valid JSON — no prose, no markdown fences.',
    messages: [{
      role: 'user',
      content: `Parse this ferry service email and return JSON in exactly this format:
{"is_alert":true,"type":"info"|"warning"|"danger","title":"short title under 60 chars","message":"concise summary under 200 chars","expiresAt":"ISO 8601 datetime or null"}

If this is NOT a service alert (newsletter, unsubscribe confirmation, etc.), return:
{"is_alert":false}

Alert type rules:
- "danger" = full service cancellation, closure, emergency
- "warning" = delays, reduced service, weather impact
- "info" = general advisory, schedule change, maintenance notice

Subject: ${subject}

Body:
${body.slice(0, 3000)}`,
    }],
  });

  const text = response.content[0].text.trim();

  let data;
  try {
    const match = text.match(/\{[\s\S]*\}/);
    data = JSON.parse(match ? match[0] : text);
  } catch {
    console.error('email-parser: failed to parse Claude response:', text);
    return null;
  }

  if (!data.is_alert) return null;

  return {
    type:      data.type,
    title:     data.title,
    message:   data.message,
    expiresAt: data.expiresAt || null,
  };
}

module.exports = { parseAlertEmail };
