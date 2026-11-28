import type { McpServerClient, McpTool } from "./plugin-mcp";

/** One declared server in one loaded plugin generation; never retries tool calls. */
export class PluginMcpRecovery {
  private pending: Promise<void> | null = null;
  private discovered = false;
  private closed = false;

  private readonly client: McpServerClient;
  private readonly isOwnerActive: () => boolean;
  private readonly publish: (tools: McpTool[]) => void;

  constructor(
    client: McpServerClient,
    isOwnerActive: () => boolean,
    publish: (tools: McpTool[]) => void,
  ) {
    this.client = client;
    this.isOwnerActive = isOwnerActive;
    this.publish = publish;
  }

  /** One bounded handshake per refresh, singleflight with initial discovery. */
  connect(): Promise<void> {
    if (this.closed || !this.isOwnerActive() || this.discovered) return Promise.resolve();
    if (this.pending) return this.pending;
    this.pending = this.discover().finally(() => { this.pending = null; });
    return this.pending;
  }

  private async discover(): Promise<void> {
    const tools = await this.client.connect();
    if (this.closed || !this.isOwnerActive() || tools.length === 0) {
      // Empty catalogs must reconnect on refresh: the client otherwise caches [].
      // Closing late results also covers a transport that finished during unload.
      this.client.close();
      return;
    }
    this.publish(tools);
    this.discovered = true;
  }

  async callTool(name: string, args: unknown, signal?: AbortSignal): Promise<unknown> {
    this.assertActive();
    const result = await this.client.callTool(name, args, signal);
    this.assertActive();
    return result;
  }

  close(): void {
    this.closed = true;
    try {
      this.client.close();
    } catch {
      // Teardown is best effort; a wedged transport must not block unload.
    }
  }

  private assertActive(): void {
    if (this.closed || !this.isOwnerActive()) {
      throw Object.assign(new Error("Plugin unloaded"), { code: "PLUGIN_UNLOADED" });
    }
  }
}
