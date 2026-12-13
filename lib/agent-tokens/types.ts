/** Everything about a token except its hash - what the settings screen (/profile/agent-access) lists. Never carries the plaintext or hash past creation. */
export type AgentTokenSummary = {
  id: string;
  name: string;
  tokenPrefix: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
};

/** Returned once, right after creation - the only time the plaintext token is ever available. */
export type CreatedAgentToken = AgentTokenSummary & {
  token: string;
};
