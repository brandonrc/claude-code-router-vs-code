import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AgentsManager } from '../../../src/core/agent/AgentsManager';
import type { IAgent, ITool, LLMRequest, CCRConfig } from '../../../src/core/types';

// Mock agent factory
function createMockAgent(name: string, toolNames: string[] = []): IAgent {
  const tools = new Map<string, ITool>();

  for (const toolName of toolNames) {
    tools.set(toolName, {
      name: toolName,
      description: `Mock tool: ${toolName}`,
      input_schema: { type: 'object', properties: {} },
      handler: vi.fn().mockResolvedValue('mock result'),
    });
  }

  return {
    name,
    tools,
    shouldHandle: vi.fn().mockReturnValue(false),
    reqHandler: vi.fn(),
  };
}

describe('AgentsManager', () => {
  let manager: AgentsManager;

  beforeEach(() => {
    manager = new AgentsManager();
  });

  describe('registerAgent', () => {
    it('should register an agent', () => {
      const agent = createMockAgent('test-agent');
      manager.registerAgent(agent);

      expect(manager.hasAgent('test-agent')).toBe(true);
      expect(manager.size).toBe(1);
    });

    it('should overwrite existing agent with same name', () => {
      const agent1 = createMockAgent('test-agent', ['tool1']);
      const agent2 = createMockAgent('test-agent', ['tool2']);

      manager.registerAgent(agent1);
      manager.registerAgent(agent2);

      expect(manager.size).toBe(1);
      const tools = manager.getAllTools();
      expect(tools).toHaveLength(1);
      expect(tools[0].name).toBe('tool2');
    });
  });

  describe('unregisterAgent', () => {
    it('should remove a registered agent', () => {
      const agent = createMockAgent('test-agent');
      manager.registerAgent(agent);

      const result = manager.unregisterAgent('test-agent');

      expect(result).toBe(true);
      expect(manager.hasAgent('test-agent')).toBe(false);
      expect(manager.size).toBe(0);
    });

    it('should return false when unregistering non-existent agent', () => {
      const result = manager.unregisterAgent('non-existent');

      expect(result).toBe(false);
    });
  });

  describe('getAgent', () => {
    it('should return registered agent by name', () => {
      const agent = createMockAgent('test-agent');
      manager.registerAgent(agent);

      const retrieved = manager.getAgent('test-agent');

      expect(retrieved).toBe(agent);
    });

    it('should return undefined for non-existent agent', () => {
      const retrieved = manager.getAgent('non-existent');

      expect(retrieved).toBeUndefined();
    });
  });

  describe('getAllAgents', () => {
    it('should return empty array when no agents registered', () => {
      const agents = manager.getAllAgents();

      expect(agents).toEqual([]);
    });

    it('should return all registered agents', () => {
      const agent1 = createMockAgent('agent1');
      const agent2 = createMockAgent('agent2');
      const agent3 = createMockAgent('agent3');

      manager.registerAgent(agent1);
      manager.registerAgent(agent2);
      manager.registerAgent(agent3);

      const agents = manager.getAllAgents();

      expect(agents).toHaveLength(3);
      expect(agents).toContain(agent1);
      expect(agents).toContain(agent2);
      expect(agents).toContain(agent3);
    });
  });

  describe('getAllTools', () => {
    it('should return empty array when no agents registered', () => {
      const tools = manager.getAllTools();

      expect(tools).toEqual([]);
    });

    it('should return all tools from all agents', () => {
      const agent1 = createMockAgent('agent1', ['tool1', 'tool2']);
      const agent2 = createMockAgent('agent2', ['tool3']);

      manager.registerAgent(agent1);
      manager.registerAgent(agent2);

      const tools = manager.getAllTools();

      expect(tools).toHaveLength(3);
      expect(tools.map((t) => t.name).sort()).toEqual(['tool1', 'tool2', 'tool3']);
    });
  });

  describe('getTool', () => {
    it('should find tool by name across all agents', () => {
      const agent1 = createMockAgent('agent1', ['tool1']);
      const agent2 = createMockAgent('agent2', ['tool2']);

      manager.registerAgent(agent1);
      manager.registerAgent(agent2);

      const tool = manager.getTool('tool2');

      expect(tool).toBeDefined();
      expect(tool?.name).toBe('tool2');
    });

    it('should return undefined for non-existent tool', () => {
      const agent = createMockAgent('agent', ['tool1']);
      manager.registerAgent(agent);

      const tool = manager.getTool('non-existent');

      expect(tool).toBeUndefined();
    });
  });

  describe('getAgentByToolName', () => {
    it('should find agent that owns a tool', () => {
      const agent1 = createMockAgent('agent1', ['tool1']);
      const agent2 = createMockAgent('agent2', ['tool2', 'tool3']);

      manager.registerAgent(agent1);
      manager.registerAgent(agent2);

      const agent = manager.getAgentByToolName('tool3');

      expect(agent).toBe(agent2);
    });

    it('should return undefined when tool not found', () => {
      const agent = createMockAgent('agent', ['tool1']);
      manager.registerAgent(agent);

      const found = manager.getAgentByToolName('non-existent');

      expect(found).toBeUndefined();
    });
  });

  describe('hasAgent', () => {
    it('should return true for registered agent', () => {
      manager.registerAgent(createMockAgent('test'));

      expect(manager.hasAgent('test')).toBe(true);
    });

    it('should return false for non-registered agent', () => {
      expect(manager.hasAgent('test')).toBe(false);
    });
  });

  describe('size', () => {
    it('should return correct count of agents', () => {
      expect(manager.size).toBe(0);

      manager.registerAgent(createMockAgent('a1'));
      expect(manager.size).toBe(1);

      manager.registerAgent(createMockAgent('a2'));
      expect(manager.size).toBe(2);

      manager.unregisterAgent('a1');
      expect(manager.size).toBe(1);
    });
  });

  describe('clear', () => {
    it('should remove all registered agents', () => {
      manager.registerAgent(createMockAgent('a1'));
      manager.registerAgent(createMockAgent('a2'));
      manager.registerAgent(createMockAgent('a3'));

      manager.clear();

      expect(manager.size).toBe(0);
      expect(manager.getAllAgents()).toEqual([]);
    });
  });
});
