# Vercel agent setup

The official [agent setup guide](https://vercel.com/get-started.md) was followed on 3 December 2026.

| Component | Verified state |
| --- | --- |
| Global CLI | Vercel 68.4.0 installed, `vercel whoami` reports `dwarkeshvajjala-4318` |
| Guidance | Codex plugin `vercel@openai-curated-remote`, version 0.54.1, enabled. `vercel setup plugin --agent codex --yes` reports already installed |
| Shared MCP | User-wide server `vercel` configured at `https://mcp.vercel.com`. OAuth consent and authenticated tool checks remain pending |
| MCP configuration | `C:\Users\dwarkesh.vajjala\.codex\config.toml`, merged through `codex mcp add`, existing entries retained |
| Project | `casefile-bfsi` in `dwarkesh5`, linked to the GitHub repo |
| Production | [casefile-bfsi.vercel.app](https://casefile-bfsi.vercel.app), first deployment Ready |

The current CLI authentication supports deployment, environment configuration and Git connection. The plugin is installed globally for future sessions. The separately configured MCP server requires its own OAuth authorization before authenticated tools such as `list_teams` can run. A new session may be needed to load newly installed plugin tools. Keep confirmation enabled for MCP mutations.
