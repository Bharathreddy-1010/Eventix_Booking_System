import { apiClient } from './api';
import type { EventItem, EventPayload, EventSearchFilters } from '../types';

export const eventApi = {
  async listUpcoming(): Promise<EventItem[]> {
    const { data } = await apiClient.get<{ events: EventItem[] }>('/events');
    return data.events;
  },

  async search(filters: EventSearchFilters): Promise<EventItem[]> {
    const params: Record<string, string> = {};
    if (filters.name?.trim()) params.name = filters.name.trim();
    if (filters.venue?.trim()) params.venue = filters.venue.trim();
    if (filters.category && filters.category !== 'all') params.category = filters.category;
    if (filters.date_from) params.date_from = new Date(filters.date_from).toISOString();
    if (filters.date_to) {
      const end = new Date(filters.date_to);
      end.setHours(23, 59, 59, 999);
      params.date_to = end.toISOString();
    }
    if (filters.min_price !== undefined && filters.min_price !== '') {
      params.min_price = filters.min_price;
    }
    if (filters.max_price !== undefined && filters.max_price !== '') {
      params.max_price = filters.max_price;
    }

    const { data } = await apiClient.get<{ events: EventItem[] }>('/events/search', {
      params,
    });
    return data.events;
  },

  async getById(id: number | string): Promise<EventItem> {
    const { data } = await apiClient.get<{ event: EventItem }>(`/events/${id}`);
    return data.event;
  },

  async create(payload: EventPayload): Promise<EventItem> {
    const { data } = await apiClient.post<{ event: EventItem }>('/events', payload);
    return data.event;
  },

  async update(id: number, payload: Partial<EventPayload>): Promise<EventItem> {
    const { data } = await apiClient.put<{ event: EventItem }>(`/events/${id}`, payload);
    return data.event;
  },

  async remove(id: number): Promise<void> {
    await apiClient.delete(`/events/${id}`);
  },

  async addSeats(id: number, seats: number): Promise<EventItem> {
    const { data } = await apiClient.post<{ event: EventItem }>(`/events/${id}/add-seats`, {
      seats,
    });
    return data.event;
  },
};
