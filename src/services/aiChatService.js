import { logger } from '../utils/logger.js';

const MODEL = process.env.AI_CHAT_MODEL || 'gemini-2.5-flash';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const CHANNEL_NAME = 'talk-to-bot';
const HISTORY_LIMIT = 10;
const COOLDOWN_MS = 3000;
const SYSTEM_PROMPT =
  'You are a friendly, concise assistant living in a Discord server. Keep replies under 1500 characters.';

const lastUse = new Map();

function normalize(name) {
  return (name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function isAiChatChannel(channel) {
  return normalize(channel?.name) === normalize(CHANNEL_NAME);
}

async function buildHistory(message, botId) {
  const fetched = await message.channel.messages.fetch({ limit: HISTORY_LIMIT });
  const msgs = [...fetched.values()].reverse().filter(m => m.content?.trim());
  const out = [];
  for (const m of msgs) {
    const role = m.author.id === botId ? 'assistant' : 'user';
    const text = role === 'user' ? `${m.member?.displayName || m.author.username}: ${m.content}` : m.content;
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += `\n${text}`;
    else out.push({ role, content: text });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

export async function handleAiChat(message, client) {
  if (!isAiChatChannel(message.channel) || !message.content?.trim()) return false;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    logger.warn('AI chat: GEMINI_API_KEY is not set');
    return false;
  }

  const now = Date.now();
  if (now - (lastUse.get(message.author.id) || 0) < COOLDOWN_MS) return true;
  lastUse.set(message.author.id, now);

  try {
    await message.channel.sendTyping();
    const messages = await buildHistory(message, client.user.id);
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: 600 },
      }),
    });
    if (!res.ok) throw new Error(`Gemini API ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = await res.json();
    const reply = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
    if (reply) await message.reply({ content: reply.slice(0, 1900), allowedMentions: { parse: [], repliedUser: false } });
  } catch (error) {
    logger.error('AI chat failed:', error);
    await message.reply('Sorry, I could not answer that right now.').catch(() => {});
  }
  return true;
}
