// Dynamic port allocation utility
import * as net from 'net';

/**
 * Find an available port in the specified range
 * @param startPort Starting port to try
 * @param endPort Maximum port to try
 * @returns Available port number
 */
export async function findAvailablePort(
  startPort: number = 49152,
  endPort: number = 65535
): Promise<number> {
  for (let port = startPort; port <= endPort; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found in range ${startPort}-${endPort}`);
}

/**
 * Check if a specific port is available
 * @param port Port number to check
 * @returns true if port is available
 */
export function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();

    server.once('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        resolve(false);
      } else {
        // Other errors, assume port is unavailable
        resolve(false);
      }
    });

    server.once('listening', () => {
      server.close();
      resolve(true);
    });

    server.listen(port, '127.0.0.1');
  });
}

/**
 * Generate a deterministic port from a workspace path
 * This ensures the same workspace gets the same port on restart
 * @param workspacePath Path to the workspace
 * @param basePort Base port to start from (default: ephemeral range start)
 * @returns A port number derived from the workspace path
 */
export function getWorkspacePort(workspacePath: string, basePort: number = 49152): number {
  // Simple hash function for string
  let hash = 0;
  for (let i = 0; i < workspacePath.length; i++) {
    const char = workspacePath.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }

  // Map to port range 49152-65535 (16384 ports in ephemeral range)
  const portRange = 65535 - basePort;
  const offset = Math.abs(hash) % portRange;

  return basePort + offset;
}

/**
 * Find available port starting from workspace-derived port
 * @param workspacePath Path to the workspace
 * @returns Available port number
 */
export async function findWorkspacePort(workspacePath: string): Promise<number> {
  const preferredPort = getWorkspacePort(workspacePath);

  // Try preferred port first
  if (await isPortAvailable(preferredPort)) {
    return preferredPort;
  }

  // Otherwise find next available
  return findAvailablePort(preferredPort + 1);
}
