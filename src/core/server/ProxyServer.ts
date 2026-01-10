// Lightweight HTTP Proxy Server for Claude Code Router
// Uses Node.js built-in http module - no external dependencies

import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';
import type { CCRConfig, Provider } from '../types';

// Read version from package.json at startup
let packageVersion = '0.0.0';
try {
  const packageJsonPath = path.resolve(__dirname, '../../package.json');
  if (fs.existsSync(packageJsonPath)) {
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
    packageVersion = packageJson.version || '0.0.0';
  }
} catch {
  // Fallback version if package.json can't be read
  packageVersion = '0.0.0';
}

export interface ProxyServerOptions {
  host?: string;
  port?: number;
  config: CCRConfig;
  onLog?: (level: string, message: string, data?: unknown) => void;
}

export interface RouteResult {
  provider: Provider;
  model: string;
  scenarioType: 'default' | 'background' | 'think' | 'longContext' | 'webSearch';
}

/**
 * Content block types supported by the Anthropic API
 */
type ContentBlockType =
  | 'text'
  | 'tool_use'
  | 'thinking'
  | 'redacted_thinking'
  | 'server_tool_use'
  | 'web_search_tool_result';

/**
 * Streaming state for tracking multi-content block responses
 */
interface StreamingState {
  messageId: string;
  contentBlocks: Array<{
    type: ContentBlockType;
    index: number;
    started: boolean;
    stopped: boolean;
    toolCallId?: string;
    toolName?: string;
    toolArguments?: string;
    signature?: string;
  }>;
  currentBlockIndex: number;
  inputTokens: number;
  outputTokens: number;
  hasThinking: boolean;
  thinkingContent: string;
  thinkingBlockIndex: number;
  pendingToolCalls: Map<number, {
    id: string;
    name: string;
    arguments: string;
  }>;
}

/**
 * Lightweight proxy server that intercepts Claude API calls
 * and routes them to configured LLM providers
 */
export class ProxyServer {
  private server: http.Server | null = null;
  private config: CCRConfig;
  private host: string;
  private port: number;
  private log: (level: string, message: string, data?: unknown) => void;

  constructor(options: ProxyServerOptions) {
    this.config = options.config;
    this.host = options.host || '127.0.0.1';
    this.port = options.port || 3456;
    this.log = options.onLog || ((level, msg) => console.log(`[${level}] ${msg}`));
  }

