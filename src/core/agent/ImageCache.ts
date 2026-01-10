// ImageCache - LRU cache for storing images during request processing
// Adapted from CCR server for VS Code extension

interface ImageCacheEntry {
  source: any;
  timestamp: number;
}

interface LRUOptions {
  maxSize: number;
  ttl: number;
}

/**
 * Simple LRU cache implementation for image storage.
 * Uses a Map with manual eviction based on size and TTL.
 */
export class ImageCache {
  private cache: Map<string, ImageCacheEntry> = new Map();
  private maxSize: number;
  private ttl: number;

  constructor(options: Partial<LRUOptions> = {}) {
    this.maxSize = options.maxSize ?? 100;
    this.ttl = options.ttl ?? 5 * 60 * 1000; // 5 minutes default
  }

  /**
   * Store an image in the cache
   * @param id Unique identifier for the image
   * @param source Image source data
   */
  storeImage(id: string, source: any): void {
    if (this.hasImage(id)) {
      return;
    }

    // Evict oldest entries if at capacity
    if (this.cache.size >= this.maxSize) {
      this.evictOldest();
    }

    this.cache.set(id, {
      source,
      timestamp: Date.now(),
    });
  }

  /**
   * Retrieve an image from the cache
   * @param id Image identifier
   * @returns Image source data or null if not found/expired
   */
  getImage(id: string): any | null {
    const entry = this.cache.get(id);
    if (!entry) {
      return null;
    }

    // Check TTL
    if (Date.now() - entry.timestamp > this.ttl) {
      this.cache.delete(id);
      return null;
    }

    return entry.source;
  }

  /**
   * Check if an image exists in the cache
   * @param id Image identifier
   * @returns true if image exists and is not expired
   */
  hasImage(id: string): boolean {
    const entry = this.cache.get(id);
    if (!entry) {
      return false;
    }

    // Check TTL
    if (Date.now() - entry.timestamp > this.ttl) {
      this.cache.delete(id);
      return false;
    }

    return true;
  }

  /**
   * Clear all entries from the cache
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Get the current number of entries in the cache
   * @returns Number of cached entries
   */
  size(): number {
    return this.cache.size;
  }

  /**
   * Remove expired entries from the cache
   */
  pruneExpired(): void {
    const now = Date.now();
    for (const [id, entry] of this.cache.entries()) {
      if (now - entry.timestamp > this.ttl) {
        this.cache.delete(id);
      }
    }
  }

  /**
   * Evict the oldest entry from the cache
   */
  private evictOldest(): void {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;

    for (const [id, entry] of this.cache.entries()) {
      if (entry.timestamp < oldestTime) {
        oldestTime = entry.timestamp;
        oldestKey = id;
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey);
    }
  }
}

// Default singleton instance
export const imageCache = new ImageCache();
