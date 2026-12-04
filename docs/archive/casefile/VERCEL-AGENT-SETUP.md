# Vercel agent setup

The official [agent setup guide](https://vercel.com/get-started.md) was followed on 3 December 2026.

| Component | Verified state |
| --- | --- |
| Global CLI | Vercel 68.4.0 installed, `vercel whoami` reports `dwarkeshvajjala-4318` |
| Guidance | Codex plugin `vercel@openai-curated-remote`, version 0.54.1, enabled. `vercel setup plugin --agent codex --yes` reports already installed |
| Shared MCP | User-wide server `vercel` configured at `https://mcp.vercel.com`, OAuth sign-in succeeded. Consent limited project access to `casefile-bfsi` |
| MCP configuration | `C:\Users\dwarkesh.vajjala\.codex\config.toml`, merged through `codex mcp add`, existing entries retained |
| Project | `casefile-bfsi` in `dwarkesh5`, linked to the GitHub repo |
| Production | [casefile-prakash-infotech.vercel.app](https://casefile-prakash-infotech.vercel.app), first deployment Ready |
| Endpoint checks | `search_vercel_documentation` and authenticated `list_teams` succeeded through the MCP protocol with the existing CLI credential |

The current CLI authentication supports deployment, environment configuration and Git connection. The plugin is installed globally for future sessions, and the separately configured MCP server is authenticated. The live session's tool inventory predates installation, so endpoint verification used authenticated MCP protocol calls. A new session loads the installed plugin tools. Keep confirmation enabled for MCP mutations.
