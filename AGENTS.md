# LOLCANO project rules

- **AI use:** DeepSeek sub-agents are allowed. Do not use any other AI model or provider for generation, judging, or agent work without explicit permission from the user. This includes Cloudflare Workers AI models.
- **Paused forge:** The `LOLCANO continuous forge` automation is paused. Do not resume it or call `/api/lab` or `/api/judge` for batch generation unless the user approves and the generator uses an approved DeepSeek model.
- **Visitor features:** The public Joke Lab and Blind Judge still use Workers AI at runtime (`gpt-oss-120b`/`gpt-oss-20b` and `llama-4-scout-17b-16e-instruct`). Do not change or disable those product features without explicit approval.
