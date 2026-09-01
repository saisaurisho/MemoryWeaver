/**
 * Calculate Haversine distance in kilometers between two GPS points.
 */
function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371.0;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Helper to generate a contextual title based on the time of day.
 */
function getEventTitle(dateObj) {
  if (!dateObj || isNaN(dateObj.getTime())) return "Captured Moments";
  const hour = dateObj.getHours();
  if (hour >= 5 && hour < 12) return "Morning Moments";
  if (hour >= 12 && hour < 17) return "Afternoon Highlights";
  if (hour >= 17 && hour < 21) return "Evening Memories";
  return "Night Moments";
}

/**
 * Group media items into meaningful chronological timeline events
 * based on temporal proximity (>3h gap) and geographic distance (>50km jump).
 *
 * @param {Array<Object>} mediaItems - List of media item objects
 * @returns {Array<Object>} - Grouped TimelineEvent objects
 */
export function buildTimelineEvents(mediaItems = []) {
  if (!Array.isArray(mediaItems) || mediaItems.length === 0) {
    return [];
  }

  // 1. Separate items with resolvable dates and fallback items
  const itemsWithTime = [];
  const fallbackItems = [];

  for (const item of mediaItems) {
    const rawTime = item.capturedAt || item.timestamp || item.creationTime || item.importedAt;
    const dateObj = rawTime ? new Date(rawTime) : null;

    if (dateObj && !isNaN(dateObj.getTime())) {
      itemsWithTime.push({ item, dateObj, timeMs: dateObj.getTime() });
    } else {
      fallbackItems.push(item);
    }
  }

  // 2. Sort items with dates ascending
  itemsWithTime.sort((a, b) => a.timeMs - b.timeMs);

  const groups = [];
  let currentGroup = null;

  const THREE_HOURS_MS = 3 * 60 * 60 * 1000;
  const DISTANCE_THRESHOLD_KM = 50;

  for (const entry of itemsWithTime) {
    const { item, dateObj, timeMs } = entry;

    if (!currentGroup) {
      currentGroup = {
        startDate: dateObj,
        lastDate: dateObj,
        lastTimeMs: timeMs,
        lastGps: item.gps || null,
        locationName: item.locationName || "",
        items: [item],
      };
      continue;
    }

    const timeDiff = timeMs - currentGroup.lastTimeMs;
    let distanceJump = 0;

    if (item.gps && currentGroup.lastGps) {
      distanceJump = haversineDistanceKm(
        currentGroup.lastGps.lat,
        currentGroup.lastGps.lng,
        item.gps.lat,
        item.gps.lng
      );
    }

    // Split if time difference > 3 hours or location jump > 50 km
    if (timeDiff > THREE_HOURS_MS || distanceJump > DISTANCE_THRESHOLD_KM) {
      groups.push(currentGroup);
      currentGroup = {
        startDate: dateObj,
        lastDate: dateObj,
        lastTimeMs: timeMs,
        lastGps: item.gps || null,
        locationName: item.locationName || "",
        items: [item],
      };
    } else {
      currentGroup.items.push(item);
      currentGroup.lastDate = dateObj;
      currentGroup.lastTimeMs = timeMs;
      if (item.gps) currentGroup.lastGps = item.gps;
      if (item.locationName && !currentGroup.locationName) {
        currentGroup.locationName = item.locationName;
      }
    }
  }

  if (currentGroup) {
    groups.push(currentGroup);
  }

  // If there are fallback items that had no timestamp at all, add them to a fallback event
  if (fallbackItems.length > 0) {
    const now = new Date();
    groups.push({
      startDate: now,
      lastDate: now,
      lastTimeMs: now.getTime(),
      lastGps: null,
      locationName: "",
      items: fallbackItems,
    });
  }

  // 3. Format groups into TimelineEvent schema objects
  return groups.map((g, idx) => {
    const d = g.startDate;
    const itemCount = g.items.length;
    const title = getEventTitle(d);

    return {
      title: groups.length > 1 ? `${title} (Part ${idx + 1})` : title,
      day: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      date: d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }),
      time: d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
      addedAt: new Date().toISOString(),
      location: g.locationName || "",
      description: `${itemCount} media item${itemCount !== 1 ? "s" : ""} recorded`,
      media: g.items,
    };
  });
}
