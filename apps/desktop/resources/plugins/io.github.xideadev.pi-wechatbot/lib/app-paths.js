"use strict";

/**
 * 解析 PI-Desktop 的真实数据根目录。
 *
 * 背景：插件原先把所有路径硬编码成 ~/.pi-desktop，但桌面端的开发版 / 自定义
 * 数据目录（如 ~/.pi-desktop-dev）会把 sessions 与 pi.sqlite 放在别处，
 * 导致「会话列表 / 新建会话 / 回复推送」全部读不到文件且不报错。
 *
 * 策略：按候选顺序返回第一个真实存在数据的目录，最后回落到官方目录。
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const HAS_DATA = (dir) => {
  try {
    return (
      fs.existsSync(path.join(dir, "sessions")) ||
      fs.existsSync(path.join(dir, "pi.sqlite"))
    );
  } catch {
    return false;
  }
};

function resolveAppDataDir() {
  const candidates = [];
  if (process.env.PI_DESKTOP_DATA_DIR) candidates.push(process.env.PI_DESKTOP_DATA_DIR);
  candidates.push(path.join(os.homedir(), ".pi-desktop-dev"));
  candidates.push(path.join(os.homedir(), ".pi-desktop"));

  for (const dir of candidates) {
    if (HAS_DATA(dir)) return dir;
  }
  return candidates[candidates.length - 1];
}

function resolveSessionsDir() {
  return path.join(resolveAppDataDir(), "sessions");
}

function resolveDbPath() {
  return path.join(resolveAppDataDir(), "pi.sqlite");
}

module.exports = {
  resolveAppDataDir,
  resolveSessionsDir,
  resolveDbPath,
};
