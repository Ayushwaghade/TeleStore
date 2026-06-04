import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { CustomFile } from 'telegram/client/uploads.js';
import dotenv from 'dotenv';

dotenv.config();

const session = new StringSession(process.env.TELEGRAM_SESSION || '');
const client = new TelegramClient(
  session,
  parseInt(process.env.TELEGRAM_API_ID || '0'),
  process.env.TELEGRAM_API_HASH || '',
  { connectionRetries: 5 }
);

export async function initTelegram() {
  await client.connect();
  console.log('Telegram client connected');
}

/**
 * Helper to catch FloodWaitError and retry once.
 */
async function executeWithRetry(fn) {
  try {
    return await fn();
  } catch (err) {
    if (err.seconds !== undefined || err.errorMessage?.includes('FLOOD_WAIT_') || err.message?.includes('FLOOD_WAIT')) {
      let seconds = err.seconds;
      if (seconds === undefined && err.errorMessage) {
        const parts = err.errorMessage.split('_');
        seconds = parseInt(parts[parts.length - 1]) || 5;
      }
      if (seconds === undefined) {
        seconds = 5;
      }
      const waitTime = (seconds + 2) * 1000;
      console.warn(`Telegram FloodWaitError encountered. Retrying in ${seconds + 2} seconds...`, err);
      await new Promise(resolve => setTimeout(resolve, waitTime));
      return await fn(); // Retry once
    }
    throw err;
  }
}

/**
 * Creates a private channel for a user named telestore_<userId>.
 * Returns the channelId and accessHash.
 */
export async function createChannelForUser(userId) {
  return executeWithRetry(async () => {
    const result = await client.invoke(
      new Api.channels.CreateChannel({
        title: `telestore_${userId}`,
        about: `TeleStore Storage Channel for user ${userId}`,
        broadcast: true, // Creates a channel instead of a group
        megagroup: false
      })
    );
    
    const channel = result.chats[0];
    if (!channel) {
      throw new Error('Telegram did not return channel information after creation');
    }

    return {
      channelId: channel.id.toString(),
      accessHash: channel.accessHash.toString()
    };
  });
}

/**
 * Uploads a Buffer to the Telegram channel as a document message.
 * Returns the message ID as a string.
 */
export async function uploadBuffer(channelId, accessHash, buffer, fileName) {
  return executeWithRetry(async () => {
    const peer = new Api.InputPeerChannel({
      channelId: BigInt(channelId),
      accessHash: BigInt(accessHash)
    });

    const toUpload = new CustomFile(fileName, buffer.length, '', buffer);

    const message = await client.sendFile(peer, {
      file: toUpload,
      forceDocument: true,
      workers: 1,
      attributes: [
        new Api.DocumentAttributeFilename({
          fileName: fileName
        })
      ]
    });

    if (!message || !message.id) {
      throw new Error('Upload complete but message ID not returned');
    }

    return message.id.toString();
  });
}

/**
 * Downloads a file from a Telegram message and returns it as a Buffer.
 */
export async function downloadBuffer(channelId, accessHash, messageId) {
  return executeWithRetry(async () => {
    const peer = new Api.InputPeerChannel({
      channelId: BigInt(channelId),
      accessHash: BigInt(accessHash)
    });

    const messages = await client.getMessages(peer, {
      ids: [parseInt(messageId)]
    });

    if (!messages || messages.length === 0 || !messages[0]) {
      throw new Error(`Telegram message with ID ${messageId} not found`);
    }

    const message = messages[0];
    const buffer = await client.downloadMedia(message.media, {
      workers: 1
    });

    if (!buffer) {
      throw new Error('Failed to download media from Telegram message');
    }

    return buffer;
  });
}

/**
 * Deletes Telegram messages by ID array.
 */
export async function deleteMessages(channelId, accessHash, messageIds) {
  return executeWithRetry(async () => {
    const peer = new Api.InputPeerChannel({
      channelId: BigInt(channelId),
      accessHash: BigInt(accessHash)
    });

    const ids = messageIds.map(id => parseInt(id));
    await client.deleteMessages(peer, ids, { revoke: true });
  });
}

/**
 * Fetches recent messages from the channel.
 */
export async function getRecentDocuments(channelId, accessHash, limit = 50) {
  return executeWithRetry(async () => {
    const peer = new Api.InputPeerChannel({
      channelId: BigInt(channelId),
      accessHash: BigInt(accessHash)
    });

    const messages = await client.getMessages(peer, {
      limit: limit
    });

    return messages;
  });
}
