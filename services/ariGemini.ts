import { AriMood, HubUserRole, HubZoneId } from '../types/hub3d.types';

export interface AriChatTurn {
  id: string;
  sender: 'user' | 'ari';
  text: string;
}

export interface AskAriPayload {
  prompt: string;
  role: HubUserRole;
  activeZone: HubZoneId;
  history: AriChatTurn[];
}

export interface AskAriResult {
  replyText: string;
  targetZone?: HubZoneId;
  mood: AriMood;
}

export async function askAriGemini({
  prompt,
  role,
  activeZone,
  history,
}: AskAriPayload): Promise<AskAriResult> {
  try {
    const response = await fetch('/api/gemini/hub3d-ari', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        role,
        activeZone,
        history: history.slice(-6).map((t) => ({ sender: t.sender, text: t.text })),
      }),
    });

    if (!response.ok) {
      return {
        replyText:
          'Ой, зв’язок із хмарою на мить загубився. Спробуй, будь ласка, ще раз за кілька секунд.',
        mood: 'listening',
      };
    }

    const data = await response.json();
    return {
      replyText:
        typeof data?.replyText === 'string' && data.replyText.trim()
          ? data.replyText
          : 'Я поруч і уважно слухаю тебе у Magic Lash HUB.',
      targetZone: data?.targetZone,
      mood: data?.mood || (data?.targetZone ? 'guiding' : 'happy'),
    };
  } catch (err) {
    console.error('[askAriGemini]', err);
    return {
      replyText:
        'Ой, зв’язок із хмарою на мить загубився. Спробуй, будь ласка, ще раз за кілька секунд.',
      mood: 'listening',
    };
  }
}
