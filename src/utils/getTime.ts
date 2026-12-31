import { toast } from "@/ui/toast";

// 时钟
export const getCurrentTime = () => {
  const time = new Date();
  const year = time.getFullYear();
  const month = String(time.getMonth() + 1).padStart(2, "0");
  const day = String(time.getDate()).padStart(2, "0");
  const hour = String(time.getHours()).padStart(2, "0");
  const minute = String(time.getMinutes()).padStart(2, "0");
  const second = String(time.getSeconds()).padStart(2, "0");
  const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday: weekdays[time.getDay()]!,
  };
};

// 时光胶囊
export const getTimeCapsule = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const date = now.getDate();

  const buildItem = (name: string, total: number, passed: number) => {
    const clampedPassed = Math.min(total, Math.max(0, passed));
    const remaining = total - clampedPassed;
    const percentage = ((clampedPassed / total) * 100).toFixed(2);
    return { name, total, passed: clampedPassed, remaining, percentage };
  };

  const dayPassed = now.getHours();
  const weekPassed = (now.getDay() + 6) % 7;
  const monthTotal = new Date(year, month + 1, 0).getDate();
  const monthPassed = date - 1;

  const startOfYear = new Date(year, 0, 1);
  const startOfNextYear = new Date(year + 1, 0, 1);
  const startOfToday = new Date(year, month, date);
  const msPerDay = 24 * 60 * 60 * 1000;
  const yearTotal = Math.round((startOfNextYear.getTime() - startOfYear.getTime()) / msPerDay);
  const yearPassed = Math.round((startOfToday.getTime() - startOfYear.getTime()) / msPerDay);

  return {
    day: buildItem("今日", 24, dayPassed),
    week: buildItem("本周", 7, weekPassed),
    month: buildItem("本月", monthTotal, monthPassed),
    year: buildItem("本年", yearTotal, yearPassed),
  };
};

// 欢迎提示
export const helloInit = () => {
  const hour = new Date().getHours();
  let hello: string;
  if (hour < 5) {
    hello = "凌晨好，该睡了啦！";
  } else if (hour < 7) {
    hello = "早上好，起的真早哦~";
  } else if (hour < 9) {
    hello = "早上好，又是新的一天~";
  } else if (hour < 11) {
    hello = "上午好！";
  } else if (hour < 14) {
    hello = "中午好，辛苦了一个上午，补充下能量吧~";
  } else if (hour < 17) {
    hello = "下午好！";
  } else if (hour < 18) {
    hello = "傍晚好，吃顿美味的晚餐休息休息吧~";
  } else if (hour < 22) {
    hello = "晚上好，娱乐一下，放松心情~";
  } else if (hour < 23) {
    hello = "深夜好！夜深了，晚安噢w";
  } else {
    hello = "深夜好！都快凌晨了啦，早点休息哦~";
  }
  toast(`${hello} 欢迎来到我的主页`);
};

// 默哀模式
const anniversaries: Record<string, string> = {
  "4.4": "清明节",
  "5.12": "汶川大地震纪念日",
  "7.7": "中国人民抗日战争纪念日",
  "9.18": "九·一八事变纪念日",
  "12.13": "南京大屠杀死难者国家公祭日",
};
export const checkDays = () => {
  const myDate = new Date();
  const mon = myDate.getMonth() + 1;
  const date = myDate.getDate();
  const key = `${mon}.${date}`;
  if (Object.prototype.hasOwnProperty.call(anniversaries, key)) {
    const gray = document.createElement("style");
    gray.innerHTML = "html{filter: grayscale(100%)}";
    document.head.appendChild(gray);
    toast(`今天是${anniversaries[key]}`);
  }
};

const parseLocalDate = (value: Date | string): Date | null => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const parsed = new Date(year, month - 1, day);
    if (parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day) {
      return parsed;
    }
    return null;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

// 建站日期统计
export const siteDateStatistics = (input: Date | string) => {
  const startDate = parseLocalDate(input);
  if (!startDate) return "";
  const currentDate = new Date();
  let years = currentDate.getFullYear() - startDate.getFullYear();
  let months = currentDate.getMonth() - startDate.getMonth();
  let days = currentDate.getDate() - startDate.getDate();

  if (days < 0) {
    months -= 1;
    const daysInPreviousMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 0).getDate();
    days += daysInPreviousMonth;
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  if (years < 0) return "";
  return `本站已经苟活了 ${years} 年 ${months} 月 ${days} 天`;
};
