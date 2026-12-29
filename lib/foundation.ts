/**
 * Customers are never asked to choose regular or knotless. The server still wants an answer for a size
 * that has the old choice switched on, so those are booked as regular.
 */
export const bookedFoundation = (service?: { foundationChoicesEnabled?: boolean } | null) => service?.foundationChoicesEnabled ? "REGULAR" as const : null;
