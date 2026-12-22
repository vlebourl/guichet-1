import type { ContentStrings } from '../contracts';
import { EN } from './content.en';
import { FR } from './content.fr';

/** Every text of the game: rooms, laws, chapters, ticker, ending. Interface strings live in ui.ts. */
export const CONTENT: Record<'fr' | 'en', ContentStrings> = { fr: FR, en: EN };
