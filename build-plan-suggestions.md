Yes. At this point it is **not a web app**. It is a **single vanilla Node daemon**:

**Telegram Bot API ⇄ thin JS bridge ⇄ llama-server**

That is the clean MVP. `llama-server` already gives you an OpenAI-compatible `POST /v1/chat/completions`, optional API-key auth via `--api-key-file`, and a `GET /health` endpoint. Telegram gives you `getUpdates` for long polling and `sendMessage` for replies; `getUpdates` will not work while a webhook is set. ([GitHub][1])

## MVP shape

```text
Telegram user
   ↕
Telegram Bot API
   ↕
telegram-llama-bridge.js
   ↕
http://127.0.0.1:8080/v1/chat/completions
```

## Keep the MVP brutally small

Support only:

* private chats
* text messages
* one bot token
* one llama model
* one reply per inbound message
* optional short per-chat memory

Skip for now:

* groups
* media/files
* streaming
* tools/function calling
* webhooks
* multi-model routing
* browser UI

That keeps the bridge “thin” and lines up with the two APIs you actually need: Telegram `getUpdates`/`sendMessage` and llama-server chat completions. ([Telegram][2])

## File layout

```text
/opt/telegram-llama-bridge/
├── bridge.js
├── .env
├── sessions.jsonl
└── package.json
```

Optional later:

```text
/var/log/telegram-llama-bridge/
```

## Bridge responsibilities

`bridge.js` does only 6 things:

1. poll Telegram with `getUpdates`
2. track `offset` correctly
3. ignore non-text updates
4. build `messages[]` for the chat
5. call llama-server `/v1/chat/completions`
6. send reply back with `sendMessage`

Telegram’s docs explicitly say to recalculate `offset` after each response and that `getUpdates` does not work when a webhook is configured. ([Telegram][2])

## Message flow

For each inbound Telegram message:

1. receive update
2. extract `chat.id` and `message.text`
3. load recent history for that Telegram chat
4. build:

   * optional system prompt
   * recent turns
   * current user message
5. POST to llama-server:

   * `Authorization: Bearer ...`
   * JSON body with `model` and `messages`
6. take `choices[0].message.content`
7. call Telegram `sendMessage`
8. append both sides to session log
9. increment `offset`

That flow matches Telegram’s Bot API and llama-server’s OpenAI-compatible chat endpoint. ([Telegram][2])

## Minimal config

`.env`

```bash
TELEGRAM_BOT_TOKEN=123456:abc
LLAMA_BASE_URL=http://127.0.0.1:8080
LLAMA_API_KEY=replace_me
LLAMA_MODEL=default
SYSTEM_PROMPT=You are a concise Telegram assistant.
MAX_HISTORY=12
POLL_TIMEOUT=30
```

`llama-server` accepts bearer auth when API keys are configured, and Telegram long polling supports a `timeout` parameter. ([GitHub][1])

## The only JS pieces you really need

### send to llama-server

```js
async function askLlama(messages) {
  const r = await fetch(`${process.env.LLAMA_BASE_URL}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${process.env.LLAMA_API_KEY}`
    },
    body: JSON.stringify({
      model: process.env.LLAMA_MODEL,
      messages
    })
  });

  if (!r.ok) throw new Error(`llama-server http ${r.status}`);
  const data = await r.json();
  return data.choices?.[0]?.message?.content?.trim() || '';
}
```

### poll Telegram

```js
async function getUpdates(offset) {
  const url = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getUpdates`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      offset,
      timeout: Number(process.env.POLL_TIMEOUT || 30),
      allowed_updates: ['message']
    })
  });

  if (!r.ok) throw new Error(`telegram getUpdates http ${r.status}`);
  return r.json();
}
```

### reply on Telegram

```js
async function sendMessage(chatId, text) {
  const url = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text
    })
  });

  if (!r.ok) throw new Error(`telegram sendMessage http ${r.status}`);
  return r.json();
}
```

Those function names and payload shapes come directly from the Telegram Bot API and llama-server’s OpenAI-compatible endpoint. ([Telegram][2])

## Sensible MVP rules

Use these hard rules:

* **private chats only**
* **text only**
* **drop empty messages**
* **one process only** for this bot token
* **long polling only**
* **bind llama-server to 127.0.0.1**
* **keep Telegram token and llama key server-side only**

The “one process only” point is an operational inference: Telegram confirms updates by advancing `offset`, so multiple pollers for the same bot create needless race/confusion. Telegram’s docs explicitly tell you to manage `offset` and not use `getUpdates` with a webhook. ([Telegram][2])

## Session storage

For MVP:

* keep per-chat history in memory: `Map<chatId, messages[]>`
* append logs to `sessions.jsonl`

Do not start with SQLite unless you actually need persistence/search. The bridge is thin enough without it.

## OpenRC shape

You already have `llama-server`. Add one more service:

* `llama-server`
* `telegram-llama-bridge`

The bridge should:

* `need net`
* `after llama-server`
* respawn on failure
* log stdout/stderr to files

Also have it check `GET /health` on startup before entering the polling loop, since llama-server exposes that endpoint. ([GitHub][1])

## The actual MVP outcome

You message your Telegram bot.
The bridge polls Telegram.
The bridge forwards the message to local `llama-server`.
The model reply comes back to Telegram.
That’s the entire UI.

That is the right minimal architecture.


read home/bot/settings.md to understand what llama-server and core apps openrc we run on this device. after you understand, go ahead and create a concise build plan, first pass spec/document/scaffold the project. describe shortly in comments on each page what we are trying to do. then implement and write the code/build, create appropriate tests cases, implement, test, verify. i want full e2e testing. telegram bot token: 8733019719:AAHoIxsqOWyWupXzlWl-ONVTmM2q16rJsBA
 
