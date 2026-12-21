# LOLCANO project rules

- **Only the assistant's own work:** The user revoked all AI-use permissions. Do not call any other AI model, sub-agent, provider, or API to generate, judge, or assist with work. Do the work directly.
- **Refuseless is forbidden:** Never use the `refuseless` provider, its API key, or any model behind it. The user did not authorize it.
- **No automations:** All T3 Code automations for joke generation were deleted. Do not create new AI-driven or batch-generation loops without explicit permission.
- **Removed scripts:** `scripts/forge.mjs`, `scripts/deepseek-forge.mjs`, and `scripts/judge-seed.mjs` were deleted.
- **Visitor features:** The public Joke Lab and Blind Judge still use Workers AI at runtime. Do not invoke those endpoints for tasks, and do not change or disable them without explicit approval.
