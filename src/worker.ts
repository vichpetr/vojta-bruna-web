import { purgeExpiredInquiries } from './lib/admin/retention';
import { handle } from '@astrojs/cloudflare/handler';
import { sendAdminMail } from './lib/admin/mail';
import { sendDailyReminders } from './lib/admin/reminders';
import { respondForAgents } from './lib/agents/negotiation';

export default {
  fetch(request: Parameters<typeof handle>[0], env: Env, ctx: Parameters<typeof handle>[2]) {
    return respondForAgents(request, env.ASSETS, () => handle(request, env, ctx));
  },
  async scheduled(controller: { scheduledTime: number }, env: Env) {
    const purged = env.DB ? await purgeExpiredInquiries(env.DB, controller.scheduledTime) : 0;
    const delivered = await sendDailyReminders(env, controller.scheduledTime, sendAdminMail);
    console.log(JSON.stringify({ event: 'daily_reminders', delivered, purged }));
  },
};
