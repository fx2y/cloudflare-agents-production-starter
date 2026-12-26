import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WebSocketStreamingAgent } from '../../../src/agents/WebSocketStreamingAgent';
import { createMockAgent } from '../../test-utils';

const { mockCreate } = vi.hoisted(() => ({
  mockCreate: vi.fn(),
}));

vi.mock('openai', () => ({
  OpenAI: vi.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: mockCreate,
      },
    },
  })),
}));

describe('WebSocketStreamingAgent', () => {
  let agent: WebSocketStreamingAgent;
  let mockConnection: any;
  let mockEnv: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockEnv = {
      OPENAI_API_KEY: 'test-api-key',
      ENVIRONMENT: 'test',
    };

    agent = createMockAgent(WebSocketStreamingAgent, mockEnv);

    mockConnection = {
      id: 'test-connection-123',
      send: vi.fn(),
      close: vi.fn(),
      setState: vi.fn(),
      state: null,
    };
  });

  describe('onConnect', () => {
    it('should send welcome message', async () => {
      await agent.onConnect(mockConnection);

      expect(mockConnection.send).toHaveBeenCalledWith(
        JSON.stringify({
          type: 'connected',
          content: 'Connected to WebSocket streaming agent. Send a message to start streaming.',
        })
      );
    });
  });

  describe('onMessage', () => {
    it('should stream LLM response for valid prompt', async () => {
      const mockStream = {
        async *[Symbol.asyncIterator]() {
          yield { choices: [{ delta: { content: 'Hello ' } }] };
          yield { choices: [{ delta: { content: 'world!' } }] };
          yield { choices: [{ delta: {} }] };
        },
      };

      mockCreate.mockResolvedValue(mockStream);

      await agent.onMessage(mockConnection, 'Test prompt');

      expect(mockCreate).toHaveBeenCalledWith({
        model: 'gpt-4o',
        messages: [{ role: 'user', content: 'Test prompt' }],
        stream: true,
      });

      expect(mockConnection.send).toHaveBeenCalledWith(
        JSON.stringify({ type: 'chunk', content: 'Hello ' })
      );
      expect(mockConnection.send).toHaveBeenCalledWith(
        JSON.stringify({ type: 'chunk', content: 'world!' })
      );
      expect(mockConnection.send).toHaveBeenCalledWith(
        JSON.stringify({ type: 'done' })
      );
    });

    it('should handle OpenAI API errors', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockCreate.mockRejectedValue(new Error('API Error'));

      await agent.onMessage(mockConnection, 'Test prompt');

      expect(consoleSpy).toHaveBeenCalledWith('Error in WebSocket streaming:', expect.any(Error));
      expect(mockConnection.send).toHaveBeenCalledWith(
        JSON.stringify({ type: 'error', content: 'Failed to generate response' })
      );
      consoleSpy.mockRestore();
    });
  });

  describe('onClose', () => {
    it('should log connection closure', async () => {
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      await agent.onClose(mockConnection, 1000, 'Normal close');

      expect(consoleSpy).toHaveBeenCalledWith(
        'WebSocket connection test-connection-123 closed: Normal close (code: 1000)'
      );
      consoleSpy.mockRestore();
    });
  });

  describe('onError', () => {
    it('should handle connection-specific errors', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const error = new Error('Connection error');

      await agent.onError(mockConnection, error);

      expect(consoleSpy).toHaveBeenCalledWith(
        'WebSocket error on connection test-connection-123:',
        error
      );
      expect(mockConnection.close).toHaveBeenCalledWith(1011, 'Internal server error');
      consoleSpy.mockRestore();
    });

    it('should handle general errors', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const error = new Error('General error');

      await agent.onError(error);

      expect(consoleSpy).toHaveBeenCalledWith('WebSocket error:', error);
      consoleSpy.mockRestore();
    });
  });
});
