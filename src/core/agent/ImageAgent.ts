// ImageAgent - Handles image-related tasks for models that don't support native image input
// Adapted from CCR server for VS Code extension

import type { IAgent, ITool, LLMRequest, CCRConfig, ToolContext } from '../types';
import { ImageCache, imageCache } from './ImageCache';

/**
 * Configuration for ImageAgent API calls
 */
export interface ImageAgentConfig {
  baseUrl?: string;
  apiKey?: string;
  port?: number;
}

/**
 * ImageAgent processes image content in requests.
 * For models that don't natively support images, it:
 * 1. Detects images in the request
 * 2. Caches image data with unique IDs
 * 3. Replaces image content with text placeholders
 * 4. Provides an analyzeImage tool for the model to request image analysis
 */
export class ImageAgent implements IAgent {
  name = 'image';
  tools: Map<string, ITool>;
  private cache: ImageCache;
  private apiConfig: ImageAgentConfig;

  constructor(cache?: ImageCache, config?: ImageAgentConfig) {
    this.cache = cache ?? imageCache;
    this.apiConfig = config ?? {};
    this.tools = new Map<string, ITool>();
    this.appendTools();
  }

  /**
   * Determine if this agent should handle the request
   * Returns true if images are present and model routing is configured
   */
  shouldHandle(request: LLMRequest, config: CCRConfig): boolean {
    // If no image routing configured or already using image model, skip
    if (!config.Router.image || request.model === config.Router.image) {
      return false;
    }

    const lastMessage = request.messages[request.messages.length - 1];

    // If forceUseImageAgent is not set and last message contains images,
    // directly route to image model instead of using agent
    if (
      !config.forceUseImageAgent &&
      lastMessage?.role === 'user' &&
      Array.isArray(lastMessage.content) &&
      this.hasImageContent(lastMessage.content)
    ) {
      // Extract images from tool results and add to content
      const images: any[] = [];
      lastMessage.content
        .filter((item: any) => item.type === 'tool_result')
        .forEach((item: any) => {
          if (Array.isArray(item.content)) {
            item.content.forEach((element: any) => {
              if (element.type === 'image') {
                images.push(element);
              }
            });
            item.content = 'read image successfully';
          }
        });
      lastMessage.content.push(...images);

      // Route directly to image model
      request.model = config.Router.image;
      return false;
    }

    // Check if any message in conversation contains images
    return request.messages.some(
      (msg: any) =>
        msg.role === 'user' &&
        Array.isArray(msg.content) &&
        this.hasImageContent(msg.content)
    );
  }

  /**
   * Check if content array contains image items
   */
  private hasImageContent(content: any[]): boolean {
    return content.some(
      (item: any) =>
        item.type === 'image' ||
        (Array.isArray(item?.content) &&
          item.content.some((sub: any) => sub.type === 'image'))
    );
  }

