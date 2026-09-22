/**
 * 应用配置持久化模块
 *
 * 设计要点：
 *   - 不依赖 Electron：由调用方注入 `baseDir`（`main.js` 传入 `app.getPath('userData')`），
 *     因此可以在纯 Node 环境下直接单元测试。
 *   - 键白名单：只有 `ALLOWED_KEYS` 中的键会被读取与写入，其余一律丢弃。
 *   - 值类型白名单：只接受非空字符串，其余类型与空白值一律视为无效。
 *   - 原子写：先写临时文件再 rename，避免进程中断留下半截 JSON。
 *   - 容错读：文件不存在、JSON 损坏、顶层不是对象、带 UTF-8 BOM 等情况都回退为空配置。
 *
 * 接口文档见 `docs/app-config-api.md`
 */
const fs = require('fs');
const path = require('path');

const DEFAULT_FILE_NAME = 'config.json';

/** 允许持久化的配置键 */
const ALLOWED_KEYS = ['mpvPath', 'lastVideoDir', 'lastMpvDir'];

const ALLOWED_KEY_SET = new Set(ALLOWED_KEYS);

function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function parseJsonSafely(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    return null;
  }
}

/**
 * 只保留白名单键与非空字符串值。
 * 空白值（如 '   '）视为无效，与其他非法值一样被丢弃。
 */
function sanitize(raw) {
  const result = {};

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }

  for (const key of ALLOWED_KEYS) {
    const value = raw[key];
    if (typeof value !== 'string' || value.trim().length === 0) {
      continue;
    }
    result[key] = value;
  }

  return result;
}

/**
 * @param {{ baseDir: string, fileName?: string }} options
 * @returns {{ filePath: string, getAll: Function, get: Function, set: Function }}
 */
function createAppConfig(options = {}) {
  const { baseDir, fileName = DEFAULT_FILE_NAME } = options;

  if (typeof baseDir !== 'string' || baseDir.trim().length === 0) {
    throw new Error('createAppConfig 需要有效的 baseDir');
  }

  const filePath = path.join(baseDir, fileName);

  function readAll() {
    let content;
    try {
      content = fs.readFileSync(filePath, 'utf-8');
    } catch (error) {
      return {};
    }

    return sanitize(parseJsonSafely(stripBom(content)));
  }

  function writeAll(data) {
    fs.mkdirSync(baseDir, { recursive: true });

    const tempPath = `${filePath}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');

    try {
      fs.renameSync(tempPath, filePath);
    } catch (error) {
      try {
        fs.rmSync(tempPath, { force: true });
      } catch (cleanupError) {
        // 清理失败不影响原始错误的上抛
      }
      throw error;
    }
  }

  function getAll() {
    return readAll();
  }

  function get(key) {
    if (!ALLOWED_KEY_SET.has(key)) {
      return undefined;
    }
    return readAll()[key];
  }

  /**
   * 合并写入。
   * 语义说明：若补丁中显式出现了某个白名单键、但它的值不合法（非字符串或空白），
   * 则该键会被清除，而不是保留旧值——这样「清空输入框」就能真正清掉配置。
   */
  function set(patch) {
    const cleaned = sanitize(patch);
    const merged = { ...readAll(), ...cleaned };

    if (patch && typeof patch === 'object' && !Array.isArray(patch)) {
      for (const key of ALLOWED_KEYS) {
        if (!Object.prototype.hasOwnProperty.call(patch, key)) {
          continue;
        }
        if (!Object.prototype.hasOwnProperty.call(cleaned, key)) {
          delete merged[key];
        }
      }
    }

    writeAll(merged);
    return merged;
  }

  return { filePath, getAll, get, set };
}

module.exports = {
  createAppConfig,
  ALLOWED_KEYS,
  DEFAULT_FILE_NAME
};
