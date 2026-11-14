import { handle } from '@astrojs/cloudflare/handler';
import { sendAdminMail } from './lib/admin/mail';
import { sendDailyReminders } from './lib/admin/reminders';

export default {
  fetch: handle,
  async scheduled(controller: { scheduledTime: number }, env: Env) {
    const delivered = await sendDailyReminders(env, controller.scheduledTime, sendAdminMail);
    console.log(JSON.stringify({ event: 'daily_reminders', delivered }));
  },
};
