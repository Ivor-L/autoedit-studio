/** Renderer-safe management views for the editing-only connector, not Agent MCP. */
export type NexcutMcpState = {
  enabled: boolean;
  allowEdits: boolean;
  name: string;
  deviceId?: string;
  connected: boolean;
  errorCode?: string;
  mcpUrl: string;
};

export type NexcutMcpConfigureInput = {
  enabled: boolean;
  allowEdits: boolean;
  name: string;
};

export type NexcutMcpGrant = {
  grantId: string;
  name: string;
  allowEdits: boolean;
  expiresAt: string;
  revoked: boolean;
};

export type NexcutMcpCreateGrantInput = { name: string; allowEdits: boolean };

/** The token is returned once. Keep only in the mounted view, never in a store. */
export type NexcutMcpCreatedGrant = {
  grantId: string;
  token: string;
  mcpUrl: string;
  expiresAt: string;
};
