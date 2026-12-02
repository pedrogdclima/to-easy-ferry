const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic();

async function parseAlertEmail(subject, body) {
  const today = new Date().toISOString().split('T')[0];

  const response = await client.messages.create({
    model: 'claude-opus-4-8',
    max_tokens: 512,
    system: 'You parse Toronto Island Ferry service alert emails from the City of Toronto. Return ONLY valid JSON — no prose, no markdown fences.',
    messages: [{
      role: 'user',
      content: `Today's date: ${today}

Parse this ferry service email and return JSON in exactly this format:
{"is_alert":true,"type":"info"|"warning"|"danger","title":"short title under 60 chars","message":"concise summary under 200 chars","expiresAt":"ISO 8601 datetime or null"}

If this is NOT a service alert (newsletter, unsubscribe confirmation, etc.), return:
{"is_alert":false}

Alert type rules — pick the MOST specific match:
- "danger" = all ferry service suspended or terminal closed (affects every route)
- "warning" = one or more specific trips cancelled, delays, or reduced service on a route
- "info"   = general advisory, maintenance notice, or advance planning information

Message field rules:
- Include the specific route, time, and date of any cancelled trip when mentioned
- Do NOT paraphrase into vague language like "trips will be cancelled" — keep the concrete details
- Example of a good message: "10:30 AM trip to Ward's Island on Dec 3 cancelled due to terminal infrastructure work."

expiresAt rules:
- Use today's date (${today}) as the base year when resolving partial dates like "December 3"
- For a cancellation on a specific future date, set expiresAt to end of that day (23:59:59) in UTC
- For ongoing or indefinite disruptions, use null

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
