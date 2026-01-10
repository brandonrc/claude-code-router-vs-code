// SSE Parser Transform - Parses Server-Sent Events text stream into event objects
// Uses Web Streams API for compatibility across environments

import type { SSEEvent } from '../types';

/**
 * SSEParserTransform converts an SSE text stream into parsed event objects.
 *
 * SSE format:
 * ```
 * event: message
 * id: 123
 * data: {"content": "hello"}
 *
 * event: done
 * data: [DONE]
 * ```
 *
 * Each blank line marks the end of an event.
 */
export class SSEParserTransform extends TransformStream<string, SSEEvent> {
  private buffer = '';
  private currentEvent: SSEEvent = {};

  constructor() {
    // Store reference for use in callbacks - initialized after super()
    // eslint-disable-next-line @typescript-eslint/no-this-alias, prefer-const
    let instance: SSEParserTransform;

    super({
      start: () => {
        // Instance will be assigned after super() completes
      },
      transform: (chunk: string, controller) => {
        instance.handleChunk(chunk, controller);
      },
      flush: (controller) => {
        instance.handleFlush(controller);
      },
    });

    // Now 'this' is available after super() completes
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    instance = this;
  }

  /**
   * Process incoming chunk of SSE text
   */
  private handleChunk(chunk: string, controller: TransformStreamDefaultController<SSEEvent>): void {
    this.buffer += chunk;
    const lines = this.buffer.split('\n');

    // Keep last line (may be incomplete)
    this.buffer = lines.pop() || '';

    for (const line of lines) {
      const event = this.processLine(line);
      if (event) {
        controller.enqueue(event);
      }
    }
  }

  /**
   * Handle stream flush - process any remaining buffer content
   */
  private handleFlush(controller: TransformStreamDefaultController<SSEEvent>): void {
    // Process remaining content in buffer
    if (this.buffer.trim()) {
      const events: SSEEvent[] = [];
      this.processLine(this.buffer.trim(), events);
      events.forEach((event) => controller.enqueue(event));
    }

    // Push last event (if any)
    if (Object.keys(this.currentEvent).length > 0) {
      controller.enqueue(this.currentEvent);
    }
  }

  /**
   * Process a single line of SSE text
   * @param line The line to process
   * @param events Optional array to collect events during flush
   * @returns Completed event if a blank line is encountered, null otherwise
   */
  private processLine(line: string, events?: SSEEvent[]): SSEEvent | null {
    // Empty line marks end of event
    if (!line.trim()) {
      if (Object.keys(this.currentEvent).length > 0) {
        const event = { ...this.currentEvent };
        this.currentEvent = {};
        if (events) {
          events.push(event);
          return null;
        }
        return event;
      }
      return null;
    }

    // Parse SSE field
    if (line.startsWith('event:')) {
      this.currentEvent.event = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      const data = line.slice(5).trim();
      if (data === '[DONE]') {
        this.currentEvent.data = { type: 'done' };
      } else {
        try {
          this.currentEvent.data = JSON.parse(data);
        } catch {
          this.currentEvent.data = { raw: data, error: 'JSON parse failed' };
        }
      }
    } else if (line.startsWith('id:')) {
      this.currentEvent.id = line.slice(3).trim();
    } else if (line.startsWith('retry:')) {
      this.currentEvent.retry = parseInt(line.slice(6).trim(), 10);
    }
    // Lines starting with ':' are comments and ignored

    return null;
  }
}

/**
 * Create a new SSE parser transform stream
 * @returns A TransformStream that parses SSE text into events
 */
export function createSSEParser(): TransformStream<string, SSEEvent> {
  return new SSEParserTransform();
}
