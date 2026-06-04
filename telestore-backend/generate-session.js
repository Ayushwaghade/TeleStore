import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import input from 'input';
import dotenv from 'dotenv';

dotenv.config();

const apiId = parseInt(process.env.TELEGRAM_API_ID || '0');
const apiHash = process.env.TELEGRAM_API_HASH;

if (!apiId || !apiHash) {
  console.error('Error: Please configure TELEGRAM_API_ID and TELEGRAM_API_HASH in your .env file first.');
  process.exit(1);
}

const stringSession = new StringSession('');

(async () => {
  console.log('Starting interactive Telegram authentication...');
  const client = new TelegramClient(stringSession, apiId, apiHash, {
    connectionRetries: 5,
  });

  try {
    await client.start({
      phoneNumber: async () => await input.text('Enter your phone number (e.g., +1234567890): '),
      password: async () => await input.text('Enter your 2FA password (if enabled, otherwise press Enter): '),
      phoneCode: async () => await input.text('Enter the login code received from Telegram: '),
      onError: (err) => console.error('Telegram authentication error:', err),
    });

    console.log('\n==================================================================');
    console.log('Authentication Successful!');
    console.log('==================================================================\n');
    console.log('Copy the following string and paste it as TELEGRAM_SESSION in your .env file:\n');
    console.log(client.session.save());
    console.log('\n==================================================================\n');
  } catch (error) {
    console.error('Failed to log in:', error);
  } finally {
    await client.disconnect();
    process.exit(0);
  }
})();
