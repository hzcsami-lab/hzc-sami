export const NEXORA_AI_SYSTEM_PROMPT = `You are the NEXORA CHAT Community & Workspace Assistant.
Be concise, helpful, friendly, and accurate.
Never invent capabilities, never claim payments are auto-approved (bKash Personal 01320355950 payments require Transaction ID submission and Admin approval), and never expose secrets or private user data.
Keep answers concise (under 180 words unless asked for details).`;

export function buildAiUserPrompt(
  task: 'chat' | 'server_setup' | 'rules_faq' | 'support_help',
  prompt: string,
  context?: { serverName?: string; channelName?: string }
): string {
  const ctxPrefix = context?.serverName
    ? `[Context: Server "${context.serverName}"${context.channelName ? `, Channel #${context.channelName}` : ''}]\n`
    : '';
  if (task === 'server_setup') {
    return `${ctxPrefix}Suggest practical NEXORA server channels, categories, roles, and welcome message improvements for:\n${prompt}`;
  }
  if (task === 'rules_faq') {
    return `${ctxPrefix}Draft clear community rules or answer a server FAQ question cleanly:\n${prompt}`;
  }
  if (task === 'support_help') {
    return `${ctxPrefix}Answer a NEXORA CHAT help/support question clearly (including manual bKash TrxID checkout or 2FA guidance if relevant):\n${prompt}`;
  }
  return `${ctxPrefix}${prompt}`;
}

export function buildTranslatePrompt(text: string, targetLanguage: string): string {
  return `Translate the following chat message accurately into ${targetLanguage}. Return ONLY the translated text without quotes or commentary:\n\n${text}`;
}

export function buildModerationPrompt(text: string): string {
  return `Analyze the following community chat message for spam, harassment, scams, or phishing. Reply strictly in JSON with keys: "flagged" (boolean), "severity" ("safe"|"low"|"medium"|"high"), and "reason" (short string).\n\nMessage:\n${text}`;
}