  /**
   * Start the proxy server
   */
  async start(): Promise<{ host: string; port: number }> {
    if (this.server) {
      throw new Error('Server already running');
    }

    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => {
        this.handleRequest(req, res).catch((err) => {
          this.log('error', 'Request handler error', err);
          if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Internal server error' }));
          }
        });
      });

      this.server.on('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE') {
          // Port in use, try next port
          this.port++;
          this.log('info', `Port in use, trying ${this.port}`);
          this.server?.listen(this.port, this.host);
        } else {
          reject(err);
        }
      });

      this.server.listen(this.port, this.host, () => {
        this.log('info', `Proxy server listening on http://${this.host}:${this.port}`);
        resolve({ host: this.host, port: this.port });
      });
    });
  }

  /**
   * Stop the proxy server
   */
  async stop(): Promise<void> {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => {
          this.server = null;
          this.log('info', 'Proxy server stopped');
          resolve();
        });
      } else {
        resolve();
      }
    });
  }

  /**
   * Update server configuration
   */
  updateConfig(config: CCRConfig): void {
    this.config = config;
    this.log('info', 'Server configuration updated');
  }

  /**
   * Get current server address
   */
  getAddress(): { host: string; port: number } | null {
    if (!this.server) return null;
    return { host: this.host, port: this.port };
  }

  /**
   * Check if server is running
   */
  isRunning(): boolean {
    return this.server !== null && this.server.listening;
  }

  /**
   * Handle incoming HTTP request
   */
  private async handleRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): Promise<void> {
    const url = new URL(req.url || '/', `http://${this.host}:${this.port}`);

    // Enable CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Api-Key, Anthropic-Version');

    // Handle preflight
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // Route handling
    if (url.pathname === '/health' || url.pathname === '/') {
      return this.handleHealth(res);
    }

    if (url.pathname === '/v1/messages' && req.method === 'POST') {
      return this.handleMessages(req, res);
    }

    if (url.pathname === '/v1/messages/count_tokens' && req.method === 'POST') {
      return this.handleCountTokens(req, res);
    }

    // 404 for unknown routes
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  }

  /**
   * Health check endpoint
   */
  private handleHealth(res: http.ServerResponse): void {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: packageVersion
    }));
  }

  /**
   * Handle /v1/messages - main Claude API proxy
   */
  private async handleMessages(
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): Promise<void> {
    try {
      // Parse request body
      const body = await this.parseBody(req);

      if (!body.model) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Missing model in request body' }));
        return;
      }

      // Route to appropriate provider
      const route = this.routeRequest(body);

      if (!route) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'No provider configured for this model' }));
        return;
      }

      this.log('info', `Routing to ${route.provider.name}/${route.model} (${route.scenarioType})`);

      // Transform and forward request
      const transformedBody = this.transformRequest(body, route);
      const isStream = body.stream === true;
      const response = await this.forwardRequest(transformedBody, route.provider, isStream);

      // Handle streaming vs non-streaming response
      if (body.stream) {
        res.writeHead(response.status, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        });

        // Pipe the response stream
        await this.pipeStream(response, res, route);
      } else {
        const responseData = await response.json();
        const transformedResponse = this.transformResponse(responseData, route);

        res.writeHead(response.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(transformedResponse));
      }
    } catch (error) {
      this.log('error', 'Error handling /v1/messages', error);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: String(error) }));
      }
    }
  }

  /**
   * Handle token counting endpoint
   */
  private async handleCountTokens(
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): Promise<void> {
    try {
      const body = await this.parseBody(req);
      const tokenCount = this.estimateTokenCount(body);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ input_tokens: tokenCount }));
    } catch (error) {
      this.log('error', 'Error counting tokens', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: String(error) }));
    }
  }

  /**
   * Parse JSON body from request
   */
  private parseBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
      let data = '';
      req.on('data', (chunk) => (data += chunk));
      req.on('end', () => {
        try {
          resolve(JSON.parse(data || '{}'));
        } catch {
          reject(new Error('Invalid JSON body'));
        }
      });
      req.on('error', reject);
    });
  }

  /**
   * Route request to appropriate provider based on config
   */
  private routeRequest(body: Record<string, unknown>): RouteResult | null {
    const providers = this.config.Providers || [];
    const router = this.config.Router as Record<string, string> | undefined;
    const model = body.model as string;

    // Check if model already specifies provider (provider,model format)
    if (model.includes(',')) {
      const [providerName, ...modelParts] = model.split(',');
      const modelName = modelParts.join(',');
      const provider = providers.find(
        (p) => p.name.toLowerCase() === providerName.toLowerCase()
      );

      if (provider) {
        return { provider, model: modelName, scenarioType: 'default' };
      }
    }

    // Use router configuration to determine provider
    if (router) {
      // Check for thinking/extended thinking
      if (body.thinking && router.think) {
        return this.resolveRouterModel(router.think, providers, 'think');
      }

      // Check for background tasks (haiku models)
      if (model.includes('haiku') && router.background) {
        return this.resolveRouterModel(router.background, providers, 'background');
      }

      // Check for web search
      if (Array.isArray(body.tools) &&
          body.tools.some((t: Record<string, unknown>) =>
            (t.type as string)?.startsWith('web_search')
          ) && router.webSearch) {
        return this.resolveRouterModel(router.webSearch, providers, 'webSearch');
      }

      // Default routing
      if (router.default) {
        return this.resolveRouterModel(router.default, providers, 'default');
      }
    }

    // Fallback: find any provider with the model
    for (const provider of providers) {
      if (provider.models?.includes(model)) {
        return { provider, model, scenarioType: 'default' };
      }
    }

    return null;
  }

  /**
   * Resolve a router model string to provider and model
   */
  private resolveRouterModel(
    routerModel: string,
    providers: Provider[],
    scenarioType: RouteResult['scenarioType']
  ): RouteResult | null {
    const [providerName, ...modelParts] = routerModel.split(',');
    const model = modelParts.join(',');
    const provider = providers.find(
      (p) => p.name.toLowerCase() === providerName.toLowerCase()
    );

    if (provider) {
      return { provider, model, scenarioType };
    }
    return null;
  }

  /**
   * Transform Anthropic request to provider format (OpenAI-compatible)
   */
  private transformRequest(
    body: Record<string, unknown>,
    route: RouteResult
  ): Record<string, unknown> {
    const messages: Array<Record<string, unknown>> = [];

    // Handle system prompt
    if (body.system) {
      if (typeof body.system === 'string') {
        messages.push({ role: 'system', content: body.system });
      } else if (Array.isArray(body.system)) {
        const systemText = (body.system as Array<Record<string, unknown>>)
          .filter((s) => s.type === 'text')
          .map((s) => s.text)
          .join('\n');
        if (systemText) {
          messages.push({ role: 'system', content: systemText });
        }
      }
    }

    // Transform messages
    const anthropicMessages = body.messages as Array<Record<string, unknown>> || [];
    for (const msg of anthropicMessages) {
      const transformed = this.transformMessage(msg);
      if (transformed) {
        messages.push(...(Array.isArray(transformed) ? transformed : [transformed]));
      }
    }

    // Build OpenAI-compatible request
    const result: Record<string, unknown> = {
      model: route.model,
      messages,
      max_tokens: body.max_tokens,
      temperature: body.temperature,
      stream: body.stream,
    };

    // Handle tools
    if (body.tools && Array.isArray(body.tools)) {
      result.tools = this.transformTools(body.tools as Array<Record<string, unknown>>);
    }

    // Handle thinking/reasoning
    if (body.thinking) {
      const thinking = body.thinking as Record<string, unknown>;
      if (thinking.type === 'enabled') {
        // Some providers support reasoning_effort
        result.reasoning_effort = 'medium';
      }
    }

    return result;
  }

  /**
   * Transform a single message from Anthropic to OpenAI format
   */
  private transformMessage(
    msg: Record<string, unknown>
  ): Record<string, unknown> | Array<Record<string, unknown>> | null {
    const role = msg.role as string;
    const content = msg.content;

    if (typeof content === 'string') {
      return { role, content };
    }

    if (!Array.isArray(content)) {
      return { role, content: String(content) };
    }

    // Handle complex content arrays
    if (role === 'user') {
      const parts: Array<Record<string, unknown>> = [];
      const toolResults: Array<Record<string, unknown>> = [];

      for (const part of content as Array<Record<string, unknown>>) {
        if (part.type === 'text') {
          parts.push({ type: 'text', text: part.text });
        } else if (part.type === 'image' && part.source) {
          const source = part.source as Record<string, unknown>;
          parts.push({
            type: 'image_url',
            image_url: {
              url: source.type === 'base64'
                ? `data:${source.media_type};base64,${source.data}`
                : source.url,
            },
          });
        } else if (part.type === 'tool_result') {
          toolResults.push({
            role: 'tool',
            tool_call_id: part.tool_use_id,
            content: typeof part.content === 'string'
              ? part.content
              : JSON.stringify(part.content),
          });
        }
      }

      const result: Array<Record<string, unknown>> = [];
      if (toolResults.length > 0) {
        result.push(...toolResults);
      }
      if (parts.length > 0) {
        result.push({ role: 'user', content: parts });
      }
      return result.length > 0 ? result : null;
    }

    if (role === 'assistant') {
      const textParts = (content as Array<Record<string, unknown>>)
        .filter((c) => c.type === 'text')
        .map((c) => c.text)
        .join('');

      const toolCalls = (content as Array<Record<string, unknown>>)
        .filter((c) => c.type === 'tool_use')
        .map((c) => ({
          id: c.id,
          type: 'function',
          function: {
            name: c.name,
            arguments: JSON.stringify(c.input || {}),
          },
        }));

      const result: Record<string, unknown> = { role: 'assistant', content: textParts };
      if (toolCalls.length > 0) {
        result.tool_calls = toolCalls;
      }
      return result;
    }

    return { role, content: JSON.stringify(content) };
  }

  /**
   * Transform Anthropic tools to OpenAI format
   */
  private transformTools(
    tools: Array<Record<string, unknown>>
  ): Array<Record<string, unknown>> {
    return tools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.input_schema,
      },
    }));
  }

  /**
   * Forward request to the LLM provider
   */
  private async forwardRequest(
    body: Record<string, unknown>,
    provider: Provider,
    _isStream: boolean
  ): Promise<Response> {
    const url = new URL('/v1/chat/completions', provider.api_base_url);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${provider.api_key}`,
    };

    const response = await fetch(url.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    return response;
  }

  /**
   * Create initial streaming state
   */
  private createStreamingState(): StreamingState {
    return {
      messageId: `msg_${Date.now()}`,
      contentBlocks: [],
      currentBlockIndex: -1,
      inputTokens: 0,
      outputTokens: 0,
      hasThinking: false,
      thinkingContent: '',
      thinkingBlockIndex: -1,
      pendingToolCalls: new Map(),
    };
  }

  /**
   * Start a new content block in streaming
   */
  private startContentBlock(
    res: http.ServerResponse,
    state: StreamingState,
    blockType: ContentBlockType,
    options?: {
      id?: string;
      name?: string;
      toolUseId?: string;
      content?: unknown;
    }
  ): number {
    const index = state.contentBlocks.length;

    const block: StreamingState['contentBlocks'][0] = {
      type: blockType,
      index,
      started: true,
      stopped: false,
    };

    if ((blockType === 'tool_use' || blockType === 'server_tool_use') && options) {
      block.toolCallId = options.id;
      block.toolName = options.name;
      block.toolArguments = '';
      state.pendingToolCalls.set(index, {
        id: options.id || '',
        name: options.name || '',
        arguments: '',
      });
    }

    state.contentBlocks.push(block);
    state.currentBlockIndex = index;

    // Build content_block based on type
    let contentBlock: Record<string, unknown>;
    switch (blockType) {
      case 'text':
        contentBlock = { type: 'text', text: '' };
        break;
      case 'thinking':
        contentBlock = { type: 'thinking', thinking: '' };
        state.thinkingBlockIndex = index;
        break;
      case 'redacted_thinking':
        contentBlock = { type: 'redacted_thinking', data: '' };
        break;
      case 'tool_use':
        contentBlock = {
          type: 'tool_use',
          id: options?.id || '',
          name: options?.name || '',
          input: {},
        };
        break;
      case 'server_tool_use':
        contentBlock = {
          type: 'server_tool_use',
          id: options?.id || '',
          name: options?.name || '',
          input: {},
        };
        break;
      case 'web_search_tool_result':
        contentBlock = {
          type: 'web_search_tool_result',
          tool_use_id: options?.toolUseId || '',
          content: options?.content || [],
        };
        break;
      default:
        contentBlock = { type: blockType };
    }

    res.write(`event: content_block_start\ndata: ${JSON.stringify({
      type: 'content_block_start',
      index,
      content_block: contentBlock,
    })}\n\n`);

    return index;
  }

  /**
   * Stop a content block in streaming
   */
  private stopContentBlock(
    res: http.ServerResponse,
    state: StreamingState,
    index: number,
    options?: { signature?: string }
  ): void {
    const block = state.contentBlocks[index];
    if (!block || !block.started || block.stopped) return;

    // For tool_use blocks, validate JSON is complete
    if (block.type === 'tool_use' || block.type === 'server_tool_use') {
      const toolCall = state.pendingToolCalls.get(index);
      if (toolCall && toolCall.arguments) {
        try {
          // Validate the JSON is complete
          JSON.parse(toolCall.arguments);
        } catch {
          // JSON incomplete, close it
          toolCall.arguments += '}';
        }
      }
    }

    // For thinking blocks, send signature_delta before stopping
    if (block.type === 'thinking' && options?.signature) {
      block.signature = options.signature;
      res.write(`event: content_block_delta\ndata: ${JSON.stringify({
        type: 'content_block_delta',
        index,
        delta: { type: 'signature_delta', signature: options.signature },
      })}\n\n`);
    }

    block.stopped = true;
    res.write(`event: content_block_stop\ndata: ${JSON.stringify({
      type: 'content_block_stop',
      index,
    })}\n\n`);
  }

  /**
   * Send a ping event to keep connection alive
   */
  private sendPing(res: http.ServerResponse): void {
    res.write(`event: ping\ndata: ${JSON.stringify({ type: 'ping' })}\n\n`);
  }

  /**
   * Generate a placeholder signature for thinking blocks
   * Note: This is a placeholder - real signatures come from Anthropic's servers
   */
  private generateThinkingSignature(content: string): string {
    // Generate a base64-encoded placeholder signature
    // In real Anthropic responses, this is a cryptographic signature
    const hash = Buffer.from(
      `thinking_${content.length}_${Date.now()}`
    ).toString('base64');
    return `EqQBCgIYAh${hash.slice(0, 40)}`;
  }

  /**
   * Pipe streaming response, transforming OpenAI SSE to Anthropic format
   * Supports tool calls, thinking blocks, and multi-content blocks
   */
  private async pipeStream(
    response: Response,
    res: http.ServerResponse,
    route: RouteResult
  ): Promise<void> {
    if (!response.body) {
      res.end();
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const state = this.createStreamingState();
    let textBlockIndex = -1;
    let hasStartedText = false;

    // Send message_start event
    const startEvent = {
      type: 'message_start',
      message: {
        id: state.messageId,
        type: 'message',
        role: 'assistant',
        content: [],
        model: route.model,
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 0, output_tokens: 0 },
      },
    };
    res.write(`event: message_start\ndata: ${JSON.stringify(startEvent)}\n\n`);

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6).trim();
          if (data === '[DONE]') continue;

          try {
            const chunk = JSON.parse(data);
            const choice = chunk.choices?.[0];
            const delta = choice?.delta;

            // Handle reasoning_content (thinking blocks) - OpenAI o1/DeepSeek style
            if (delta?.reasoning_content) {
              if (!state.hasThinking) {
                state.hasThinking = true;
                this.startContentBlock(res, state, 'thinking');
              }
              state.thinkingContent += delta.reasoning_content;

              // Send thinking delta
              res.write(`event: content_block_delta\ndata: ${JSON.stringify({
                type: 'content_block_delta',
                index: state.currentBlockIndex,
                delta: { type: 'thinking_delta', thinking: delta.reasoning_content },
              })}\n\n`);
            }

            // Handle regular text content
            if (delta?.content) {
              // If we had thinking content, close that block first
              if (state.hasThinking && state.currentBlockIndex >= 0 &&
                  state.contentBlocks[state.currentBlockIndex]?.type === 'thinking') {
                this.stopContentBlock(res, state, state.currentBlockIndex);
              }

              // Start text block if not started
              if (!hasStartedText) {
                textBlockIndex = this.startContentBlock(res, state, 'text');
                hasStartedText = true;
              }

              // Send text delta
              res.write(`event: content_block_delta\ndata: ${JSON.stringify({
                type: 'content_block_delta',
                index: textBlockIndex,
                delta: { type: 'text_delta', text: delta.content },
              })}\n\n`);
            }

            // Handle tool calls
            if (delta?.tool_calls && Array.isArray(delta.tool_calls)) {
              for (const toolCall of delta.tool_calls as Array<Record<string, unknown>>) {
                const toolIndex = toolCall.index as number;
                const fn = toolCall.function as Record<string, unknown> | undefined;

                // Check if this is a new tool call or continuation
                let blockIndex = -1;
                for (const [idx, tc] of state.pendingToolCalls.entries()) {
                  if (tc.id === toolCall.id ||
                      (toolCall.id === undefined && idx === state.contentBlocks.length - 1 - (hasStartedText ? 1 : 0) + toolIndex)) {
                    blockIndex = idx;
                    break;
                  }
                }

                if (blockIndex === -1 && (toolCall.id || fn?.name)) {
                  // Close text block if open and this is first tool
                  if (hasStartedText && state.pendingToolCalls.size === 0) {
                    this.stopContentBlock(res, state, textBlockIndex);
                  }

                  // New tool call - start a new block
                  const toolId = toolCall.id as string || `toolu_${Date.now()}_${toolIndex}`;
                  const toolName = fn?.name as string || 'unknown';
                  blockIndex = this.startContentBlock(res, state, 'tool_use', {
                    id: toolId,
                    name: toolName,
                  });
                }

                // Accumulate arguments
                if (fn?.arguments && blockIndex >= 0) {
                  const pendingTool = state.pendingToolCalls.get(blockIndex);
                  if (pendingTool) {
                    pendingTool.arguments += fn.arguments as string;

                    // Send input_json_delta
                    res.write(`event: content_block_delta\ndata: ${JSON.stringify({
                      type: 'content_block_delta',
                      index: blockIndex,
                      delta: {
                        type: 'input_json_delta',
                        partial_json: fn.arguments as string,
                      },
                    })}\n\n`);
                  }
                }
              }
            }

            // Track usage if provided
            if (chunk.usage) {
              state.inputTokens = chunk.usage.prompt_tokens || state.inputTokens;
              state.outputTokens = chunk.usage.completion_tokens || state.outputTokens;
            }

            // Handle finish
            if (choice?.finish_reason) {
              // Close all open content blocks
              for (let i = 0; i < state.contentBlocks.length; i++) {
                const block = state.contentBlocks[i];
                if (block.started && !block.stopped) {
                  // For thinking blocks, generate a placeholder signature
                  if (block.type === 'thinking') {
                    this.stopContentBlock(res, state, i, {
                      signature: this.generateThinkingSignature(state.thinkingContent),
                    });
                  } else {
                    this.stopContentBlock(res, state, i);
                  }
                }
              }

              // If no blocks were created, create an empty text block
              if (state.contentBlocks.length === 0) {
                this.startContentBlock(res, state, 'text');
                this.stopContentBlock(res, state, 0);
              }

              // Send message_delta with stop reason
              res.write(`event: message_delta\ndata: ${JSON.stringify({
                type: 'message_delta',
                delta: {
                  stop_reason: this.mapStopReason(choice.finish_reason),
                  stop_sequence: null,
                },
                usage: { output_tokens: state.outputTokens },
              })}\n\n`);

              // Send message_stop
              res.write(`event: message_stop\ndata: ${JSON.stringify({
                type: 'message_stop',
              })}\n\n`);
            }
          } catch {
            // Skip invalid JSON
          }
        }
      }
    } finally {
      reader.releaseLock();
      res.end();
    }
  }

  /**
   * Map OpenAI finish_reason to Anthropic stop_reason
   */
  private mapStopReason(finishReason: string): string {
    const mapping: Record<string, string> = {
      'stop': 'end_turn',
      'length': 'max_tokens',
      'tool_calls': 'tool_use',
      'content_filter': 'end_turn',
    };
    return mapping[finishReason] || 'end_turn';
  }

  /**
   * Transform OpenAI response to Anthropic format
   * Handles text, tool calls, and reasoning/thinking content
   */
  private transformResponse(
    response: Record<string, unknown>,
    route: RouteResult
  ): Record<string, unknown> {
    const choice = (response.choices as Array<Record<string, unknown>>)?.[0];
    const message = choice?.message as Record<string, unknown> | undefined;
    const usage = response.usage as Record<string, unknown> | undefined;

    const content: Array<Record<string, unknown>> = [];

    // Handle reasoning/thinking content (OpenAI o1/DeepSeek style)
    if (message?.reasoning_content) {
      const thinkingContent = message.reasoning_content as string;
      content.push({
        type: 'thinking',
        thinking: thinkingContent,
        signature: this.generateThinkingSignature(thinkingContent),
      });
    }

    // Handle text content
    if (message?.content) {
      content.push({ type: 'text', text: message.content });
    }

    // Handle tool calls
    if (message?.tool_calls && Array.isArray(message.tool_calls)) {
      for (const toolCall of message.tool_calls as Array<Record<string, unknown>>) {
        const fn = toolCall.function as Record<string, unknown>;
        let input = {};
        if (fn?.arguments) {
          try {
            input = JSON.parse(fn.arguments as string);
          } catch {
            // If JSON parsing fails, use empty object
            this.log('warn', `Failed to parse tool arguments: ${fn.arguments}`);
          }
        }
        content.push({
          type: 'tool_use',
          id: toolCall.id || `toolu_${Date.now()}`,
          name: fn?.name,
          input,
        });
      }
    }

    return {
      id: `msg_${Date.now()}`,
      type: 'message',
      role: 'assistant',
      content,
      model: route.model,
      stop_reason: this.mapStopReason(choice?.finish_reason as string || 'stop'),
      stop_sequence: null,
      usage: {
        input_tokens: usage?.prompt_tokens || 0,
        output_tokens: usage?.completion_tokens || 0,
      },
    };
  }

  /**
   * Simple token count estimation (rough approximation)
   */
  private estimateTokenCount(body: Record<string, unknown>): number {
    const text = JSON.stringify(body);
    // Rough estimate: ~4 characters per token
    return Math.ceil(text.length / 4);
  }
}
