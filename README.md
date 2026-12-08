# Concierge AI agent quickstart

A TypeScript script where Claude (`claude-sonnet-5-5`) triages your open [Concierge](https://conciergetickets.net) tickets using Concierge's tools over MCP: it reads each ticket, picks tags and a priority, and prints a report. It can apply the tags and priorities too.

## Run

```sh
cp .env.example .env
npm i
ant auth login      # or set ANTHROPIC_API_KEY in .env
npm run dev
```

Needs Node 22+, a Concierge **MCP key** (Dashboard → panel → MCP / AI agents; the REST `conc_` key won't work here) and your server's guild ID.

`DRY_RUN=1` (the default) gives the agent read-only tools, so it only reports. Set `DRY_RUN=0` to let it call `add_tag` and `set_priority`.

## How it works

It uses the Claude API's [MCP connector](https://platform.claude.com/docs/en/agents-and-tools/mcp-connector): the request names Concierge's MCP endpoint (`POST /api/v1/guilds/{guildId}/mcp`) with your MCP key, and Anthropic's servers connect to it and run the tool loop. No MCP client runs on your machine.

- Concierge exposes 208 tools ([full list](https://github.com/conciergetickets/concierge-openapi/blob/main/TOOLS.md)). The script turns them all off (`default_config: { enabled: false }`) and turns on only the ones triage needs. Add tools to `READ_TOOLS` / `WRITE_TOOLS` to give it more.
- The response streams so long runs don't hit HTTP timeouts.
- `fallbacks: "default"` means that if the model declines, the API reruns the request on a fallback model in the same call.

The MCP key is sent to Anthropic for the connection. If you'd rather keep it on your machine, use `@conciergetickets/mcp` (the local MCP bridge) or the Tools client in `@conciergetickets/sdk` and define the tools yourself.

## Without the connector

The Tools API is plain JSON-RPC 2.0, so you can call it yourself:

```sh
curl -si "$BASE/api/v1/guilds/$GUILD/mcp" -H "Authorization: Bearer $CONCIERGE_MCP_KEY" \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"curl","version":"0"}}}'
# then send the returned mcp-session-id header with notifications/initialized, tools/list, tools/call
```

`@conciergetickets/sdk` wraps this with typed methods for every tool once it's published.

## License

MIT
