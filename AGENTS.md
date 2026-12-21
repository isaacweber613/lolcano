# LOLCANO project rules

- **Default approach:** Do the work directly yourself. If parallel help is genuinely needed, use only the regular default sub-agents provided by this T3 Code / OpenCode session. Do not search for or use local models, external AI APIs, third-party providers, or other accounts.
- **Refuseless is forbidden:** Never use the `refuseless` provider, its API key, or any model behind it. The user did not authorize it.
- **No AI in the site:** The Cloudflare Workers AI binding, `/api/lab`, `/api/judge`, the Joke Lab, and the Blind Judge were removed from the live site. Do not re-add any AI model call, Workers AI binding, or AI feature to the website without explicit permission.
- **No automations:** All T3 Code automations for joke generation were deleted. Do not create new AI-driven or batch-generation loops without explicit permission.
- **Removed scripts:** `scripts/forge.mjs`, `scripts/deepseek-forge.mjs`, and `scripts/judge-seed.mjs` were deleted.
- **Joke additions:** New jokes are written directly by the assistant and inserted manually, with no model call.
