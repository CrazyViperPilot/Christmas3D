import type { DifficultyId } from '../core/Config';
import { i18n } from '../core/I18n';
import { MAX_PROFILES, PlayerProfile, ProfileStore } from '../persistence/ProfileStore';
import type { VRPanel } from './VRPanel';

export interface ProfileSectionActions {
  onOpenNewPlayerKeyboard: () => void;
  onOpenRenameKeyboard: (player: PlayerProfile) => void;
  onDifficultyChanged: (difficulty: DifficultyId) => void;
}

const CARDS_PER_PAGE = 6;
const DELETE_CONFIRM_MS = 3000;
/** A second press this soon is an accidental double press, not an answer. */
const DELETE_DOUBLE_PRESS_MS = 400;

/** "Who plays?" part of the main menu (x: 58..758): cards, page buttons, add, rename, delete. */
export class ProfileSection {
  private readonly panel: VRPanel;
  private readonly store: ProfileStore;
  private readonly actions: ProfileSectionActions;
  private page = 0;
  /** Set while the delete button asks for its second press. */
  private deleteTimer: ReturnType<typeof setTimeout> | null = null;
  private deleteAskedAt = 0;

  constructor(panel: VRPanel, store: ProfileStore, actions: ProfileSectionActions) {
    this.panel = panel;
    this.store = store;
    this.actions = actions;
    this.reset();
  }

  /** Shows the active player's page and forgets an open delete question. */
  public reset(): void {
    this.cancelDelete();
    const index = this.store.getProfiles().indexOf(this.store.getActivePlayer());
    this.page = Math.floor(index / CARDS_PER_PAGE);
  }

  private turnPage(step: number): void {
    const pages = Math.ceil(this.store.getProfiles().length / CARDS_PER_PAGE);
    this.page = (this.page + step + pages) % pages;
    this.cancelDelete();
    this.panel.redraw();
  }

  private pressDelete(): void {
    if (this.deleteTimer === null) {
      this.deleteAskedAt = performance.now();
      this.deleteTimer = setTimeout(() => {
        this.deleteTimer = null;
        this.panel.redraw();
      }, DELETE_CONFIRM_MS);
      this.panel.redraw();
      return;
    }
    if (performance.now() - this.deleteAskedAt < DELETE_DOUBLE_PRESS_MS) return;

    this.store.deletePlayer(this.store.getActivePlayer().id);
    this.reset();
    this.actions.onDifficultyChanged(this.store.getActivePlayer().preferredDifficulty);
    this.panel.redraw();
  }

  private cancelDelete(): void {
    if (this.deleteTimer !== null) clearTimeout(this.deleteTimer);
    this.deleteTimer = null;
  }

  public render(active: PlayerProfile): void {
    const t = i18n.t;
    const ctx = this.panel.getContext();
    const all = this.store.getProfiles();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#8ae9ff';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(t.menuWhoPlays, 58, 168, 262);

    if (all.length < MAX_PROFILES) {
      this.panel.addButton(
        'btn-add-player',
        334,
        144,
        110,
        48,
        t.menuNewPlayer,
        () => this.actions.onOpenNewPlayerKeyboard(),
        {
          bg: 'rgba(46, 196, 182, 0.35)',
          hoverBg: 'rgba(46, 196, 182, 0.72)',
          border: '#6ef3d6',
          font: '800 22px system-ui, sans-serif',
          radius: 12,
        }
      );
    }

    const canDelete = all.length > 1;
    this.panel.addButton(
      'btn-rename-player',
      canDelete ? 453 : 592,
      144,
      166,
      48,
      t.menuRename,
      () => this.actions.onOpenRenameKeyboard(active),
      {
        bg: 'rgba(255, 255, 255, 0.12)',
        hoverBg: 'rgba(255, 255, 255, 0.25)',
        font: '700 21px system-ui, sans-serif',
        radius: 12,
      }
    );

    if (canDelete) {
      const asking = this.deleteTimer !== null;
      this.panel.addButton(
        'btn-delete-player',
        628,
        144,
        130,
        48,
        asking ? t.menuDeleteConfirm : t.menuDelete,
        () => this.pressDelete(),
        {
          bg: asking ? 'rgba(239, 71, 111, 0.75)' : 'rgba(255, 255, 255, 0.12)',
          hoverBg: asking ? '#ef476f' : 'rgba(255, 255, 255, 0.25)',
          font: '700 21px system-ui, sans-serif',
          radius: 12,
        }
      );
    }

    // Cards in 2 columns x 3 rows; slightly lower when the page buttons need room
    const paged = all.length > CARDS_PER_PAGE;
    const first = this.page * CARDS_PER_PAGE;
    const profiles = all.slice(first, first + CARDS_PER_PAGE);
    const cardW = 342;
    const cardH = paged ? 60 : 74;
    const cardGapX = 16;
    const cardGapY = paged ? 8 : 14;

    for (let i = 0; i < profiles.length; i++) {
      const p = profiles[i];
      const x = 58 + (i % 2) * (cardW + cardGapX);
      const y = 206 + Math.floor(i / 2) * (cardH + cardGapY);
      const isSelected = p.id === active.id;
      const best = this.store.getPersonalBest(p, p.preferredDifficulty);

      this.panel.addButton(
        `profile-${p.id}`,
        x,
        y,
        cardW,
        cardH,
        `${p.icon}  ${p.name}  (${t.menuPlayerPoints(best)})`,
        () => {
          const picked = this.store.setActivePlayer(p.id);
          this.cancelDelete();
          this.actions.onDifficultyChanged(picked.preferredDifficulty);
          this.panel.redraw();
        },
        {
          bg: isSelected ? 'rgba(255, 209, 102, 0.22)' : 'rgba(255, 255, 255, 0.08)',
          hoverBg: 'rgba(255, 255, 255, 0.2)',
          border: isSelected ? p.color : 'rgba(145, 224, 255, 0.25)',
          active: isSelected,
          font: '800 24px system-ui, sans-serif',
          radius: 16,
        }
      );
    }

    if (paged) this.renderPageButtons(Math.ceil(all.length / CARDS_PER_PAGE));
  }

  private renderPageButtons(pages: number): void {
    const y = 410;
    const style = {
      bg: 'rgba(56, 182, 255, 0.28)',
      hoverBg: 'rgba(56, 182, 255, 0.55)',
      border: '#8ae9ff',
      font: '800 26px system-ui, sans-serif',
      radius: 14,
    };
    this.panel.addButton('btn-page-prev', 58, y, 280, 44, '◀', () => this.turnPage(-1), style);
    this.panel.addButton('btn-page-next', 478, y, 280, 44, '▶', () => this.turnPage(1), style);

    const ctx = this.panel.getContext();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(`${this.page + 1} / ${pages}`, 408, y + 23);
  }
}
