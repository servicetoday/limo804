import { journeyFare, totalFares } from './fare.js';

// Recalculate with the fare rules instead of trusting the browser's total.
// Missing or stale route snapshots remain unpriced.
export function submittedEstimate(raw, validated) {
  if (validated.service !== 'transfer') return null;
  const fares = validated.legs.map((leg, index) => {
    const source = leg.legType === 'return' ? raw.trip.returnRouteMetrics : raw.trip.legs[index]?.routeMetrics;
    if (!source || source.distanceMeters > 10000000 || source.durationMillis > 7 * 86400000 || source.tollCents > 100000000) return null;
    return journeyFare({ ...leg, stops: leg.stops.map(location => ({ location })), routeMetrics: source });
  });
  const fare = totalFares(fares);
  if (!fare || !Number.isSafeInteger(fare.totalCents) || fare.totalCents > 9999999999) return null;
  return { currency: 'AUD', totalCents: fare.totalCents, unpricedTollJourneys: fare.unpricedTollJourneys };
}

export function estimatedPrice(quote) {
  const fare = quote.estimated_fare;
  return fare ? `${fare.currency} ${(fare.totalCents / 100).toFixed(2)}${fare.unpricedTollJourneys ? ' + tolls to be confirmed' : ''}` : null;
}
