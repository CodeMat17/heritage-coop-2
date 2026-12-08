import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// 06:00 UTC = 07:00 WAT: member reminders, statements, milestones and the admin digest.
crons.cron("daily member jobs and admin digest", "0 6 * * *", internal.automation.runDailyJobs, {});

export default crons;
