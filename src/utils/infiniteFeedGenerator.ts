import { MediaItem } from '../types/feed';

export function generateRandomFeedItem(): MediaItem | null {
  return null;
}

export function generateInfiniteBatch(_count = 5): MediaItem[] {
  return [];
}

export function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
