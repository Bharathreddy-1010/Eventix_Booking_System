import { apiClient } from './api';
import type { BookingItem } from '../types';

export const bookingApi = {
  async book(eventId: number, tickets: number): Promise<BookingItem> {
    const { data } = await apiClient.post<{ booking: BookingItem }>(`/events/${eventId}/book`, {
      tickets,
    });
    return data.booking;
  },

  async getMyBookings(): Promise<BookingItem[]> {
    const { data } = await apiClient.get<{ bookings: BookingItem[] }>('/bookings/me');
    return data.bookings;
  },

  async cancel(bookingId: number): Promise<BookingItem> {
    const { data } = await apiClient.post<{ booking: BookingItem }>(
      `/bookings/${bookingId}/cancel`
    );
    return data.booking;
  },
};
