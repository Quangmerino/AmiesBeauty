export interface NotificationPayload {
  title: string;
  body: string;
  tag?: string;
}

export interface NotificationAdapter {
  isSupported(): boolean;
  requestPermission(): Promise<NotificationPermission | 'unsupported'>;
  send(payload: NotificationPayload): Promise<boolean>;
}

export class WebNotificationAdapter implements NotificationAdapter {
  isSupported(): boolean {
    return typeof window !== 'undefined' && 'Notification' in window;
  }

  async requestPermission(): Promise<NotificationPermission | 'unsupported'> {
    if (!this.isSupported()) return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    return Notification.requestPermission();
  }

  async send(payload: NotificationPayload): Promise<boolean> {
    if (!this.isSupported() || Notification.permission !== 'granted') {
      return false;
    }
    try {
      new Notification(payload.title, {
        body: payload.body,
        tag: payload.tag,
        icon: './icons/icon-192.png',
      });
      return true;
    } catch {
      return false;
    }
  }
}

export const notificationService = new WebNotificationAdapter();
