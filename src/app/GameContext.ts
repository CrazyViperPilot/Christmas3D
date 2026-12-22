import type { AudioManager } from '../audio/AudioManager';
import type { Engine } from '../core/Engine';
import type { EventBus } from '../core/EventBus';
import type { StateMachine } from '../core/StateMachine';
import type { GiftManager } from '../gameplay/Gift';
import type { GoblinManager } from '../gameplay/Goblin';
import type { ParticleBurstPool } from '../gameplay/ParticleBurstPool';
import type { ScoreManager } from '../gameplay/ScoreManager';
import type { ScorePopupPool } from '../gameplay/ScorePopupPool';
import type { SnowballLauncher } from '../gameplay/SnowballLauncher';
import type { SnowmanBoss } from '../gameplay/SnowmanBoss';
import type { StarLasso } from '../gameplay/StarLasso';
import type { WaveDirector } from '../gameplay/WaveDirector';
import type { InputManager } from '../input/InputManager';
import type { ProfileStore } from '../persistence/ProfileStore';
import type { MainMenuUI } from '../ui/MainMenuUI';
import type { PassthroughMode } from '../world/PassthroughMode';
import type { WorldProps } from '../world/Props';
import type { Sleigh } from '../world/Sleigh';
import type { WinterWorld } from '../world/WinterWorld';
import type { Hud } from './hud';
import type { ScreenFlow } from './ScreenFlow';

/** Everything that exists before any screen does. */
export interface GameSystems {
  bus: EventBus;
  engine: Engine;
  stateMachine: StateMachine;
  input: InputManager;
  store: ProfileStore;
  audio: AudioManager;
  launcher: SnowballLauncher;
  lasso: StarLasso;
  goblins: GoblinManager;
  gifts: GiftManager;
  boss: SnowmanBoss;
  waves: WaveDirector;
  score: ScoreManager;
  sleigh: Sleigh;
  world: WinterWorld;
  props: WorldProps;
  passthrough: PassthroughMode;
  particles: ParticleBurstPool;
  popups: ScorePopupPool;
}

/** The whole game as seen by a feature. Complete before the first `Feature.init` runs. */
export interface GameContext extends GameSystems {
  hud: Hud;
  screens: ScreenFlow;
  menu: MainMenuUI;
}
