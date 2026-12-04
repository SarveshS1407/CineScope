import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type {
  DiscoveredDistrictOperation,
  DiscoveredMcpTool,
  DistrictCapabilityEntry,
  DistrictMcpConnectionStatus,
  DistrictMcpStatusSnapshot,
  DistrictOAuthMetadata,
} from './types';

export interface DistrictMcpClientOptions {
  endpoint?: string;
  accessToken?: string;
  refreshToken?: string;
  productionAuthorised?: boolean;
  timeoutMs?: number;
  maxRetries?: number;
  fetchImpl?: typeof fetch;
}

const DEFAULT_DISTRICT_MCP_ENDPOINT = 'https://mcp-server.district.in/v2/mcp';
const ALLOWED_MCP_HOSTS = new Set(['mcp-server.district.in']);

const OPERATION_DISCOVERY_QUERIES = [
  'discover movies playing near me in a city',
  'search movies and cinemas by keyword',
  'get movie details and cast',
  'list movie showtimes in cinemas',
  'get cinema details and cinema showtimes',
  'select seats and see seat layout and ticket prices for a movie show',
  'hold movie seats and validate promo code pricing',
  'cancel movie booking or refund quote',
  'search city locality landmark coordinates location',
];

function validateDistrictMcpEndpoint(rawEndpoint: string): URL {
  const parsed = new URL(rawEndpoint);
  if (parsed.protocol !== 'https:') {
    throw new Error('District MCP endpoint must use HTTPS.');
  }
  if (!ALLOWED_MCP_HOSTS.has(parsed.hostname)) {
    throw new Error(`District MCP host "${parsed.hostname}" is not on the allowlist.`);
  }
  return parsed;
}

/**
 * Backend-only District MCP Client using the official @modelcontextprotocol/sdk
 * and StreamableHTTPClientTransport.
 *
 * Strictly separate from the closed-loop Commercial Partner REST adapter (districtProvider.ts).
 * Tokens remain exclusively on the backend and are never exposed to the browser.
 */
export class DistrictMcpClient {
  private readonly endpointUrl: URL | null;
  private readonly rawEndpoint: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: typeof fetch;
  private readonly productionAuthorised: boolean;

  private client: Client | null = null;
  private transport: StreamableHTTPClientTransport | null = null;
  private connectingPromise: Promise<DistrictMcpStatusSnapshot> | null = null;

  private status: DistrictMcpConnectionStatus = 'NOT_CONFIGURED';
  private reachable = false;
  private protocolVersion: string | null = null;
  private serverName: string | null = null;
  private serverVersion: string | null = null;
  private authMethod = 'OAuth 2.1 Bearer (RFC 7591 Dynamic Client Registration + Guest Grant / PKCE)';
  private guestAccessWorks = false;
  private userSignInAuthenticated = false;
  private oauthMetadata: DistrictOAuthMetadata | null = null;

  private registeredClientId: string | null = null;
  private accessToken: string | null = null;
  private refreshToken: string | null = null;
  private tokenExpiresAtMs: number | null = null;

  private discoveredTools: DiscoveredMcpTool[] = [];
  private discoveredOperations: Map<string, DiscoveredDistrictOperation> = new Map();
  private lastConnectedAt: string | null = null;
  private lastError: string | null = null;

