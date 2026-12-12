import { apiClient } from './api';
import type { User, UserRole } from '../types';

export interface AuthResponse {
  user: User;
  token: string;
}

export const authApi = {
  async register(payload: {
    name: string;
    email: string;
    password: string;
    role?: UserRole;
  }): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>('/auth/register', payload);
    return data;
  },

  async login(payload: { email: string; password: string }): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>('/auth/login', payload);
    return data;
  },

  async me(): Promise<User> {
    const { data } = await apiClient.get<{ user: User }>('/auth/me');
    return data.user;
  },
};
