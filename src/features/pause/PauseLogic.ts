import type { GameState } from '../../core/StateMachine';

/**
 * Decides when a round stands still. Taking the headset off, the Quest menu or a hidden
 * browser tab pause it too; only `resume()` continues, so nothing starts while the
 * player is still putting the headset back on.
 */
export class PauseLogic {
  private inRound = false;
  private paused = false;
  private readonly onChange: (paused: boolean) => void;

  constructor(onChange: (paused: boolean) => void) {
    this.onChange = onChange;
  }

  public get isPaused(): boolean {
    return this.paused;
  }

  /** Leaving the round also ends the pause. */
  public setState(state: GameState): void {
    this.inRound = state === 'PLAYING' || state === 'BOSS';
    if (!this.inRound) this.setPaused(false);
  }

  public pressButton(): void {
    this.pause();
  }

  /** `session` is null while no headset session is running. */
  public reportVisibility(session: XRVisibilityState | null, documentHidden: boolean): void {
    if (documentHidden || (session !== null && session !== 'visible')) this.pause();
  }

  public resume(): void {
    this.setPaused(false);
  }

  private pause(): void {
    if (this.inRound) this.setPaused(true);
  }

  private setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.onChange(paused);
  }
}
