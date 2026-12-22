import type { Feature } from '../Feature';
import { i18n } from '../../i18n';
import { AlbumPanel } from './AlbumPanel';
import { StickerPopup } from './StickerPopup';
import { evaluateStickers, STICKERS } from './stickers';

export const album: Feature = {
  init({ bus, engine, hud, menu, screens, sleigh, store }) {
    const book = new AlbumPanel({ onBack: () => screens.openMainMenu() });
    screens.registerPanel(book.panel);
    menu.setSideButton('right', {
      label: () => {
        const { stickers, newStickers } = store.getActivePlayer();
        const label = newStickers.length > 0 ? i18n.t.albumButtonNew : i18n.t.albumButton;
        return label(stickers.length, STICKERS.length);
      },
      onClick: () => {
        const player = store.getActivePlayer();
        book.setPlayer(player);
        screens.show(book.panel);
        store.markStickersSeen(player.id);
      },
    });

    const popup = new StickerPopup(sleigh, (id) => bus.emit('sticker:unlocked', { ids: [id] }));
    engine.scene.add(popup.sprite);
    engine.addUpdatable((dt) => popup.update(dt));

    bus.on('round:recorded', ({ player, result }) => {
      // Also in rounds after the one that filled the sleigh, so nobody comes too late for the sticker
      const teamGoalReached = store.isTeamGoalReached();
      const added = store.unlockStickers(
        player.id,
        evaluateStickers({ player, result, teamGoalReachedNow: teamGoalReached })
      );
      // The full sleigh is everyone's success, not only that of the girl who played last.
      if (teamGoalReached) {
        for (const { id } of store.getTeamContributors()) store.unlockStickers(id, ['team']);
      }
      popup.play(added, () => hud.showHint(() => i18n.t.albumNewStickers(added.length)));
    });
    bus.on('state:changed', () => popup.stop());
  },
};
