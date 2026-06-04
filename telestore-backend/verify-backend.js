import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fork } from 'child_process';
import assert from 'assert';

dotenv.config();

const testEmail = `testuser_${Date.now()}@example.com`;
const testPassword = 'testpassword123';
const PORT = 3001;

console.log('--- STARTING TELESTORE BACKEND INTEGRATION TEST ---');

// Set port in process env for child process
process.env.PORT = PORT.toString();

// Start the Express app in a child process
const serverProcess = fork('./src/app.js', {
  env: { ...process.env, PORT: PORT.toString() }
});

// Helper for HTTP requests
async function request(path, options = {}) {
  const url = `http://localhost:${PORT}${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    }
  });
  
  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch (e) {
    json = { text };
  }
  
  if (!response.ok) {
    throw new Error(`HTTP Error ${response.status} on ${path}: ${JSON.stringify(json)}`);
  }
  return json;
}

// Main testing logic
async function runTests() {
  let accessToken = '';
  let uploadId = '';
  let fileId = '';
  let folderId = '';
  
  try {
    // 1. Wait for server to boot (give it 8 seconds to connect to Mongo and Telegram)
    console.log('Waiting for server to connect to MongoDB and Telegram...');
    await new Promise(resolve => setTimeout(resolve, 8000));

    // 2. Register Test User
    console.log('\n[1/7] Registering test user:', testEmail);
    const registerRes = await request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: testEmail, password: testPassword })
    });
    assert.ok(registerRes.accessToken, 'Access token should be returned');
    assert.ok(registerRes.user.id, 'User ID should be returned');
    accessToken = registerRes.accessToken;
    console.log('Registration successful. Access Token obtained.');

    // 3. Login Test User
    console.log('\n[2/7] Logging in test user...');
    const loginRes = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: testEmail, password: testPassword })
    });
    assert.ok(loginRes.accessToken, 'Login access token should be returned');
    accessToken = loginRes.accessToken;
    console.log('Login successful.');

    // 4. Create a Folder
    console.log('\n[3/7] Creating test folder...');
    const folderRes = await request('/api/folders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ name: 'TestFolder' })
    });
    assert.ok(folderRes._id, 'Folder ID should be returned');
    assert.strictEqual(folderRes.name, 'TestFolder');
    folderId = folderRes._id;
    console.log('Folder "TestFolder" created with ID:', folderId);

    // 5. Upload File (Initiate -> Chunk -> Complete)
    console.log('\n[4/7] Uploading a test file...');
    const fileName = 'test-document.txt';
    const mimeType = 'text/plain';
    const fileContent = 'This is some test content representing a file chunk upload for TeleStore backend service verification.';
    const fileBuffer = Buffer.from(fileContent, 'utf-8');
    const totalSizeBytes = fileBuffer.length;
    
    // Hash file
    const sha256Hash = crypto.subtle 
      ? Buffer.from(await crypto.subtle.digest('SHA-256', fileBuffer)).toString('hex')
      : await import('crypto').then(c => c.createHash('sha256').update(fileBuffer).digest('hex'));

    console.log(`File: ${fileName}, Size: ${totalSizeBytes} bytes, Hash: ${sha256Hash}`);

    // Initiate Upload
    const initRes = await request('/api/files/upload/initiate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ fileName, mimeType, totalSizeBytes, sha256Hash })
    });
    assert.ok(initRes.uploadId, 'Upload ID should be returned');
    uploadId = initRes.uploadId;
    console.log('Upload initiated. Upload ID:', uploadId);

    // Upload Chunk 0
    console.log('Uploading Chunk 0...');
    const chunkUrl = `http://localhost:${PORT}/api/files/upload/${uploadId}/chunk/0`;
    const chunkRes = await fetch(chunkUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/octet-stream'
      },
      body: fileBuffer
    });
    assert.ok(chunkRes.ok, 'Chunk upload response should be OK');
    const chunkJson = await chunkRes.json();
    assert.strictEqual(chunkJson.received, true);
    console.log('Chunk 0 uploaded successfully.');

    // Complete Upload
    console.log('Completing upload...');
    const completeRes = await request(`/api/files/upload/${uploadId}/complete`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    assert.ok(completeRes.fileId, 'File ID should be returned upon completion');
    fileId = completeRes.fileId;
    console.log('Upload complete. File saved in DB and Telegram with ID:', fileId);

    // Move file to Folder
    console.log('Moving file to TestFolder...');
    const moveRes = await request(`/api/files/${fileId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ folderId })
    });
    assert.strictEqual(moveRes.folderId, folderId);
    console.log('File moved to TestFolder.');

    // 6. Download and Decrypt File
    console.log('\n[5/7] Downloading and decrypting file from Telegram...');
    const downloadRes = await fetch(`http://localhost:${PORT}/api/files/${fileId}/download`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    assert.ok(downloadRes.ok, 'Download response should be OK');
    const downloadedText = await downloadRes.text();
    console.log('Downloaded Content:', downloadedText);
    assert.strictEqual(downloadedText, fileContent, 'Downloaded content must match uploaded content');
    console.log('Integrity check PASSED. Content matches exactly.');

    // 7. Search File
    console.log('\n[6/7] Testing text search...');
    const searchRes = await request(`/api/search?q=test`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    assert.ok(searchRes.results.length > 0, 'Search should return at least one result');
    console.log('Search returned results successfully:', searchRes.results.map(r => r.originalName));

    // 8. Permanent Delete File
    console.log('\n[7/7] Deleting file permanently from Telegram and DB...');
    const deleteRes = await request(`/api/files/${fileId}/permanent`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    assert.strictEqual(deleteRes.deleted, true, 'File should be permanently deleted');
    console.log('File deleted permanently.');

    console.log('\n======================================================');
    console.log('ALL INTEGRATION TESTS PASSED SUCCESSFULLY!');
    console.log('======================================================');

  } catch (error) {
    console.error('\n!!! TEST FAILED !!!');
    console.error(error);
  } finally {
    // Cleanup MongoDB documents
    console.log('\nCleaning up test user database records...');
    try {
      await mongoose.connect(process.env.MONGODB_URI);
      const user = await mongoose.connection.db.collection('users').findOne({ email: testEmail });
      if (user) {
        await mongoose.connection.db.collection('users').deleteOne({ _id: user._id });
        await mongoose.connection.db.collection('files').deleteMany({ userId: user._id });
        await mongoose.connection.db.collection('folders').deleteMany({ userId: user._id });
        console.log('Database cleaned up.');
      }
    } catch (err) {
      console.error('Database cleanup failed:', err);
    } finally {
      await mongoose.disconnect();
    }
    
    // Shut down Express process
    console.log('Stopping application server...');
    serverProcess.kill('SIGTERM');
    process.exit(0);
  }
}

runTests();
