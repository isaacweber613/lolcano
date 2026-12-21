# LOLCANO project rules

- **AI use:** DeepSeek sub-agents are allowed. Do not use any other AI model or provider for generation, judging, or agent work without explicit permission from the user. This includes Cloudflare Workers AI models.
- **Active forge:** `scripts/deepseek-forge.mjs` and the T3 Code automation **LOLCANO DeepSeek forge** are the approved joke pipeline. They use only the DeepSeek model (`deepseek-v4.1-flash-fast`) through the local OpenCode `refuseless` provider. Never route their prompts through Workers AI or another provider.
- **Paused legacy forge:** The old Workers AI forge (`scripts/forge.mjs`, automation **LOLCANO continuous forge**) is paused. Do not resume it or call `/api/lab` or `/api/judge` for batch generation.
- **Visitor features:** The public Joke Lab and Blind Judge still use Workers AI at runtime (`gpt-oss-120b`/`gpt-oss-20b` and `llama-4-scout-17b-16e-instruct`). Do not change or disable those product features without explicit approval.
