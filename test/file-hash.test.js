const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { calculateFileHash } = require('../src/file-hash');

describe('file hash module', () => {
  let tempDir;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'videoparty-hash-'));
  });

  afterEach(() => {
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test('should calculate sha256 hash for a file', async () => {
    const filePath = path.join(tempDir, 'movie.txt');
    const content = 'VideoParty hash test';
    fs.writeFileSync(filePath, content);

    const expectedHash = crypto.createHash('sha256').update(content).digest('hex');
    const actualHash = await calculateFileHash(filePath);

    expect(actualHash).toBe(expectedHash);
  });

  test('same content should produce the same hash', async () => {
    const firstFile = path.join(tempDir, 'a.mp4');
    const secondFile = path.join(tempDir, 'b.mp4');
    const content = Buffer.from('same video content');

    fs.writeFileSync(firstFile, content);
    fs.writeFileSync(secondFile, content);

    const [firstHash, secondHash] = await Promise.all([
      calculateFileHash(firstFile),
      calculateFileHash(secondFile)
    ]);

    expect(firstHash).toBe(secondHash);
  });

  test('should reject empty file path', async () => {
    await expect(calculateFileHash('')).rejects.toThrow('视频文件路径不能为空');
  });

  test('should reject non-existent file path', async () => {
    const missingFile = path.join(tempDir, 'missing.mp4');
    await expect(calculateFileHash(missingFile)).rejects.toThrow('视频文件不存在');
  });
});
