import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { emailOTP } from 'better-auth/plugins';

// Schema generation only. Runtime authentication is configured in Phase 2.
export const auth = betterAuth({
  advanced: { database: { joins: true, transaction: true } },
  plugins: [
    emailOTP({
      sendVerificationOTP: async () => {
        throw new Error('Email delivery is not configured');
      },
    }),
    passkey(),
  ],
});
