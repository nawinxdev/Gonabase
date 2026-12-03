import { createDatabase } from "../config/database.js";
import { logger } from "../utils/logger.js";

async function promoteAdmin(): Promise<void> {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    logger.error("Usage: npm run promote-admin -- <user-email>");
    process.exit(1);
  }

  const db = createDatabase();
  try {
    const { rows } = await db.query<{ id: string; email: string; role: string }>(
      `
      UPDATE users
      SET role = 'admin',
          email_verified = TRUE,
          email_verified_at = COALESCE(email_verified_at, NOW())
      WHERE LOWER(email) = LOWER($1)
      RETURNING id, email, role
      `,
      [email],
    );

    if (rows.length === 0) {
      logger.error({ email }, "No user found with that email");
      process.exit(1);
    }

    logger.info({ user: rows[0] }, "User promoted to administrator");
  } finally {
    await db.close();
  }
}

promoteAdmin().catch((err) => {
  logger.error({ err }, "Failed to promote user");
  process.exit(1);
});
