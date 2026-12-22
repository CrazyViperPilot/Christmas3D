import type { AwardId } from '../core/types';
import { i18n } from './index';

/** Title and description of a medal in the language chosen right now. */
export function awardText(id: AwardId, maxCombo: number): { title: string; description: string } {
  const t = i18n.t;
  switch (id) {
    case 'boss-champion':
      return { title: t.awardBossChampTitle, description: t.awardBossChampDesc };
    case 'boss-slayer':
      return { title: t.awardBossSlayerTitle, description: t.awardBossSlayerDesc };
    case 'gold-finder':
      return { title: t.awardGoldFinderTitle, description: t.awardGoldFinderDesc };
    case 'combo-star':
      return { title: t.awardComboStarTitle, description: t.awardComboStarDesc(maxCombo) };
    case 'lasso-queen':
      return { title: t.awardLassoQueenTitle, description: t.awardLassoQueenDesc };
    case 'snowball-ace':
      return { title: t.awardSnowballAceTitle, description: t.awardSnowballAceDesc };
    case 'christmas-rescuer':
      return { title: t.awardRescuerTitle, description: t.awardRescuerDesc };
  }
}
