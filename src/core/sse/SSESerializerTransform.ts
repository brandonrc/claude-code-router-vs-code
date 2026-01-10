// SSE Serializer Transform - Serializes event objects into SSE text stream
// Uses Web Streams API for compatibility across environments

import type { SSEEvent } from '../types';

/**
 * SSESerializerTransform converts parsed event objects back into SSE text format.
 *
 * Input event object:
 * ```javascript
 * {
 *   event: 'message',
 *   id: '123',
 *   data: { content: 'hello' }
 * }
 * ```
 *
 * Output SSE text:
 * ```
 * event: message
 * id: 123
 * data: {"content":"hello"}
 *
 * ```
 */
export class SSESerializerTransform extends TransformStream<SSEEvent, string> {
  constructor() {
    super({
      transform: (event: SSEEvent, controller) => {
        const output = serializeSSEEvent(event);
        controller.enqueue(output);
      },
    });
  }
}

/**
 * Serialize a single SSE event to text format
 * @param event The event object to serialize
 * @returns SSE formatted string
 */
export function serializeSSEEvent(event: SSEEvent): string {
  let output = '';

  if (event.event) {
    output += `event: ${event.event}\n`;
  }
  if (event.id) {
    output += `id: ${event.id}\n`;
  }
  if (event.retry !== undefined) {
    output += `retry: ${event.retry}\n`;
  }
  if (event.data !== undefined) {
    if (event.data?.type === 'done') {
      output += 'data: [DONE]\n';
    } else {
      output += `data: ${JSON.stringify(event.data)}\n`;
    }
  }

  // End with blank line to mark event boundary
  output += '\n';

  return output;
}

/**
 * Create a new SSE serializer transform stream
 * @returns A TransformStream that serializes events to SSE text
 */
export function createSSESerializer(): TransformStream<SSEEvent, string> {
  return new SSESerializerTransform();
}
