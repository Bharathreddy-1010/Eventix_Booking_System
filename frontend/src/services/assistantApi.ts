import { apiClient } from './api';
import type { AssistantChatResponse, AssistantPendingAction } from '../types';

export type EventixRefreshScope = 'events' | 'bookings' | 'admin';

export const EVENTIX_DATA_CHANGED_EVENT = 'eventix:data-changed';

export function emitEventixDataRefresh(scopes: EventixRefreshScope[]) {
  if (typeof window === 'undefined' || !scopes.length) return;
  window.dispatchEvent(
    new CustomEvent(EVENTIX_DATA_CHANGED_EVENT, { detail: { scopes } })
  );
}

export const assistantApi = {
  async chat(
    message: string,
    context: {
      currentPath?: string;
      pendingAction?: AssistantPendingAction | null;
    } = {}
  ): Promise<AssistantChatResponse> {
    const res = await apiClient.post<AssistantChatResponse>('/assistant/chat', {
      message,
      context,
    });
    return res.data;
  },
};
