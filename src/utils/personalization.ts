import { Pin } from '../types';

/**
 * Record a view for a given pin, its category, and its tags.
 * Stores counts in localStorage.
 */
export function recordPinView(pinId: string, category: string, tags?: string[]): void {
  try {
    // 1. Mark pin as viewed by adding to viewed set
    const viewedPins = JSON.parse(localStorage.getItem('sumora_viewed_pins') || '[]');
    if (!viewedPins.includes(pinId)) {
      viewedPins.push(pinId);
      // Keep a max limit of viewed pins stored just in case, say 500
      if (viewedPins.length > 500) {
        viewedPins.shift();
      }
      localStorage.setItem('sumora_viewed_pins', JSON.stringify(viewedPins));
    }

    // 2. Increment pin view count (for backward compatibility / metrics)
    const pinViews = JSON.parse(localStorage.getItem('sumora_pin_view_counts') || '{}');
    pinViews[pinId] = (pinViews[pinId] || 0) + 1;
    localStorage.setItem('sumora_pin_view_counts', JSON.stringify(pinViews));

    // 3. Increment category view count
    if (category) {
      const catViews = JSON.parse(localStorage.getItem('sumora_category_view_counts') || '{}');
      catViews[category] = (catViews[category] || 0) + 1;
      localStorage.setItem('sumora_category_view_counts', JSON.stringify(catViews));
    }

    // 4. Increment tag view counts
    if (tags && Array.isArray(tags)) {
      const tagViews = JSON.parse(localStorage.getItem('sumora_tag_view_counts') || '{}');
      tags.forEach(tag => {
        if (tag) {
          tagViews[tag] = (tagViews[tag] || 0) + 1;
        }
      });
      localStorage.setItem('sumora_tag_view_counts', JSON.stringify(tagViews));
    }
  } catch (e) {
    console.error('[Personalization] Failed to record pin view:', e);
  }
}

/**
 * Sorts/prioritizes pins based on the user's view history.
 * Pins matching user's highly viewed categories/tags come first, BUT only if they are NOT already viewed.
 * Viewed pins are demoted to the bottom of the list to ensure fresh unviewed content comes first.
 */
export function sortPinsByPersonalizedViews(pins: Pin[]): Pin[] {
  try {
    const viewedPins = JSON.parse(localStorage.getItem('sumora_viewed_pins') || '[]') as string[];
    const catViews = JSON.parse(localStorage.getItem('sumora_category_view_counts') || '{}') as Record<string, number>;
    const tagViews = JSON.parse(localStorage.getItem('sumora_tag_view_counts') || '{}') as Record<string, number>;

    const hasAnyViews = viewedPins.length > 0 || Object.keys(catViews).length > 0 || Object.keys(tagViews).length > 0;
    if (!hasAnyViews) return pins;

    // We calculate a dynamic relevance score for each pin
    const getRelevanceScore = (pin: Pin): number => {
      // 1. If already viewed, apply a heavy penalty so it goes to the bottom
      const isViewed = viewedPins.includes(pin.id);
      if (isViewed) {
        return -1000000; // Force to the bottom
      }

      let score = 0;

      // 2. Add weight based on category views
      const catCount = catViews[pin.category] || 0;
      score += catCount * 100; // Category match weight

      // 3. Add weight based on matching tags
      if (pin.tags && Array.isArray(pin.tags)) {
        pin.tags.forEach(tag => {
          const tagCount = tagViews[tag] || 0;
          score += tagCount * 50; // Tag match weight
        });
      }

      return score;
    };

    // Sort descending by calculated relevance score
    return [...pins].sort((a, b) => {
      const scoreA = getRelevanceScore(a);
      const scoreB = getRelevanceScore(b);
      return scoreB - scoreA;
    });
  } catch (e) {
    console.error('[Personalization] Failed to sort pins:', e);
    return pins;
  }
}
