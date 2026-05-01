const fs = require('fs');
const crypto = require('crypto');

async function calculateFileHash(filePath) {
  if (!filePath || typeof filePath !== 'string') {
    throw new Error('视频文件路径不能为空');
  }

  let stat;
  try {
    stat = await fs.promises.stat(filePath);
  } catch {
    throw new Error('视频文件不存在');
  }

  if (!stat.isFile()) {
    throw new Error('视频文件路径无效');
  }

  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);

    stream.on('data', (chunk) => {
      hash.update(chunk);
    });

    stream.on('error', (error) => {
      reject(new Error(`读取视频文件失败: ${error.message}`));
    });

    stream.on('end', () => {
      resolve(hash.digest('hex'));
    });
  });
}

module.exports = {
  calculateFileHash
};
