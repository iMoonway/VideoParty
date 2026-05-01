function toNonNegativeNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }

  return null;
}

function normalizeTitle(title) {
  if (typeof title !== 'string') {
    return null;
  }

  const trimmed = title.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolveDisplayTitle(mediaTitle, filename, mediaPath) {
  const normalizedMediaTitle = normalizeTitle(mediaTitle);
  if (normalizedMediaTitle) {
    return normalizedMediaTitle;
  }

  const normalizedFilename = normalizeTitle(filename);
  if (normalizedFilename) {
    return normalizedFilename;
  }

  const normalizedPath = normalizeTitle(mediaPath);
  if (!normalizedPath) {
    return null;
  }

  const separators = /[\\/]/;
  const pathSegments = normalizedPath.split(separators).filter(Boolean);
  if (pathSegments.length === 0) {
    return null;
  }

  return normalizeTitle(pathSegments[pathSegments.length - 1]);
}

function formatSeconds(seconds) {
  const normalized = toNonNegativeNumber(seconds);
  if (normalized === null) {
    return '--:--';
  }

  const totalSeconds = Math.floor(normalized);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainSeconds = totalSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(remainSeconds).padStart(2, '0');

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }

  return `${mm}:${ss}`;
}

function buildProgressText(timePos, duration) {
  const normalizedTimePos = toNonNegativeNumber(timePos);
  const normalizedDuration = toNonNegativeNumber(duration);
  const currentText = formatSeconds(normalizedTimePos);
  const durationText = formatSeconds(normalizedDuration);

  if (!normalizedDuration || normalizedTimePos === null) {
    return `进度: ${currentText} / ${durationText}`;
  }

  const progress = Math.min(100, Math.max(0, Math.round((normalizedTimePos / normalizedDuration) * 100)));
  return `进度: ${currentText} / ${durationText} (${progress}%)`;
}

function normalizePlaybackStatus(input = {}) {
  const connected = input.connected !== false;
  const title = normalizeTitle(input.title);
  const timePos = toNonNegativeNumber(input.timePos);
  const duration = toNonNegativeNumber(input.duration);
  const paused = typeof input.paused === 'boolean' ? input.paused : null;

  return {
    connected,
    title,
    displayTitle: connected ? (title || '未知影片') : '未连接 MPV',
    timePos,
    duration,
    paused,
    progressText: buildProgressText(timePos, duration)
  };
}

async function getPropertySafely(client, propertyName) {
  try {
    return await client.getProperty(propertyName);
  } catch (error) {
    return null;
  }
}

async function fetchPlaybackStatus(mpvClient) {
  if (!mpvClient || typeof mpvClient.getProperty !== 'function') {
    return normalizePlaybackStatus({ connected: false });
  }

  const [title, filename, mediaPath, timePos, duration, paused] = await Promise.all([
    getPropertySafely(mpvClient, 'media-title'),
    getPropertySafely(mpvClient, 'filename'),
    getPropertySafely(mpvClient, 'path'),
    getPropertySafely(mpvClient, 'time-pos'),
    getPropertySafely(mpvClient, 'duration'),
    getPropertySafely(mpvClient, 'pause')
  ]);

  return normalizePlaybackStatus({
    connected: true,
    title: resolveDisplayTitle(title, filename, mediaPath),
    timePos,
    duration,
    paused
  });
}

module.exports = {
  formatSeconds,
  buildProgressText,
  normalizePlaybackStatus,
  fetchPlaybackStatus
};
