import { apiClient } from './api';
import type { BookingItem, BookTicketPayload } from '../types';

export const bookingApi = {
  async book(eventId: number, payload: number | BookTicketPayload): Promise<BookingItem> {
    const body: BookTicketPayload =
      typeof payload === 'number' ? { tickets: payload } : payload;
    const { data } = await apiClient.post<{ booking: BookingItem }>(`/events/${eventId}/book`, body);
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
