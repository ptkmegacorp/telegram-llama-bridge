#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const SESSIONS_FILE = path.join(__dirname, 'sessions.jsonl');

function loadEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) {
    throw new Error('.env file not found');
  }
  const envContent = fs.readFileSync(envPath, 'utf-8');
  envContent.split('\n').forEach(line => {
    line = line.trim();
    if (!line || line.startsWith('#')) return;
    const [key, ...valueParts] = line.split('=');
    if (key && valueParts.length) {
      process.env[key] = valueParts.join('=').trim();
    }
  });
}

loadEnv();

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const LLAMA_BASE_URL = process.env.LLAMA_BASE_URL || 'http://127.0.0.1:8080';
const LLAMA_API_KEY = process.env.LLAMA_API_KEY;
const LLAMA_MODEL = process.env.LLAMA_MODEL || 'default';
const SYSTEM_PROMPT = process.env.SYSTEM_PROMPT || 'You are a concise Telegram assistant.';
const BOT_CHAT_ID = process.env.TELEGRAM_BOT_TOKEN?.split(':')[0];
const MAX_HISTORY = parseInt(process.env.MAX_HISTORY || '12', 10);
const POLL_TIMEOUT = parseInt(process.env.POLL_TIMEOUT || '30', 10);

const sessions = new Map();
let offset = -1;

function loadSessions() {
  if (!fs.existsSync(SESSIONS_FILE)) return;
  const lines = fs.readFileSync(SESSIONS_FILE, 'utf-8').split('\n').filter(Boolean);
  lines.forEach(line => {
    try {
      const entry = JSON.parse(line);
      if (!sessions.has(entry.chatId)) {
        sessions.set(entry.chatId, []);
      }
      if (entry.role && entry.content) {
        const chatSessions = sessions.get(entry.chatId);
        if (chatSessions.length < MAX_HISTORY * 2) {
          chatSessions.push({ role: entry.role, content: entry.content });
        }
      }
    } catch (e) {}
  });
}

function appendSession(chatId, role, content) {
  const line = JSON.stringify({ chatId, role, content, timestamp: Date.now() }) + '\n';
  fs.appendFileSync(SESSIONS_FILE, line);
}

function buildMessages(chatId, userMessage) {
  const messages = [];
  if (SYSTEM_PROMPT) {
    messages.push({ role: 'system', content: SYSTEM_PROMPT });
  }
  const chatHistory = sessions.get(chatId) || [];
  const recentHistory = chatHistory.slice(-MAX_HISTORY);
  messages.push(...recentHistory);
  messages.push({ role: 'user', content: userMessage });
  return messages;
}

async function checkHealth() {
  try {
    const r = await fetch(`${LLAMA_BASE_URL}/health`, { method: 'GET' });
    return r.ok;
  } catch (e) {
    return false;
  }
}

async function askLlama(messages) {
  const body = {
    model: LLAMA_MODEL,
    messages
  };
  const headers = {
    'Content-Type': 'application/json'
  };
  if (LLAMA_API_KEY) {
    headers['Authorization'] = `Bearer ${LLAMA_API_KEY}`;
  }
  const r = await fetch(`${LLAMA_BASE_URL}/v1/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });
  if (!r.ok) {
    const errText = await r.text();
    throw new Error(`llama-server http ${r.status}: ${errText}`);
  }
  const data = await r.json();
  return data.choices?.[0]?.message?.content?.trim() || '';
}

async function getTelegramUpdates(currentOffset) {
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getUpdates`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      offset: currentOffset,
      timeout: POLL_TIMEOUT,
      allowed_updates: ['message']
    })
  });
  if (!r.ok) {
    const errText = await r.text();
    throw new Error(`telegram getUpdates http ${r.status}: ${errText}`);
  }
  return r.json();
}

async function sendTelegramMessage(chatId, text) {
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text
    })
  });
  if (!r.ok) {
    const errText = await r.text();
    throw new Error(`telegram sendMessage http ${r.status}: ${errText}`);
  }
  return r.json();
}

async function processUpdate(update) {
  const message = update.message;
  if (!message || !message.text || !message.chat) {
    return offset + 1;
  }
  const chatId = message.chat.id;
  const userText = message.text;

  if (String(chatId) === BOT_CHAT_ID) {
    return offset + 1;
  }
  if (message.from && message.from.is_bot) {
    return offset + 1;
  }
  if (!userText.trim()) {
    return offset + 1;
  }
  console.log(`[${new Date().toISOString()}] chat ${chatId}: ${userText.substring(0, 50)}...`);
  const messages = buildMessages(chatId, userText);
  let responseText = '';
  try {
    responseText = await askLlama(messages);
  } catch (e) {
    console.error(`[${new Date().toISOString()}] llama error: ${e.message}`);
    responseText = 'Sorry, I encountered an error processing your message.';
  }
  if (responseText) {
    try {
      await sendTelegramMessage(chatId, responseText);
      console.log(`[${new Date().toISOString()}] sent reply to ${chatId}`);
    } catch (e) {
      console.error(`[${new Date().toISOString()}] send error: ${e.message}`);
    }
    if (!sessions.has(chatId)) {
      sessions.set(chatId, []);
    }
    sessions.get(chatId).push({ role: 'user', content: userText });
    sessions.get(chatId).push({ role: 'assistant', content: responseText });
    appendSession(chatId, 'user', userText);
    appendSession(chatId, 'assistant', responseText);
  }
}

async function pollingLoop() {
  console.log(`[${new Date().toISOString()}] starting polling loop (offset=${offset})`);
  while (true) {
    try {
      const result = await getTelegramUpdates(offset);
      if (result.ok && result.result && result.result.length > 0) {
        for (const update of result.result) {
          await processUpdate(update);
        }
        offset = result.result[result.result.length - 1].update_id + 1;
      }
    } catch (e) {
      console.error(`[${new Date().toISOString()}] poll error: ${e.message}`);
      await new Promise(r => setTimeout(r, 5000));
    }
  }
}

async function main() {
  console.log(`[${new Date().toISOString()}] checking llama-server health...`);
  const healthy = await checkHealth();
  if (!healthy) {
    console.error(`[${new Date().toISOString()}] llama-server not healthy at ${LLAMA_BASE_URL}/health`);
    process.exit(1);
  }
  console.log(`[${new Date().toISOString()}] llama-server is healthy`);
  loadSessions();
  await pollingLoop();
}

if (require.main === module) {
  main().catch(e => {
    console.error(`[${new Date().toISOString()}] fatal: ${e.message}`);
    process.exit(1);
  });
}

module.exports = {
  checkHealth,
  askLlama,
  getTelegramUpdates,
  sendTelegramMessage,
  buildMessages,
  processUpdate,
  SESSIONS_FILE,
  MAX_HISTORY,
  LLAMA_BASE_URL,
  LLAMA_MODEL,
  TELEGRAM_BOT_TOKEN,
  sessions,
  loadSessions,
  appendSession
};