import { describe, it, expect, beforeEach } from 'vitest';
import { SSEParserTransform, createSSEParser } from '../../../src/core/sse/SSEParserTransform';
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

// Helper to create a readable stream from strings
function createReadableStream(chunks: string[]): ReadableStream<string> {
  let index = 0;
  return new ReadableStream<string>({
    pull(controller) {
      if (index < chunks.length) {
        controller.enqueue(chunks[index++]);
      } else {
        controller.close();
      }
    },
  });
}

describe('SSEParserTransform', () => {
  describe('basic parsing', () => {
    it('should parse a simple event with data', async () => {
      const input = ['data: {"message":"hello"}\n', '\n'];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(new SSEParserTransform());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(1);
      expect(events[0].data).toEqual({ message: 'hello' });
    });

    it('should parse event with event type', async () => {
      const input = ['event: message\n', 'data: {"content":"test"}\n', '\n'];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(new SSEParserTransform());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(1);
      expect(events[0].event).toBe('message');
      expect(events[0].data).toEqual({ content: 'test' });
    });

    it('should parse event with id', async () => {
      const input = ['id: 12345\n', 'data: {"value":42}\n', '\n'];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(new SSEParserTransform());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(1);
      expect(events[0].id).toBe('12345');
      expect(events[0].data).toEqual({ value: 42 });
    });

    it('should parse event with retry', async () => {
      const input = ['retry: 5000\n', 'data: {}\n', '\n'];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(new SSEParserTransform());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(1);
      expect(events[0].retry).toBe(5000);
    });

    it('should parse complete event with all fields', async () => {
      const input = ['event: update\n', 'id: evt-1\n', 'retry: 1000\n', 'data: {"status":"ok"}\n', '\n'];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(new SSEParserTransform());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(1);
      expect(events[0]).toEqual({
        event: 'update',
        id: 'evt-1',
        retry: 1000,
        data: { status: 'ok' },
      });
    });
  });

  describe('multiple events', () => {
    it('should parse multiple events', async () => {
      const input = ['data: {"n":1}\n', '\n', 'data: {"n":2}\n', '\n', 'data: {"n":3}\n', '\n'];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(new SSEParserTransform());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(3);
      expect(events[0].data).toEqual({ n: 1 });
      expect(events[1].data).toEqual({ n: 2 });
      expect(events[2].data).toEqual({ n: 3 });
    });

    it('should handle events with different types', async () => {
      const input = [
        'event: start\n',
        'data: {"type":"start"}\n',
        '\n',
        'event: progress\n',
        'data: {"progress":50}\n',
        '\n',
        'event: end\n',
        'data: {"type":"end"}\n',
        '\n',
      ];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(new SSEParserTransform());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(3);
      expect(events[0].event).toBe('start');
      expect(events[1].event).toBe('progress');
      expect(events[2].event).toBe('end');
    });
  });

  describe('chunked input', () => {
    it('should handle data split across chunks', async () => {
      const input = ['dat', 'a: {"me', 'ssage":"split"}\n', '\n'];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(new SSEParserTransform());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(1);
      expect(events[0].data).toEqual({ message: 'split' });
    });

    it('should handle event split across multiple chunks', async () => {
      const input = ['event:', ' test\n', 'id: ab', 'c\n', 'data: {', '"x":1}\n', '\n'];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(new SSEParserTransform());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(1);
      expect(events[0].event).toBe('test');
      expect(events[0].id).toBe('abc');
      expect(events[0].data).toEqual({ x: 1 });
    });
  });

  describe('special data handling', () => {
    it('should handle [DONE] marker', async () => {
      const input = ['data: [DONE]\n', '\n'];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(new SSEParserTransform());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(1);
      expect(events[0].data).toEqual({ type: 'done' });
    });

    it('should handle invalid JSON gracefully', async () => {
      const input = ['data: not valid json\n', '\n'];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(new SSEParserTransform());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(1);
      expect(events[0].data).toEqual({ raw: 'not valid json', error: 'JSON parse failed' });
    });

    it('should handle empty data', async () => {
      const input = ['data: \n', '\n'];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(new SSEParserTransform());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(1);
      expect(events[0].data).toEqual({ raw: '', error: 'JSON parse failed' });
    });
  });

  describe('flush handling', () => {
    it('should emit remaining event on flush', async () => {
      // Event without trailing newlines - will be flushed
      const input = ['data: {"final":true}\n'];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(new SSEParserTransform());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(1);
      expect(events[0].data).toEqual({ final: true });
    });
  });

  describe('createSSEParser factory', () => {
    it('should create a working parser transform', async () => {
      const input = ['event: test\n', 'data: {"created":true}\n', '\n'];
      const source = createReadableStream(input);
      const parsed = source.pipeThrough(createSSEParser());

      const events = await collectStream(parsed);

      expect(events).toHaveLength(1);
      expect(events[0].event).toBe('test');
      expect(events[0].data).toEqual({ created: true });
    });
  });
});
