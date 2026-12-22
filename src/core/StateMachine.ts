import { EventBus } from './EventBus';

export type GameState = 'MENU' | 'TUTORIAL' | 'PLAYING' | 'BOSS' | 'ROUND_END' | 'PASS_HEADSET';

export class StateMachine {
  private current: GameState = 'MENU';
  private readonly bus: EventBus;

  constructor(bus: EventBus, initialState: GameState = 'MENU') {
    this.bus = bus;
    this.current = initialState;
  }

  public get state(): GameState {
    return this.current;
  }

  public transition(next: GameState): void {
    if (this.current === next) return;
    const prev = this.current;
    this.current = next;
    this.bus.emit('state:changed', { from: prev, to: next });
  }
}
