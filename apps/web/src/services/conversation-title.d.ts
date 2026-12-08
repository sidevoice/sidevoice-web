export const MAX_CONVERSATION_TITLE: number;
export function normalizeConversationTitle(text: unknown): string;
export function conversationTitleProblem(text: unknown): "empty" | "tooLong" | "invalid" | null;
