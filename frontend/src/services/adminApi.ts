import { apiClient } from './api';
import type { AdminStats, BookingItem, EventItem } from '../types';

export const adminApi = {
  async listAllEvents(): Promise<EventItem[]> {
    const { data } = await apiClient.get<{ events: EventItem[] }>('/admin/events');
    return data.events;
  },

  async getStats(): Promise<AdminStats> {
    const { data } = await apiClient.get<{ stats: AdminStats }>('/admin/stats');
    return data.stats;
  },

  async getRecentBookings(limit = 25): Promise<BookingItem[]> {
    const { data } = await apiClient.get<{ bookings: BookingItem[] }>('/admin/bookings', {
      params: { limit },
    });
    return data.bookings;
  },
};
