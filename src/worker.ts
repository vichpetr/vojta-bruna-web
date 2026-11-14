import { purgeExpiredInquiries } from './lib/admin/retention';
import { handle } from '@astrojs/cloudflare/handler';
import { sendAdminMail } from './lib/admin/mail';
import { sendDailyReminders } from './lib/admin/reminders';

export default {
  fetch: handle,
  async scheduled(controller: { scheduledTime: number }, env: Env) {
    const purged = env.DB ? await purgeExpiredInquiries(env.DB, controller.scheduledTime) : 0;
    const delivered = await sendDailyReminders(env, controller.scheduledTime, sendAdminMail);
    console.log(JSON.stringify({ event: 'daily_reminders', delivered, purged }));
  },
};
