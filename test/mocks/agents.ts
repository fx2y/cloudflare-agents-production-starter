import { vi } from 'vitest';

export class Agent<Env = any, State = any> {
  public name: string = 'test-agent';
  public ctx: any;
  public env: Env;
  public state: State = {} as State;
  public initialState?: State;
  public connections: any[] = [];
  public sql: any = vi.fn(() => []);

  public setState = vi.fn((newState: Partial<State>) => {
    this.state = { ...(this.state as any), ...(newState as any) };
  });

  public broadcast = vi.fn((message: string) => {
    this.connections?.forEach((conn: any) => {
      conn.send?.(message);
    });
  });

  public schedule = vi.fn(async (_when: any, _callback: string, _payload?: any) => ({
    id: `task-${Date.now()}`,
  }));

  constructor(ctx?: any, env?: Env) {
    this.ctx = ctx;
    this.env = env as Env;
  }
}

export class Connection {
  public id: string = 'test-connection';
  public state: any = null;
  public send = vi.fn();
  public close = vi.fn();
  public setState = vi.fn((state: any) => {
    this.state = state;
  });
}

export const getAgentByName = vi.fn();
export const routeAgentRequest = vi.fn();
