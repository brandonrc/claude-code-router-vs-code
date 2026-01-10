// Agent module exports

// Types
export type {
  ITool,
  IAgent,
  IAgentsManager,
  ToolContext,
  JSONSchema,
  LLMRequest,
  CCRConfig,
} from './types';

// AgentsManager
export { AgentsManager, agentsManager } from './AgentsManager';

// ImageAgent
export { ImageAgent, imageAgent } from './ImageAgent';
export type { ImageAgentConfig } from './ImageAgent';

// ImageCache
export { ImageCache, imageCache } from './ImageCache';
