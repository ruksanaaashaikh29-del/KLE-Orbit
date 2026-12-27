/**
 * Frontend API client for Stage 13 Student AI Chatbot (Mock Grounded Provider).
 */

import { apiRequest } from '../../shared/api/client.ts';

export type ChatbotIntent =
  | 'PROHIBITED_ACTION'
  | 'PRIVACY_REFUSAL'
  | 'RESUME_GUIDANCE'
  | 'INTERVIEW_GUIDANCE'
  | 'EVENTS'
  | 'PLACEMENTS'
  | 'UNAVAILABLE'
  | 'GENERAL';

export interface ChatbotSourceRef {
  kind: 'EVENT' | 'PLACEMENT';
  id: string;
  title: string;
  branchName: string;
  href: string;
}

export interface ChatbotStatusResponse {
  available: boolean;
  provider: string;
  readOnly: boolean;
  isSimulated: boolean;
  capabilities: string[];
  prohibitedActions: string[];
}

export interface ChatbotReplyResponse {
  reply: string;
  intent: ChatbotIntent;
  provider: string;
  grounded: boolean;
  refused: boolean;
  sources: ChatbotSourceRef[];
  timestamp: string;
}

export async function fetchChatbotStatusApi(): Promise<ChatbotStatusResponse> {
  const res = await apiRequest<ChatbotStatusResponse>('/chatbot/status');
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function sendChatbotMessageApi(message: string): Promise<ChatbotReplyResponse> {
  const res = await apiRequest<ChatbotReplyResponse>('/chatbot/message', {
    method: 'POST',
    body: { message },
  });
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}
