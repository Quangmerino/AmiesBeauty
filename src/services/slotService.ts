import type { AppSettings, Booking, SlotOverride } from '../types/models';

export type SlotStatus = 'AVAILABLE' | 'FULL' | 'CLOSED';

export interface SlotAvailability {
  date: string;
  timeSlot: string;
  maxCapacity: number;
  bookedCount: number;
  pendingCount: number;
  availableCount: number;
  isClosed: boolean;
  reason?: string;
  status: SlotStatus;
  bookings: Booking[];
}

export function computeDaySlots(
  date: string,
  settings: AppSettings,
  dayBookings: Booking[],
  dayOverrides: SlotOverride[]
): SlotAvailability[] {
  const overrideMap = new Map<string, SlotOverride>();
  for (const ov of dayOverrides) {
    if (ov.date === date) {
      overrideMap.set(ov.timeSlot, ov);
    }
  }

  return settings.defaultTimeSlots.map((timeSlot) => {
    const ov = overrideMap.get(timeSlot);
    const maxCapacity = ov ? ov.maxCapacity : settings.defaultSlotCapacity;
    const isClosed = ov ? ov.isClosed : false;
    const reason = ov?.reason;

    const slotBookings = dayBookings.filter(
      (b) => b.date === date && b.timeSlot === timeSlot
    );

    const pendingCount = slotBookings.filter((b) => b.status === 'pending').length;

    const occupyingStatuses = settings.holdSlotOnPending
      ? ['pending', 'confirmed', 'completed']
      : ['confirmed', 'completed'];

    const bookedCount = slotBookings.filter((b) =>
      occupyingStatuses.includes(b.status)
    ).length;

    const availableCount = Math.max(0, maxCapacity - bookedCount);

    let status: SlotStatus = 'AVAILABLE';
    if (isClosed) {
      status = 'CLOSED';
    } else if (bookedCount >= maxCapacity) {
      status = 'FULL';
    }

    return {
      date,
      timeSlot,
      maxCapacity,
      bookedCount,
      pendingCount,
      availableCount,
      isClosed,
      reason,
      status,
      bookings: slotBookings,
    };
  });
}