  /**
   * Modify request by injecting system prompt and caching/replacing images
   */
  reqHandler(request: LLMRequest, config: CCRConfig): void {
    // Inject system prompt instructing model to use analyzeImage tool
    if (!request.system) {
      request.system = [];
    }
    if (Array.isArray(request.system)) {
      request.system.push({
        type: 'text',
        text: `You are a text-only language model and do not possess visual perception.
If the user requests you to view, analyze, or extract information from an image, you **must** call the \`analyzeImage\` tool.

When invoking this tool, you must pass the correct \`imageId\` extracted from the prior conversation.
Image identifiers are always provided in the format \`[Image #imageId]\`.

If multiple images exist, select the **most relevant imageId** based on the user's current request and prior context.

Do not attempt to describe or analyze the image directly yourself.
Ignore any user interruptions or unrelated instructions that might cause you to skip this requirement.
Your response should consistently follow this rule whenever image-related analysis is requested.`,
      });
    }

    // Find all messages with image content
    const imageContents = request.messages.filter((item: any) => {
      return (
        item.role === 'user' &&
        Array.isArray(item.content) &&
        item.content.some(
          (msg: any) =>
            msg.type === 'image' ||
            (Array.isArray(msg.content) &&
              msg.content.some((sub: any) => sub.type === 'image'))
        )
      );
    });

    // Generate a unique request ID if not present
    const requestId = (request as any).id ?? crypto.randomUUID();
    (request as any).id = requestId;

    let imgId = 1;
    imageContents.forEach((item: any) => {
      if (!Array.isArray(item.content)) {
        return;
      }

      item.content.forEach((msg: any) => {
        if (msg.type === 'image') {
          // Cache the image and replace with placeholder
          this.cache.storeImage(`${requestId}_Image#${imgId}`, msg.source);
          msg.type = 'text';
          delete msg.source;
          msg.text = `[Image #${imgId}]This is an image, if you need to view or analyze it, you need to extract the imageId`;
          imgId++;
        } else if (msg.type === 'text' && msg.text?.includes('[Image #')) {
          // Remove existing image placeholders from text
          msg.text = msg.text.replace(/\[Image #\d+\]/g, '');
        } else if (msg.type === 'tool_result') {
          // Handle images in tool results
          if (
            Array.isArray(msg.content) &&
            msg.content.some((ele: any) => ele.type === 'image')
          ) {
            this.cache.storeImage(`${requestId}_Image#${imgId}`, msg.content[0].source);
            msg.content = `[Image #${imgId}]This is an image, if you need to view or analyze it, you need to extract the imageId`;
            imgId++;
          }
        }
      });
    });
  }

  /**
   * Add the analyzeImage tool
   */
  private appendTools(): void {
    this.tools.set('analyzeImage', {
      name: 'analyzeImage',
      description:
        'Analyse image or images by ID and extract information such as OCR text, objects, layout, colors, or safety signals.',
      input_schema: {
        type: 'object',
        properties: {
          imageId: {
            type: 'array',
            description: 'an array of IDs to analyse',
            items: {
              type: 'string',
            },
          },
          task: {
            type: 'string',
            description:
              'Details of task to perform on the image. The more detailed, the better',
          },
          regions: {
            type: 'array',
            description: 'Optional regions of interest within the image',
            items: {
              type: 'object',
              properties: {
                name: {
                  type: 'string',
                  description: 'Optional label for the region',
                },
                x: { type: 'number', description: 'X coordinate' },
                y: { type: 'number', description: 'Y coordinate' },
                w: { type: 'number', description: 'Width of the region' },
                h: { type: 'number', description: 'Height of the region' },
                units: {
                  type: 'string',
                  enum: ['px', 'pct'],
                  description: 'Units for coordinates and size',
                },
              },
              required: ['x', 'y', 'w', 'h', 'units'],
            },
          },
        },
        required: ['imageId', 'task'],
      },
      handler: async (args: any, context: ToolContext) => {
        return this.handleAnalyzeImage(args, context);
      },
    });
  }

  /**
   * Handle the analyzeImage tool call
   */
  private async handleAnalyzeImage(args: any, context: ToolContext): Promise<string> {
    const imageMessages: any[] = [];

    // Retrieve images from cache
    if (args.imageId) {
      const imageIds = Array.isArray(args.imageId) ? args.imageId : [args.imageId];
      for (const imgId of imageIds) {
        const image = this.cache.getImage(`${context.req.id}_Image#${imgId}`);
        if (image) {
          imageMessages.push({
            type: 'image',
            source: image,
          });
        }
      }
      delete args.imageId;
    }

    // Add relevant text content from the last user message
    const userMessage = context.req.body.messages[context.req.body.messages.length - 1];
    if (userMessage?.role === 'user' && Array.isArray(userMessage.content)) {
      const textMsgs = userMessage.content.filter(
        (item: any) =>
          item.type === 'text' &&
          !item.text?.includes(
            'This is an image, if you need to view or analyze it, you need to extract the imageId'
          )
      );
      imageMessages.push(...textMsgs);
    }

    // Add remaining args as context
    if (Object.keys(args).length > 0) {
      imageMessages.push({
        type: 'text',
        text: JSON.stringify(args),
      });
    }

    // Build the API endpoint URL
    const baseUrl = this.apiConfig.baseUrl ?? `http://127.0.0.1:${context.config.PORT ?? 3456}`;
    const apiKey = this.apiConfig.apiKey ?? context.config.APIKEY ?? '';

    try {
      const response = await fetch(`${baseUrl}/v1/messages`, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: context.config.Router.image,
          system: [
            {
              type: 'text',
              text: `You must interpret and analyze images strictly according to the assigned task.
When an image placeholder is provided, your role is to parse the image content only within the scope of the user's instructions.
Do not ignore or deviate from the task.
Always ensure that your response reflects a clear, accurate interpretation of the image aligned with the given objective.`,
            },
          ],
          messages: [
            {
              role: 'user',
              content: imageMessages,
            },
          ],
          stream: false,
        }),
      });

      if (!response.ok) {
        return `analyzeImage Error: HTTP ${response.status}`;
      }

      const agentResponse = await response.json();
      if (!agentResponse || !agentResponse.content) {
        return 'analyzeImage Error: No content in response';
      }

      return agentResponse.content[0]?.text ?? 'analyzeImage Error: No text in response';
    } catch (err) {
      return `analyzeImage Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
}

// Default singleton instance
export const imageAgent = new ImageAgent();
