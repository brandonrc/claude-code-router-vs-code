// AgentsManager - Manages agent registration and retrieval
// Adapted from CCR server for VS Code extension

import type { IAgent, IAgentsManager, ITool } from '../types';

/**
 * AgentsManager handles registration and retrieval of agents.
 * Agents are pluggable feature modules that can:
 * - Detect whether to handle a request (shouldHandle)
 * - Modify requests before sending (reqHandler)
 * - Provide custom tools (tools)
 */
export class AgentsManager implements IAgentsManager {
  private agents: Map<string, IAgent> = new Map();

  /**
   * Register an agent
   * @param agent The agent instance to register
   */
  registerAgent(agent: IAgent): void {
    this.agents.set(agent.name, agent);
  }

  /**
   * Unregister an agent by name
   * @param name Agent name to unregister
   * @returns true if agent was found and removed
   */
  unregisterAgent(name: string): boolean {
    return this.agents.delete(name);
  }

  /**
   * Find agent by name
   * @param name Agent name
   * @returns Found agent instance, undefined if not found
   */
  getAgent(name: string): IAgent | undefined {
    return this.agents.get(name);
  }

  /**
   * Get all registered agents
   * @returns Array of all agent instances
   */
  getAllAgents(): IAgent[] {
    return Array.from(this.agents.values());
  }

  /**
   * Get all agent tools
   * @returns Array of tools from all registered agents
   */
  getAllTools(): ITool[] {
    const allTools: ITool[] = [];
    for (const agent of this.agents.values()) {
      allTools.push(...agent.tools.values());
    }
    return allTools;
  }

  /**
   * Get tool by name across all agents
   * @param toolName The name of the tool to find
   * @returns The tool if found, undefined otherwise
   */
  getTool(toolName: string): ITool | undefined {
    for (const agent of this.agents.values()) {
      const tool = agent.tools.get(toolName);
      if (tool) {
        return tool;
      }
    }
    return undefined;
  }

  /**
   * Find the agent that owns a specific tool
   * @param toolName The name of the tool
   * @returns The agent that owns the tool, undefined if not found
   */
  getAgentByToolName(toolName: string): IAgent | undefined {
    for (const agent of this.agents.values()) {
      if (agent.tools.has(toolName)) {
        return agent;
      }
    }
    return undefined;
  }

  /**
   * Check if an agent is registered
   * @param name Agent name
   * @returns true if agent is registered
   */
  hasAgent(name: string): boolean {
    return this.agents.has(name);
  }

  /**
   * Get the number of registered agents
   * @returns Number of registered agents
   */
  get size(): number {
    return this.agents.size;
  }

  /**
   * Clear all registered agents
   */
  clear(): void {
    this.agents.clear();
  }
}

// Default singleton instance
export const agentsManager = new AgentsManager();
