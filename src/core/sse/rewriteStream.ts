// rewriteStream - Utility for intercepting and modifying stream data
// Uses Web Streams API for compatibility across environments

/**
 * Processor function signature for rewriteStream
 * @param data The data chunk from the source stream
 * @param controller The readable stream controller for advanced use cases
 * @returns Processed data to enqueue, undefined to skip, or void if controller is used directly
 */
export type StreamProcessor<T, R = T> = (
  data: T,
  controller: ReadableStreamDefaultController<R>
) => Promise<R | undefined | void>;

/**
 * Read a source ReadableStream and return a new ReadableStream.
 * The processor function processes each data chunk and can:
 * - Return a value to enqueue it to the output stream
 * - Return undefined to skip the chunk
 * - Use the controller directly for advanced operations (multiple enqueues, etc.)
 *
 * @param stream Source ReadableStream to read from
 * @param processor Function to process each chunk
 * @returns New ReadableStream with processed data
 *
 * @example
 * ```typescript
 * // Double each number in the stream
 * const doubled = rewriteStream(numberStream, async (num) => num * 2);
 *
 * // Filter out certain values
 * const filtered = rewriteStream(stream, async (data) => {
 *   if (shouldKeep(data)) return data;
 *   // Return undefined to skip
 * });
 *
 * // Advanced: emit multiple values
 * const expanded = rewriteStream(stream, async (data, controller) => {
 *   controller.enqueue(data);
 *   controller.enqueue(data); // Duplicate each item
 *   // Don't return anything since we used controller directly
 * });
 * ```
 */
export function rewriteStream<T, R = T>(
  stream: ReadableStream<T>,
  processor: StreamProcessor<T, R>
): ReadableStream<R> {
  const reader = stream.getReader();

  return new ReadableStream<R>({
    async start(controller) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            break;
          }

          const processed = await processor(value, controller);
          if (processed !== undefined) {
            controller.enqueue(processed);
          }
        }
      } catch (error) {
        controller.error(error);
      } finally {
        reader.releaseLock();
      }
    },
  });
}

/**
 * Options for createStreamRewriter
 */
export interface StreamRewriterOptions<T, R> {
  /** Function to process each chunk */
  processor: StreamProcessor<T, R>;
  /** Optional callback when stream ends */
  onEnd?: () => void;
  /** Optional callback when stream errors */
  onError?: (error: unknown) => void;
}

/**
 * Create a rewriter that can be applied to multiple streams.
 * Returns a function that takes a stream and returns a rewritten stream.
 *
 * @param options Rewriter configuration
 * @returns Function that transforms streams
 *
 * @example
 * ```typescript
 * const filterEvents = createStreamRewriter({
 *   processor: async (event) => {
 *     if (event.type === 'important') return event;
 *     // Skip unimportant events
 *   },
 *   onEnd: () => console.log('Stream ended'),
 * });
 *
 * const filteredStream = filterEvents(sourceStream);
 * ```
 */
export function createStreamRewriter<T, R = T>(
  options: StreamRewriterOptions<T, R>
): (stream: ReadableStream<T>) => ReadableStream<R> {
  const { processor, onEnd, onError } = options;

  return (stream: ReadableStream<T>) => {
    const reader = stream.getReader();

    return new ReadableStream<R>({
      async start(controller) {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              controller.close();
              onEnd?.();
              break;
            }

            const processed = await processor(value, controller);
            if (processed !== undefined) {
              controller.enqueue(processed);
            }
          }
        } catch (error) {
          controller.error(error);
          onError?.(error);
        } finally {
          reader.releaseLock();
        }
      },
    });
  };
}

/**
 * Pipe multiple transform streams together with a source.
 * Useful for chaining SSE parser -> processor -> serializer.
 *
 * @param source Source readable stream
 * @param transforms Array of transform streams to pipe through
 * @returns Final readable stream
 *
 * @example
 * ```typescript
 * const output = pipeThrough(
 *   sourceStream,
 *   new TextDecoderStream(),
 *   new SSEParserTransform(),
 *   customTransform,
 *   new SSESerializerTransform(),
 *   new TextEncoderStream()
 * );
 * ```
 */
export function pipeThrough<T>(
  source: ReadableStream<any>,
  ...transforms: TransformStream<any, any>[]
): ReadableStream<T> {
  let current: ReadableStream<any> = source;
  for (const transform of transforms) {
    current = current.pipeThrough(transform);
  }
  return current as ReadableStream<T>;
}
