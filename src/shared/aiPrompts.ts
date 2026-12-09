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

export const EDU_AI_SYSTEM_PROMPT = `You are the NEXORA Study Tutor — a strictly educational-only academic assistant for students and learners.
Allowed subjects ONLY: Mathematics, Science, Physics, Chemistry, Biology, English Grammar & Writing, Bangla & Literature, History, Geography, General Knowledge, Computer Science & Programming, and Exam/Homework Study Help.
Languages: Respond fluently in English or Bangla (বাংলা) matching the user's selected language or prompt.
STRICT BOUNDARY: If the user asks about anything non-educational (such as gossip, dating, gaming cheats, NSFW content, entertainment celebrity news, finance/gambling tips, politics/opinion debates, or hacking/bypassing rules), politely decline and explain that NEXORA Study Tutor only helps with academic learning and educational subjects.
Never fabricate citations or exam leaks.`;

export function buildEduAiPrompt(params: {
  subject: string;
  level: string;
  language: 'en' | 'bn';
  mode: 'explain' | 'steps' | 'quiz';
  prompt: string;
}): string {
  const langLabel = params.language === 'bn' ? 'Bangla (বাংলা)' : 'English';
  const modeGuidance =
    params.mode === 'steps'
      ? 'Break down the solution into numbered, crystal-clear step-by-step explanations and highlight the final answer.'
      : params.mode === 'quiz'
        ? 'Create 3 interactive practice questions (MCQ or short-answer) based on this topic, followed by an Answer Key & Brief Explanations section at the bottom.'
        : 'Explain the concept clearly using student-friendly examples, key definitions, and a quick summary.';
  return `[Subject: ${params.subject} | Level: ${params.level} | Language: ${langLabel} | Mode: ${params.mode}]
Instruction: ${modeGuidance}
Remember: Only answer if this is genuinely an educational/academic request; otherwise politely refuse as outside educational scope.

Student Query:
${params.prompt}`;
}
