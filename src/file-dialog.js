const fs = require('fs');
const path = require('path');

const VIDEO_FILE_FILTERS = [
  {
    name: '视频文件',
    extensions: ['mp4', 'mkv', 'avi', 'mov', 'flv', 'wmv', 'webm', 'm4v', 'ts']
  },
  {
    name: '所有文件',
    extensions: ['*']
  }
];

const MPV_EXECUTABLE_FILTERS = [
  {
    name: 'MPV 可执行文件',
    extensions: ['exe', 'com']
  },
  {
    name: '所有文件',
    extensions: ['*']
  }
];

/**
 * 规范化 defaultPath：只有非空字符串才有效。
 * 无效时返回 null，调用方据此**完全不传** defaultPath。
 *
 * 背景（Electron 43 破坏性变更）：dialog 系列方法在未传 defaultPath 时
 * 会固定打开用户 Downloads 目录，且操作系统不再记忆上次目录。
 * 因此「记忆上次目录」必须由应用自己维护并通过 defaultPath 显式传入。
 */
function normalizeDefaultPath(defaultPath) {
  if (typeof defaultPath !== 'string') {
    return null;
  }
  return defaultPath.trim().length === 0 ? null : defaultPath;
}

function withDefaultPath(dialogOptions, defaultPath) {
  const normalized = normalizeDefaultPath(defaultPath);
  if (normalized) {
    dialogOptions.defaultPath = normalized;
  }
  return dialogOptions;
}

function buildVideoFileDialogOptions(options = {}) {
  const dialogOptions = {
    title: '选择影视文件',
    buttonLabel: '选择文件',
    properties: ['openFile'],
    filters: VIDEO_FILE_FILTERS
  };

  return withDefaultPath(dialogOptions, options.defaultPath);
}

function buildMPVDirectoryDialogOptions(options = {}) {
  const dialogOptions = {
    title: '选择 MPV 路径',
    buttonLabel: '选择',
    properties: ['openDirectory', 'openFile'],
    filters: MPV_EXECUTABLE_FILTERS
  };

  return withDefaultPath(dialogOptions, options.defaultPath);
}

function extractSelectedPath(dialogResult) {
  if (!dialogResult || dialogResult.canceled || !Array.isArray(dialogResult.filePaths) || dialogResult.filePaths.length === 0) {
    return null;
  }

  return dialogResult.filePaths[0];
}

/**
 * 由用户选中的路径推导出「下次打开对话框时的默认目录」。
 *
 * 与 Electron 官方示例直接用 `path.dirname` 不同：MPV 路径对话框允许选中
 * 「目录」或「可执行文件」，若对目录再取 dirname 会跳到上一级。
 * 因此这里优先用 `fs.stat` 判断是否为目录。
 *
 * @param {string} selectedPath 用户选中的路径
 * @param {{ stat?: Function }} [options] 可注入 stat 以便单测
 * @returns {string|null} 目录路径；无法推导时返回 null
 */
function resolveDialogDirectory(selectedPath, options = {}) {
  if (typeof selectedPath !== 'string' || selectedPath.trim().length === 0) {
    return null;
  }

  const stat = typeof options.stat === 'function' ? options.stat : fs.statSync;

  try {
    if (stat(selectedPath).isDirectory()) {
      return selectedPath;
    }
  } catch (error) {
    // 路径不存在或无法访问时，按文件处理
  }

  const directory = path.dirname(selectedPath);
  if (!directory || directory === '.' || directory === selectedPath) {
    return null;
  }

  return directory;
}

module.exports = {
  buildVideoFileDialogOptions,
  buildMPVDirectoryDialogOptions,
  extractSelectedPath,
  resolveDialogDirectory
};
