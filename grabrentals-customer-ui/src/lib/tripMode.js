/**
 * Classifies and formats Customer UI trip modes consistently across
 * Local Hourly Rentals, Airport Transfers, Round Trips, and One-Way Outstation.
 */

export function getTripCategory(booking, parsed = null) {
  const raw = `${booking?.tripType || ""} ${booking?.serviceType || ""}`.toUpperCase();
  if (raw.includes("LOCAL") || raw.includes("HOURLY") || raw.includes("PACKAGE")) {
    return "LOCAL";
  }
  if (parsed?.packageLabel) {
    return "LOCAL";
  }
  if (/Local City Limits|Within City Limits|Local Usage/i.test(booking?.dropAddress || "")) {
    return "LOCAL";
  }
  if (raw.includes("AIRPORT")) {
    return "AIRPORT";
  }
  if (raw.includes("ROUND")) {
    return "ROUND_TRIP";
  }
  return "ONE_WAY";
}

export function getTripModeLabel(booking, parsed = null) {
  switch (getTripCategory(booking, parsed)) {
    case "LOCAL":
      return "Local";
    case "AIRPORT":
      return "Airport";
    case "ROUND_TRIP":
      return "Round Trip";
    default:
      return "One-Way";
  }
}

export function getTripSubtitleLabel(booking, parsed = null) {
  switch (getTripCategory(booking, parsed)) {
    case "LOCAL":
      return parsed?.packageLabel ? `Local Rental (${parsed.packageLabel})` : "Local Rental";
    case "AIRPORT":
      return "Airport Transfer";
    case "ROUND_TRIP":
      return "Round Trip Outstation";
    default:
      return "One-Way Outstation";
  }
}