  constructor(options: DistrictMcpClientOptions = {}) {
    this.rawEndpoint = (
      options.endpoint ??
      process.env.DISTRICT_MCP_ENDPOINT ??
      DEFAULT_DISTRICT_MCP_ENDPOINT
    ).trim();

    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.maxRetries = options.maxRetries ?? 2;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.productionAuthorised =
      options.productionAuthorised ??
      process.env.DISTRICT_MCP_PRODUCTION_AUTHORISED === 'true';

    const envToken = (options.accessToken ?? process.env.DISTRICT_MCP_ACCESS_TOKEN ?? '').trim();
    const envRefresh = (options.refreshToken ?? process.env.DISTRICT_MCP_REFRESH_TOKEN ?? '').trim();
    if (envToken && !envToken.startsWith('MY_')) {
      this.accessToken = envToken;
      this.userSignInAuthenticated = true;
    }
    if (envRefresh && !envRefresh.startsWith('MY_')) {
      this.refreshToken = envRefresh;
    }

    if (!this.rawEndpoint) {
      this.endpointUrl = null;
      this.status = 'NOT_CONFIGURED';
    } else {
      try {
        this.endpointUrl = validateDistrictMcpEndpoint(this.rawEndpoint);
        this.status = 'NOT_CONFIGURED';
      } catch (err) {
        this.endpointUrl = null;
        this.status = 'FAILED';
        this.lastError = err instanceof Error ? err.message : 'Invalid District MCP endpoint.';
      }
    }
  }

  public isProductionAuthorised(): boolean {
    return this.productionAuthorised;
  }

  public isConnected(): boolean {
    return (
      this.client !== null &&
      (this.status === 'CONNECTED_PERSONAL_USE' || this.status === 'PRODUCTION_AUTHORISED') &&
      (this.tokenExpiresAtMs === null || Date.now() < this.tokenExpiresAtMs - 60_000)
    );
  }

  public getStatusSnapshot(): DistrictMcpStatusSnapshot {
    return {
      endpoint: this.rawEndpoint || DEFAULT_DISTRICT_MCP_ENDPOINT,
      status: this.status,
      reachable: this.reachable,
      protocolVersion: this.protocolVersion,
      serverName: this.serverName,
      serverVersion: this.serverVersion,
      authMethod: this.authMethod,
      guestAccessWorks: this.guestAccessWorks,
      userSignInAuthenticated: this.userSignInAuthenticated,
      productionBookingEnabled: this.productionAuthorised,
      oauthMetadata: this.oauthMetadata,
      discoveredTools: this.discoveredTools,
      discoveredOperations: Array.from(this.discoveredOperations.values()),
      capabilityMatrix: this.buildCapabilityMatrix(),
      lastConnectedAt: this.lastConnectedAt,
      lastError: this.lastError,
      tokenExpiresAt: this.tokenExpiresAtMs ? new Date(this.tokenExpiresAtMs).toISOString() : null,
      accessRestrictionNotice: this.productionAuthorised
        ? 'District commercial production authorisation flag is enabled for this deployment.'
        : 'Connected via District public personal-use MCP endpoint (guest read-only discovery). Production ticketing, seat holds, and payments remain disabled until District grants CineScope commercial authorisation.',
    };
  }

  /**
   * Ensures an active, initialized MCP session with discovered tools & operations.
   */
  public async ensureConnected(): Promise<DistrictMcpStatusSnapshot> {
    if (this.isConnected()) {
      return this.getStatusSnapshot();
    }
    if (this.connectingPromise) {
      return this.connectingPromise;
    }
    this.connectingPromise = this.connectInternal().finally(() => {
      this.connectingPromise = null;
    });
    return this.connectingPromise;
  }

  public async disconnect(): Promise<void> {
    try {
      if (this.client) {
        await this.client.close();
      }
    } catch {
      // ignore close errors
    } finally {
      this.client = null;
      this.transport = null;
    }
  }

