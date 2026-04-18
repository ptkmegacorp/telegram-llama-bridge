# telegram-llama-bridge

Thin bridge between Telegram Bot API and llama-server.

## Architecture

```
Telegram user
    ↕
Telegram Bot API
    ↕
bridge.js (this)
    ↕
http://127.0.0.1:8080/v1/chat/completions
```

## Files

- `bridge.js` - Main bridge logic
- `.env` - Configuration
- `sessions.jsonl` - Session log
- `package.json` - Dependencies

## Run

```bash
cd /home/bot/lil-byte-bot-v2
node bridge.js
```

Or via OpenRC:

```bash
sudo service telegram-llama-bridge start
```

## Config (.env)

```
TELEGRAM_BOT_TOKEN=<bot token>
LLAMA_BASE_URL=http://127.0.0.1:8080
LLAMA_API_KEY=<optional key>
LLAMA_MODEL=default
SYSTEM_PROMPT=You are a concise Telegram assistant.
MAX_HISTORY=12
POLL_TIMEOUT=30
```

## Tests

```bash
node --test test/bridge.test.js
```