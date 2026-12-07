import { useTranslation } from "react-i18next";

const text = {
  en: {
    avatar: "Digital avatar", recorded: "Record myself", loadingAvatars: "Loading avatars…",
    unavailableAvatar: "The selected avatar is unavailable. Choose another avatar.",
    selected: "Selected", dropVideo: "Drop your recording here", chooseVideo: "Choose video",
    replaceVideo: "Replace video", videoHint: "Video files only · Up to 4 GB · One file at a time",
    preparingVideo: "Reading video…", uploadingVideo: "Uploading video…",
    uploadProgress: "Video upload progress", pending: "Wait for the current job to finish before changing the presenter or recording.",
  },
  zh: {
    avatar: "数字人", recorded: "自己录", loadingAvatars: "正在读取数字人…",
    unavailableAvatar: "已选数字人暂不可用，请重新选择。",
    selected: "已选择", dropVideo: "将自己的口播视频拖到这里", chooseVideo: "选择视频",
    replaceVideo: "替换视频", videoHint: "仅支持视频 · 不超过 4 GB · 每次一个文件",
    preparingVideo: "正在读取视频…", uploadingVideo: "正在上传视频…",
    uploadProgress: "视频上传进度", pending: "当前任务完成前，不能更换数字人或上传视频。",
  },
};

export function useWorkPresenterText() {
  const { i18n } = useTranslation();
  return text[i18n.language.startsWith("zh") ? "zh" : "en"];
}
