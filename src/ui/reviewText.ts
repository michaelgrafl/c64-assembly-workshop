import { dayOf, daysBetween, type ReviewItem } from '../course';

/** "new", "seen today", "seen yesterday", "seen 4 days ago". */
export function lastSeen(item: ReviewItem, now: number): string {
  if (!item.card?.last) return 'new';
  const days = daysBetween(item.card.last, dayOf(now));
  return days <= 0 ? 'seen today' : days === 1 ? 'seen yesterday' : `seen ${days} days ago`;
}