  /**
   * Executes a read-only or inspected District MCP tool safely with timeout & retry handling.
   */
  public async callTool(
    toolName: string,
    args: Record<string, unknown>,
  ): Promise<{ rawText: string; parsed: unknown; isError: boolean }> {
    await this.ensureConnected();
    if (!this.client) {
      throw new Error(this.lastError || 'District MCP client is not connected.');
    }

    let lastErr: unknown = null;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const result = await this.withTimeout(
          this.client.callTool({ name: toolName, arguments: args }),
          this.timeoutMs,
          `District MCP tool "${toolName}" timed out after ${this.timeoutMs}ms`,
        );

        const content = Array.isArray(result.content) ? result.content : [];
        const rawText = content
          .map((item) => {
            if (item && typeof item === 'object' && 'type' in item && item.type === 'text') {
              return String((item as { text?: unknown }).text ?? '');
            }
            return '';
          })
          .filter(Boolean)
          .join('\n');

        let parsed: unknown = null;
        try {
          parsed = rawText ? JSON.parse(rawText) : null;
        } catch {
          parsed = { rawText };
        }

        return {
          rawText,
          parsed,
          isError: Boolean(result.isError),
        };
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        // Reconnect once if session expired or 401
        if (/401|unauthori|session|expired/i.test(msg) && attempt < this.maxRetries) {
          this.accessToken = null;
          this.tokenExpiresAtMs = null;
          await this.disconnect();
          await this.ensureConnected();
          continue;
        }
        if (attempt < this.maxRetries) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
          continue;
        }
      }
    }

    this.lastError = lastErr instanceof Error ? lastErr.message : 'District MCP tool execution failed.';
    throw lastErr instanceof Error ? lastErr : new Error(this.lastError);
  }

  /**
   * Convenience wrapper for District's `execute` tool (read-only operations).
   */
  public async executeOperation(
    operation: string,
    operationArgs: Record<string, unknown>,
  ): Promise<{ rawText: string; parsed: unknown; isError: boolean }> {
    return this.callTool('execute', {
      operation,
      arguments: operationArgs,
    });
  }

  private async connectInternal(): Promise<DistrictMcpStatusSnapshot> {
    if (!this.endpointUrl) {
      this.status = 'NOT_CONFIGURED';
      return this.getStatusSnapshot();
    }

    this.status = 'CONNECTING';
    this.lastError = null;

    try {
      await this.disconnect();

      // Step 1: Probe endpoint reachability & RFC 9728 / RFC 8414 OAuth metadata
      await this.discoverOAuthRequirements();

      // Step 2: Acquire Bearer token (env token > refresh token > RFC 7591 DCR + District guest grant)
      await this.ensureValidBearerToken();

      if (!this.accessToken) {
        this.status = 'ACCESS_PENDING';
        this.lastError =
          'District MCP endpoint is reachable, but no valid bearer token could be obtained.';
        return this.getStatusSnapshot();
      }

      // Step 3: Initialize official MCP SDK Streamable HTTP transport
      const transport = new StreamableHTTPClientTransport(this.endpointUrl, {
        requestInit: {
          headers: {
            Authorization: `Bearer ${this.accessToken}`,
          },
        },
      });

      const client = new Client(
        { name: 'cinescope-backend', version: '1.0.0' },
        { capabilities: {} },
      );

      await this.withTimeout(
        client.connect(transport),
        this.timeoutMs,
        'District MCP initialize handshake timed out.',
      );

      this.client = client;
      this.transport = transport;
      this.reachable = true;
      this.protocolVersion = transport.protocolVersion ?? '2025-06-18';
      const serverVer = client.getServerVersion();
      this.serverName = serverVer?.name ?? 'District MCP Server';
      this.serverVersion = serverVer?.version ?? null;

      // Step 4: Discover actual MCP tools via tools/list
      const toolsResp = await this.withTimeout(
        client.listTools(),
        this.timeoutMs,
        'District MCP tools/list timed out.',
      );

      this.discoveredTools = (toolsResp.tools ?? []).map((t) => {
        const schema = (t.inputSchema ?? {}) as Record<string, unknown>;
        const props =
          schema.properties && typeof schema.properties === 'object'
            ? Object.keys(schema.properties as Record<string, unknown>)
            : [];
        const req = Array.isArray(schema.required) ? schema.required.map(String) : [];
        return {
          name: t.name,
          description: t.description ?? '',
          requiredArgs: req,
          inputProperties: props,
          inputSchema: schema,
        };
      });

      // Step 5: Discover actual District movie/cinema/location operations via `search`
      if (this.discoveredTools.some((t) => t.name === 'search')) {
        await this.discoverMovieOperations(client);
      }

      this.lastConnectedAt = new Date().toISOString();
      this.status = this.productionAuthorised
        ? 'PRODUCTION_AUTHORISED'
        : 'CONNECTED_PERSONAL_USE';

      return this.getStatusSnapshot();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'District MCP connection failed.';
      this.lastError = msg;
      this.status = /timeout|ECONN|ENOTFOUND|502|503|504/i.test(msg)
        ? 'TEMPORARILY_UNAVAILABLE'
        : 'FAILED';
      await this.disconnect();
      return this.getStatusSnapshot();
    }
  }

  private async discoverOAuthRequirements(): Promise<void> {
    if (!this.endpointUrl) return;
    const origin = this.endpointUrl.origin;

    // 1. Check endpoint reachability & WWW-Authenticate header
    const probeRes = await this.fetchWithTimeout(this.endpointUrl.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json, text/event-stream' },
    });
    this.reachable = probeRes.status > 0 && probeRes.status < 500;

    let resourceMetaUrl = `${origin}/v2/.well-known/oauth-protected-resource/mcp`;
    const wwwAuth = probeRes.headers.get('www-authenticate');
    if (wwwAuth) {
      const match = wwwAuth.match(/resource_metadata="([^"]+)"/i);
      if (match?.[1]) {
        try {
          const parsedMeta = validateDistrictMcpEndpoint(match[1]);
          resourceMetaUrl = parsedMeta.toString();
        } catch {
          // keep allowlisted default
        }
      }
    }

    const meta: DistrictOAuthMetadata = {};

    try {
      const rmRes = await this.fetchWithTimeout(resourceMetaUrl, {
        headers: { Accept: 'application/json' },
      });
      if (rmRes.ok) {
        const rm = (await rmRes.json()) as Record<string, unknown>;
        meta.resource = typeof rm.resource === 'string' ? rm.resource : undefined;
        meta.authorizationServers = Array.isArray(rm.authorization_servers)
          ? rm.authorization_servers.map(String)
          : undefined;
        meta.scopesSupported = Array.isArray(rm.scopes_supported)
          ? rm.scopes_supported.map(String)
          : undefined;
        meta.bearerMethodsSupported = Array.isArray(rm.bearer_methods_supported)
          ? rm.bearer_methods_supported.map(String)
          : undefined;
      }
    } catch {
      // non-fatal
    }

    const authServerBase =
      meta.authorizationServers?.[0]?.replace(/\/+$/, '') ?? `${origin}/v2`;
    const asMetaUrl = `${authServerBase}/.well-known/oauth-authorization-server`;
    try {
      const parsedAs = validateDistrictMcpEndpoint(asMetaUrl);
      const asRes = await this.fetchWithTimeout(parsedAs.toString(), {
        headers: { Accept: 'application/json' },
      });
      if (asRes.ok) {
        const asJson = (await asRes.json()) as Record<string, unknown>;
        meta.issuer = typeof asJson.issuer === 'string' ? asJson.issuer : undefined;
        meta.authorizationEndpoint =
          typeof asJson.authorization_endpoint === 'string'
            ? asJson.authorization_endpoint
            : undefined;
        meta.tokenEndpoint =
          typeof asJson.token_endpoint === 'string' ? asJson.token_endpoint : undefined;
        meta.registrationEndpoint =
          typeof asJson.registration_endpoint === 'string'
            ? asJson.registration_endpoint
            : undefined;
        meta.revocationEndpoint =
          typeof asJson.revocation_endpoint === 'string'
            ? asJson.revocation_endpoint
            : undefined;
        meta.grantTypesSupported = Array.isArray(asJson.grant_types_supported)
          ? asJson.grant_types_supported.map(String)
          : undefined;
        meta.codeChallengeMethodsSupported = Array.isArray(asJson.code_challenge_methods_supported)
          ? asJson.code_challenge_methods_supported.map(String)
          : undefined;
      }
    } catch {
      // non-fatal
    }

    this.oauthMetadata = meta;
    if (meta.grantTypesSupported?.includes('urn:district:params:oauth:grant-type:guest')) {
      this.authMethod =
        'OAuth 2.1 Bearer — RFC 7591 Dynamic Client Registration + Guest Grant (urn:district:params:oauth:grant-type:guest) for read-only discovery; Authorization Code + PKCE (S256) / SMS OTP for user actions';
    }
  }

  private async ensureValidBearerToken(): Promise<void> {
    if (
      this.accessToken &&
      (this.tokenExpiresAtMs === null || Date.now() < this.tokenExpiresAtMs - 60_000)
    ) {
      return;
    }

    const tokenEndpoint =
      this.oauthMetadata?.tokenEndpoint ?? 'https://mcp-server.district.in/v2/token';
    const registrationEndpoint =
      this.oauthMetadata?.registrationEndpoint ?? 'https://mcp-server.district.in/v2/register';

    validateDistrictMcpEndpoint(tokenEndpoint);
    validateDistrictMcpEndpoint(registrationEndpoint);

    // 1. Register ephemeral public client via RFC 7591 if needed
    if (!this.registeredClientId) {
      const regRes = await this.fetchWithTimeout(registrationEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          client_name: 'CineScope',
          redirect_uris: ['http://localhost:3000/oauth/callback'],
          grant_types: [
            'authorization_code',
            'refresh_token',
            'urn:district:params:oauth:grant-type:guest',
          ],
          response_types: ['code'],
          token_endpoint_auth_method: 'none',
        }),
      });
      if (!regRes.ok) {
        const errBody = await regRes.text();
        throw new Error(`District OAuth client registration failed (${regRes.status}): ${errBody.slice(0, 200)}`);
      }
      const regJson = (await regRes.json()) as { client_id?: string };
      if (!regJson.client_id) {
        throw new Error('District OAuth client registration did not return a client_id.');
      }
      this.registeredClientId = regJson.client_id;
    }

    // 2. Try refresh token if available
    if (this.refreshToken) {
      const refRes = await this.fetchWithTimeout(tokenEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: this.refreshToken,
          client_id: this.registeredClientId,
        }),
      });
      if (refRes.ok) {
        const tok = (await refRes.json()) as {
          access_token?: string;
          refresh_token?: string;
          expires_in?: number;
        };
        if (tok.access_token) {
          this.accessToken = tok.access_token;
          if (tok.refresh_token) this.refreshToken = tok.refresh_token;
          this.tokenExpiresAtMs = tok.expires_in
            ? Date.now() + tok.expires_in * 1000
            : Date.now() + 3600_000;
          return;
        }
      }
    }

    // 3. Acquire Guest Bearer token via District's advertised guest grant
    const guestRes = await this.fetchWithTimeout(tokenEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        grant_type: 'urn:district:params:oauth:grant-type:guest',
        client_id: this.registeredClientId,
        scope: 'district',
      }),
    });

    if (!guestRes.ok) {
      const errText = await guestRes.text();
      this.guestAccessWorks = false;
      throw new Error(`District guest OAuth token request failed (${guestRes.status}): ${errText.slice(0, 200)}`);
    }

    const guestTok = (await guestRes.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!guestTok.access_token) {
      this.guestAccessWorks = false;
      throw new Error('District guest token response did not include an access_token.');
    }

    this.accessToken = guestTok.access_token;
    this.guestAccessWorks = true;
    this.tokenExpiresAtMs = guestTok.expires_in
      ? Date.now() + guestTok.expires_in * 1000
      : Date.now() + 3600_000;
  }

  private async discoverMovieOperations(client: Client): Promise<void> {
    this.discoveredOperations.clear();

    for (const query of OPERATION_DISCOVERY_QUERIES) {
      try {
        const res = await this.withTimeout(
          client.callTool({ name: 'search', arguments: { query, limit: 6 } }),
          this.timeoutMs,
          `District operation discovery timed out for "${query}"`,
        );
        const text = (Array.isArray(res.content) ? res.content : [])
          .map((c) =>
            c && typeof c === 'object' && 'type' in c && c.type === 'text'
              ? String((c as { text?: unknown }).text ?? '')
              : '',
          )
          .join('\n');
        if (!text) continue;
        const parsed = JSON.parse(text) as { results?: Array<Record<string, unknown>> };
        for (const item of parsed.results ?? []) {
          const opName = String(item.operation ?? item.name ?? '').trim();
          if (!opName || this.discoveredOperations.has(opName)) continue;
          const kind = item.kind === 'recipe' ? 'recipe' : 'endpoint';
          const callWith = String(item.call_with ?? 'execute');
          const schema = (item.arguments_schema ?? {}) as Record<string, unknown>;
          const props =
            schema.properties && typeof schema.properties === 'object'
              ? Object.keys(schema.properties as Record<string, unknown>)
              : [];
          const req = Array.isArray(schema.required) ? schema.required.map(String) : [];
          const isWriteOp = callWith === 'act';
          const requiresLogin =
            isWriteOp ||
            /booking_history|ticket_qr|refund_quote|reminders|user_lists/i.test(opName);

          this.discoveredOperations.set(opName, {
            operation: opName,
            kind,
            callWith,
            description: String(item.description ?? '').slice(0, 320),
            requiredArgs: req,
            inputProperties: props,
            inputSchema: schema,
            requiresUserLogin: requiresLogin,
            requiresCommercialApproval: isWriteOp,
          });
        }
      } catch {
        // continue discovering remaining capabilities
      }
    }
  }

  private buildCapabilityMatrix(): DistrictCapabilityEntry[] {
    const hasOp = (name: string) => this.discoveredOperations.has(name);
    const hasTool = (name: string) => this.discoveredTools.some((t) => t.name === name);
    const prod = this.productionAuthorised;

    return [
      {
        capability: 'location_resolution',
        label: 'Location & Locality Search',
        supportedByServer: hasOp('consumer.location_search'),
        availableInGuestMode: this.guestAccessWorks && hasOp('consumer.location_search'),
        enabledInCineScope: hasOp('consumer.location_search'),
        mappedOperation: hasOp('consumer.location_search') ? 'consumer.location_search' : null,
        mappedTool: hasTool('execute') ? 'execute' : null,
        requiresUserSignIn: false,
        requiresExplicitConfirmation: false,
        requiresDistrictApproval: false,
        notes: 'Resolves cities, localities, malls, and landmarks into verified lat/lng coordinates.',
      },
      {
        capability: 'movie_discovery',
        label: 'City & Location Movie Discovery',
        supportedByServer: hasOp('consumer.discovery'),
        availableInGuestMode: this.guestAccessWorks && hasOp('consumer.discovery'),
        enabledInCineScope: hasOp('consumer.discovery'),
        mappedOperation: hasOp('consumer.discovery') ? 'consumer.discovery' : null,
        mappedTool: hasTool('execute') ? 'execute' : null,
        requiresUserSignIn: false,
        requiresExplicitConfirmation: false,
        requiresDistrictApproval: false,
        notes: 'Uses layout_type=movies_home_v2 with explicit lat/lng coordinates.',
      },
      {
        capability: 'movie_search',
        label: 'Movie & Cinema Search',
        supportedByServer: hasOp('consumer.search'),
        availableInGuestMode: this.guestAccessWorks && hasOp('consumer.search'),
        enabledInCineScope: hasOp('consumer.search'),
        mappedOperation: hasOp('consumer.search') ? 'consumer.search' : null,
        mappedTool: hasTool('execute') ? 'execute' : null,
        requiresUserSignIn: false,
        requiresExplicitConfirmation: false,
        requiresDistrictApproval: false,
        notes: 'Keyword search filtered to tab_id=movies with lat/lng.',
      },
      {
        capability: 'movie_details',
        label: 'Movie Details & Bookable Cinemas',
        supportedByServer: hasOp('consumer.movie_details'),
        availableInGuestMode: this.guestAccessWorks && hasOp('consumer.movie_details'),
        enabledInCineScope: hasOp('consumer.movie_details'),
        mappedOperation: hasOp('consumer.movie_details') ? 'consumer.movie_details' : null,
        mappedTool: hasTool('execute') ? 'execute' : null,
        requiresUserSignIn: false,
        requiresExplicitConfirmation: false,
        requiresDistrictApproval: false,
        notes: 'Returns synopsis, cast, duration, languages, certification, and bookable cinema count.',
      },
      {
        capability: 'cinema_discovery',
        label: 'Cinema Discovery & Details',
        supportedByServer: hasOp('consumer.cinema_details') || hasOp('consumer.movie_showtimes'),
        availableInGuestMode:
          this.guestAccessWorks &&
          (hasOp('consumer.cinema_details') || hasOp('consumer.movie_showtimes')),
        enabledInCineScope: hasOp('consumer.cinema_details') || hasOp('consumer.movie_showtimes'),
        mappedOperation: hasOp('consumer.cinema_details')
          ? 'consumer.cinema_details'
          : hasOp('consumer.movie_showtimes')
            ? 'consumer.movie_showtimes'
            : null,
        mappedTool: hasTool('execute') ? 'execute' : null,
        requiresUserSignIn: false,
        requiresExplicitConfirmation: false,
        requiresDistrictApproval: false,
        notes: 'Lists real cinemas, addresses, verified distance_km, and screens per location.',
      },
      {
        capability: 'showtimes',
        label: 'Live Showtimes & Screening Formats',
        supportedByServer: hasOp('consumer.movie_showtimes') || hasOp('consumer.cinema_showtimes'),
        availableInGuestMode: this.guestAccessWorks && hasOp('consumer.movie_showtimes'),
        enabledInCineScope: hasOp('consumer.movie_showtimes'),
        mappedOperation: hasOp('consumer.movie_showtimes') ? 'consumer.movie_showtimes' : null,
        mappedTool: hasTool('execute') ? 'execute' : null,
        requiresUserSignIn: false,
        requiresExplicitConfirmation: false,
        requiresDistrictApproval: false,
        notes: 'Returns IST start_time, screen, language, format, min/max price, and available_seats.',
      },
      {
        capability: 'seat_availability',
        label: 'Real-Time Seat Availability & Layout',
        supportedByServer: hasOp('consumer.movie_select_seat'),
        availableInGuestMode: this.guestAccessWorks && hasOp('consumer.movie_select_seat'),
        enabledInCineScope: hasOp('consumer.movie_select_seat'),
        mappedOperation: hasOp('consumer.movie_select_seat') ? 'consumer.movie_select_seat' : null,
        mappedTool: hasTool('execute') ? 'execute' : null,
        requiresUserSignIn: false,
        requiresExplicitConfirmation: false,
        requiresDistrictApproval: false,
        notes: 'Returns individual seat grid coordinates, area codes, and real-time available counts.',
      },
      {
        capability: 'pricing',
        label: 'Verified Ticket Area Pricing',
        supportedByServer: hasOp('consumer.movie_select_seat') || hasOp('consumer.movie_promo_validate'),
        availableInGuestMode: this.guestAccessWorks && hasOp('consumer.movie_select_seat'),
        enabledInCineScope: hasOp('consumer.movie_select_seat'),
        mappedOperation: hasOp('consumer.movie_select_seat') ? 'consumer.movie_select_seat' : null,
        mappedTool: hasTool('execute') ? 'execute' : null,
        requiresUserSignIn: false,
        requiresExplicitConfirmation: false,
        requiresDistrictApproval: false,
        notes: 'Base area pricing works in guest mode; promo & final checkout pricing requires login.',
      },
      {
        capability: 'seat_selection',
        label: 'Interactive Seat Selection',
        supportedByServer: hasOp('consumer.movie_select_seat'),
        availableInGuestMode: this.guestAccessWorks && hasOp('consumer.movie_select_seat'),
        enabledInCineScope: hasOp('consumer.movie_select_seat'),
        mappedOperation: hasOp('consumer.movie_select_seat') ? 'consumer.movie_select_seat' : null,
        mappedTool: hasTool('execute') ? 'execute' : null,
        requiresUserSignIn: false,
        requiresExplicitConfirmation: false,
        requiresDistrictApproval: false,
        notes: 'Allows inspecting available seats and categories; holding seats requires login + approval.',
      },
      {
        capability: 'seat_holds',
        label: 'Seat Holds (State-Changing)',
        supportedByServer: hasOp('consumer.movie_set_seat') && hasTool('act'),
        availableInGuestMode: false,
        enabledInCineScope: prod && hasOp('consumer.movie_set_seat') && this.userSignInAuthenticated,
        mappedOperation: hasOp('consumer.movie_set_seat') ? 'consumer.movie_set_seat' : null,
        mappedTool: hasTool('act') ? 'act' : null,
        requiresUserSignIn: true,
        requiresExplicitConfirmation: true,
        requiresDistrictApproval: true,
        notes: 'Requires District user login, explicit user confirmation, and commercial authorisation.',
      },
      {
        capability: 'booking',
        label: 'Ticket Booking & Promo Validation',
        supportedByServer: hasOp('consumer.movie_promo_validate') && hasTool('act'),
        availableInGuestMode: false,
        enabledInCineScope:
          prod && hasOp('consumer.movie_promo_validate') && this.userSignInAuthenticated,
        mappedOperation: hasOp('consumer.movie_promo_validate')
          ? 'consumer.movie_promo_validate'
          : null,
        mappedTool: hasTool('act') ? 'act' : null,
        requiresUserSignIn: true,
        requiresExplicitConfirmation: true,
        requiresDistrictApproval: true,
        notes: 'Disabled in CineScope until District approves commercial third-party web booking.',
      },
      {
        capability: 'payment',
        label: 'UPI Payment Initiation & Status',
        supportedByServer: hasTool('payment_options') && hasTool('pay') && hasTool('payment_status'),
        availableInGuestMode: false,
        enabledInCineScope: prod && hasTool('pay') && this.userSignInAuthenticated,
        mappedOperation: null,
        mappedTool: hasTool('pay') ? 'pay' : null,
        requiresUserSignIn: true,
        requiresExplicitConfirmation: true,
        requiresDistrictApproval: true,
        notes: 'Supports saved UPI / UPI QR in personal-use sessions; gated off for commercial web app.',
      },
      {
        capability: 'cancellation',
        label: 'Payment Cancellation & Refund Quote',
        supportedByServer: hasTool('cancel_payment') || hasOp('consumer.movie_refund_quote'),
        availableInGuestMode: false,
        enabledInCineScope: prod && hasTool('cancel_payment') && this.userSignInAuthenticated,
        mappedOperation: hasOp('consumer.movie_refund_quote')
          ? 'consumer.movie_refund_quote'
          : null,
        mappedTool: hasTool('cancel_payment') ? 'cancel_payment' : null,
        requiresUserSignIn: true,
        requiresExplicitConfirmation: true,
        requiresDistrictApproval: true,
        notes: 'cancel_payment cancels pending UPI payment; confirmed movie ticket cancellations redirect to District app per server recipe.',
      },
    ];
  }

  private async fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      return await this.fetchImpl(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  private async withTimeout<T>(promise: Promise<T>, ms: number, msg: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(msg)), ms);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
