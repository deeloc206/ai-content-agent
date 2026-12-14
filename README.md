# AI Content Agent on WhatsApp

A private assistant a creator talks to on WhatsApp. They send ideas by text or voice note, and it writes Reel scripts and LinkedIn posts in their own voice, learned from their past posts. It remembers ideas, drafts and every correction ("never use the word hustle"), and only writes from points the author gave or sources it found.

**Live demo:** https://deeloc206.github.io/ai-content-agent/ (press **▶ Play the demo** for a 30-second walkthrough, then try it yourself)

> Demo project with sample data (a made-up coach, "Dan Reyes", and his sample posts). The live demo runs an in-browser rules engine that imitates the agent, so it works without API keys and nothing leaves your browser. In production the writing is done by Claude through the n8n workflows in `n8n/`.

## The problem
Coaches, consultants and founders have plenty of ideas, usually while walking or between clients, and lose most of them. When they sit down to post, generic AI text doesn't sound like them, and they rewrite it anyway.

## What it does
- Lives in WhatsApp: text or voice notes (voice is transcribed), only the owner's number is answered
- Learns the author's voice from 5 to 10 of their posts: hooks, line length, list style, catchphrases, CTAs, emojis and hashtags
- Saves ideas with their points, lists them, and turns any idea into a Reel script (hook, beats with on-screen text, CTA, caption) or a LinkedIn post
- Revises on request: shorter, punchier, another hook
- Turns feedback into rules it keeps forever ("no emojis", "always end with...")
- Researches a topic on the web and cites sources; never invents numbers, studies or client stories
- Keeps ideas, rules and drafts in Google Sheets so the author can see and edit everything

## How it works
```mermaid
flowchart LR
  W[WhatsApp: text or voice note] --> O{Owner?}
  O -->|voice| T[Speech to text]
  O -->|text| M
  T --> M[Load voice profile<br/>and rules from Sheets]
  M --> A[Claude agent<br/>+ chat memory]
  A <--> S[(Sheets: ideas, rules, drafts)]
  A <--> R[Web search]
  A --> W2[WhatsApp reply]
  F[Form: paste your posts] --> P[Claude builds<br/>voice profile] --> S
```

## Try the demo
1. Tap a chip or type: `my ideas`, `idea 1 as a reel`, `linkedin post about desk posture`.
2. Send a correction such as `never use the word client` and ask for the draft again: the rule is saved and applied.
3. Press **Voice note** to send a simulated voice idea, then `idea: ...` to save your own.
4. Edit the writing samples in the side panel and press **Learn my voice** to see the profile change.

## Stack
n8n · WhatsApp Cloud API · Claude (agent with tools) · speech-to-text API · Google Sheets · Postgres (chat memory) · web search API (Tavily)

## Repository
| Path | What |
|---|---|
| `index.html`, `app.js`, `engine.js`, `guide.js`, `guide.css` | Live demo page with the guided walkthrough (static, GitHub Pages) |
| `n8n/content-agent.json` | The WhatsApp agent workflow (22 nodes) |
| `n8n/learn-voice.json` | Form that turns the author's posts into a voice profile (5 nodes) |

## Deploy
1. Make a Google Sheet with four tabs and these headers:
   - `memory`: key, value
   - `ideas`: created_at, title, points, status
   - `rules`: created_at, rule
   - `drafts`: created_at, kind, topic, text
2. n8n environment variables: `CONTENT_SHEET_ID`, `OWNER_PHONE` (the author's number as WhatsApp sends it, digits only), `WA_VERIFY_TOKEN`, `WA_PHONE_NUMBER_ID`, `TRANSCRIBE_MODEL` (the speech-to-text model you use).
3. Credentials: WhatsApp Cloud API token (header auth, `Authorization: Bearer ...`), Anthropic, OpenAI or another speech-to-text API, Google Sheets, Postgres, search API key.
4. Import both workflows and connect the credentials. Run `learn-voice` once with the author's posts, then point the WhatsApp app's webhook at the `whatsapp-content` URL of `content-agent` and activate it.

Notes:
- Choose the Claude model in the Claude node of each workflow.
- The workflows read settings from `$env`. On n8n versions that block environment access, set `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` or move the values into a Set node.
- Speech to text is a plain HTTP request, so any provider with a similar API can replace it.

The workflows are templates checked for structure. They have not been run end-to-end against live WhatsApp, Claude or Sheets accounts; connect your own credentials and test before going live.

## License
MIT
