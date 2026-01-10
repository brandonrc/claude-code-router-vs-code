import { describe, it, expect } from 'vitest';
import {
  SSESerializerTransform,
  createSSESerializer,
  serializeSSEEvent,
} from '../../../src/core/sse/SSESerializerTransform';
import type { SSEEvent } from '../../../src/core/types';

// Helper function to collect stream output
async function collectStream<T>(stream: ReadableStream<T>): Promise<T[]> {
  const reader = stream.getReader();
  const results: T[] = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    results.push(value);
  }

  return results;
}

// Helper to create a readable stream from events
function createEventStream(events: SSEEvent[]): ReadableStream<SSEEvent> {
  let index = 0;
  return new ReadableStream<SSEEvent>({
    pull(controller) {
      if (index < events.length) {
        controller.enqueue(events[index++]);
      } else {
        controller.close();
      }
    },
  });
}

describe('serializeSSEEvent', () => {
  it('should serialize event with data only', () => {
    const event: SSEEvent = {
      data: { message: 'hello' },
    };

    const result = serializeSSEEvent(event);

    expect(result).toBe('data: {"message":"hello"}\n\n');
  });

  it('should serialize event with event type', () => {
    const event: SSEEvent = {
      event: 'message',
      data: { content: 'test' },
    };

    const result = serializeSSEEvent(event);

    expect(result).toBe('event: message\ndata: {"content":"test"}\n\n');
  });

  it('should serialize event with id', () => {
    const event: SSEEvent = {
      id: '12345',
      data: { value: 42 },
    };

    const result = serializeSSEEvent(event);

    expect(result).toBe('id: 12345\ndata: {"value":42}\n\n');
  });

  it('should serialize event with retry', () => {
    const event: SSEEvent = {
      retry: 5000,
      data: {},
    };

    const result = serializeSSEEvent(event);

    expect(result).toBe('retry: 5000\ndata: {}\n\n');
  });

  it('should serialize complete event with all fields', () => {
    const event: SSEEvent = {
      event: 'update',
      id: 'evt-1',
      retry: 1000,
      data: { status: 'ok' },
    };

    const result = serializeSSEEvent(event);

    expect(result).toBe('event: update\nid: evt-1\nretry: 1000\ndata: {"status":"ok"}\n\n');
  });

  it('should serialize [DONE] marker', () => {
    const event: SSEEvent = {
      data: { type: 'done' },
    };

    const result = serializeSSEEvent(event);

    expect(result).toBe('data: [DONE]\n\n');
  });

  it('should serialize event with no data', () => {
    const event: SSEEvent = {
      event: 'ping',
    };

    const result = serializeSSEEvent(event);

    expect(result).toBe('event: ping\n\n');
  });

  it('should handle complex nested data', () => {
    const event: SSEEvent = {
      data: {
        type: 'content_block_delta',
        delta: {
          type: 'text_delta',
          text: 'Hello, world!',
        },
        index: 0,
      },
    };

    const result = serializeSSEEvent(event);

    expect(result).toBe(
      'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hello, world!"},"index":0}\n\n'
    );
  });

  it('should handle data with special characters', () => {
    const event: SSEEvent = {
      data: { text: 'Line 1\nLine 2\tTabbed' },
    };

    const result = serializeSSEEvent(event);

    expect(result).toBe('data: {"text":"Line 1\\nLine 2\\tTabbed"}\n\n');
  });
});

describe('SSESerializerTransform', () => {
  it('should serialize a single event', async () => {
    const events: SSEEvent[] = [{ data: { message: 'hello' } }];
    const source = createEventStream(events);
    const serialized = source.pipeThrough(new SSESerializerTransform());

    const output = await collectStream(serialized);

    expect(output).toHaveLength(1);
    expect(output[0]).toBe('data: {"message":"hello"}\n\n');
  });

  it('should serialize multiple events', async () => {
    const events: SSEEvent[] = [
      { event: 'start', data: { type: 'start' } },
      { data: { progress: 50 } },
      { event: 'end', data: { type: 'end' } },
    ];
    const source = createEventStream(events);
    const serialized = source.pipeThrough(new SSESerializerTransform());

    const output = await collectStream(serialized);

    expect(output).toHaveLength(3);
    expect(output[0]).toBe('event: start\ndata: {"type":"start"}\n\n');
    expect(output[1]).toBe('data: {"progress":50}\n\n');
    expect(output[2]).toBe('event: end\ndata: {"type":"end"}\n\n');
  });

  it('should serialize events with varying fields', async () => {
    const events: SSEEvent[] = [
      { id: '1', data: { n: 1 } },
      { event: 'update', id: '2', data: { n: 2 } },
      { retry: 3000, data: { n: 3 } },
    ];
    const source = createEventStream(events);
    const serialized = source.pipeThrough(new SSESerializerTransform());

    const output = await collectStream(serialized);

    expect(output).toHaveLength(3);
    expect(output[0]).toBe('id: 1\ndata: {"n":1}\n\n');
    expect(output[1]).toBe('event: update\nid: 2\ndata: {"n":2}\n\n');
    expect(output[2]).toBe('retry: 3000\ndata: {"n":3}\n\n');
  });

  it('should handle empty stream', async () => {
    const events: SSEEvent[] = [];
    const source = createEventStream(events);
    const serialized = source.pipeThrough(new SSESerializerTransform());

    const output = await collectStream(serialized);

    expect(output).toHaveLength(0);
  });
});

describe('createSSESerializer factory', () => {
  it('should create a working serializer transform', async () => {
    const events: SSEEvent[] = [
      { event: 'test', data: { created: true } },
    ];
    const source = createEventStream(events);
    const serialized = source.pipeThrough(createSSESerializer());

    const output = await collectStream(serialized);

    expect(output).toHaveLength(1);
    expect(output[0]).toBe('event: test\ndata: {"created":true}\n\n');
  });
});

describe('roundtrip', () => {
  it('should preserve data through parse -> serialize cycle', async () => {
    // Import parser for roundtrip test
    const { SSEParserTransform } = await import('../../../src/core/sse/SSEParserTransform');

    const originalEvents: SSEEvent[] = [
      { event: 'message', id: '1', data: { text: 'hello' } },
      { event: 'delta', id: '2', data: { content: 'world' } },
      { data: { type: 'done' } },
    ];

    // Serialize events
    const serializedSource = createEventStream(originalEvents);
    const serializedStream = serializedSource.pipeThrough(new SSESerializerTransform());
    const serialized = await collectStream(serializedStream);
    const sseText = serialized.join('');

    // Parse back
    const textSource = new ReadableStream<string>({
      start(controller) {
        controller.enqueue(sseText);
        controller.close();
      },
    });
    const parsed = textSource.pipeThrough(new SSEParserTransform());
    const parsedEvents = await collectStream(parsed);

    expect(parsedEvents).toHaveLength(3);
    expect(parsedEvents[0]).toEqual(originalEvents[0]);
    expect(parsedEvents[1]).toEqual(originalEvents[1]);
    expect(parsedEvents[2]).toEqual(originalEvents[2]);
  });
});
