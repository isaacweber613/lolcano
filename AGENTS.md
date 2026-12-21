# LOLCANO project rules

- **Default approach:** Do the work directly yourself. If parallel help is genuinely needed, use only the regular default sub-agents provided by this T3 Code / OpenCode session. Do not search for or use local models, external AI APIs, third-party providers, or other accounts.
- **Refuseless is forbidden:** Never use the `refuseless` provider, its API key, or any model behind it. The user did not authorize it.
- **Cloudflare Workers AI:** Do not invoke `/api/lab`, `/api/judge`, or any Workers AI model for tasks or generation. The user did not authorize spending their Cloudflare AI credit.
- **No automations:** All T3 Code automations for joke generation were deleted. Do not create new AI-driven or batch-generation loops without explicit permission.
- **Removed scripts:** `scripts/forge.mjs`, `scripts/deepseek-forge.mjs`, and `scripts/judge-seed.mjs` were deleted.
- **Visitor features:** The public Joke Lab and Blind Judge still use Workers AI at runtime. Do not trigger them, and do not change or disable them without explicit approval.
