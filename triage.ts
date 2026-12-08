import Anthropic from '@anthropic-ai/sdk';

const { CONCIERGE_MCP_KEY, CONCIERGE_GUILD_ID } = process.env;
if (!CONCIERGE_MCP_KEY || !CONCIERGE_GUILD_ID) throw new Error('Set CONCIERGE_MCP_KEY and CONCIERGE_GUILD_ID (see .env.example)');
const BASE_URL = process.env.CONCIERGE_BASE_URL ?? 'https://api.conciergetickets.net';
const DRY_RUN = process.env.DRY_RUN !== '0';

// Allowlist: Concierge exposes 208 tools; the agent only gets the ones triage needs.
const READ_TOOLS = ['list_tickets', 'get_ticket', 'list_ticket_messages', 'list_tags'];
const WRITE_TOOLS = ['add_tag', 'set_priority'];
const allowed = DRY_RUN ? READ_TOOLS : [...READ_TOOLS, ...WRITE_TOOLS];

const client = new Anthropic(); // ANTHROPIC_API_KEY or an `ant auth login` profile

const stream = client.beta.messages.stream({
  model: 'claude-sonnet-5-5',
  max_tokens: 64000,
  betas: ['mcp-client-2025-11-20', 'server-side-fallback-2026-07-01'],
  fallbacks: 'default', // if the model declines, the API retries on a fallback model in the same call
  // Anthropic's servers connect to Concierge's MCP endpoint directly; no MCP client runs here.
  mcp_servers: [
    { type: 'url', name: 'concierge', url: `${BASE_URL}/api/v1/guilds/${CONCIERGE_GUILD_ID}/mcp`, authorization_token: CONCIERGE_MCP_KEY },
  ],
  tools: [
    {
      type: 'mcp_toolset',
      mcp_server_name: 'concierge',
      default_config: { enabled: false },
      configs: Object.fromEntries(allowed.map((name) => [name, { enabled: true }])),
    },
  ],
  system: `You triage support tickets for a Discord community using the Concierge tools.
For each OPEN ticket (at most 20): read it and its messages, pick 1-3 tags (prefer existing tags from list_tags) and a priority (LOW, MEDIUM, HIGH, URGENT).
${DRY_RUN ? 'DRY RUN: you cannot change tickets. Only report what you would do.' : 'Apply the tags with add_tag and the priority with set_priority. Do not change anything else.'}
Finish with a markdown table: ticket number | summary (one line) | tags | priority | reason.`,
  messages: [{ role: 'user', content: 'Triage the open tickets.' }],
});

stream.on('text', (text) => process.stdout.write(text));
const message = await stream.finalMessage();
process.stdout.write('\n');

for (const block of message.content) {
  if (block.type === 'mcp_tool_use') console.error(`  [tool] ${block.name} ${JSON.stringify(block.input)}`);
}
if (message.stop_reason === 'refusal') console.error('The model declined this request:', message.stop_details?.explanation);
if (message.stop_reason === 'max_tokens') console.error('Stopped at max_tokens; the report may be incomplete.');
console.error(`\n${DRY_RUN ? 'Dry run, nothing changed. Set DRY_RUN=0 to apply.' : 'Done.'} Tokens: ${message.usage.input_tokens} in / ${message.usage.output_tokens} out`);
