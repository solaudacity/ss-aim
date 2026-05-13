// Google Calendar 連携
const CAL_NAME = "Ss aim";

const getToken = () => localStorage.getItem("sa_gcal_token");

const apiCall = async (url, options = {}) => {
  const token = getToken();
  if (!token) throw new Error("NO_TOKEN");
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  if (res.status === 401) {
    localStorage.removeItem("sa_gcal_token");
    throw new Error("TOKEN_EXPIRED");
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`API_ERROR_${res.status}: ${text}`);
  }
  if (res.status === 204) return null;
  const ct = res.headers.get("content-type") || "";
  return ct.includes("json") ? res.json() : null;
};

// 「Ss aim」カレンダーを取得or作成
export const ensureCalendar = async () => {
  const cached = localStorage.getItem("sa_gcal_id");
  if (cached) return cached;

  const list = await apiCall(
    "https://www.googleapis.com/calendar/v3/users/me/calendarList"
  );
  const found = list.items?.find((c) => c.summary === CAL_NAME);
  if (found) {
    localStorage.setItem("sa_gcal_id", found.id);
    return found.id;
  }

  const created = await apiCall(
    "https://www.googleapis.com/calendar/v3/calendars",
    {
      method: "POST",
      body: JSON.stringify({ summary: CAL_NAME, timeZone: "Asia/Tokyo" }),
    }
  );
  localStorage.setItem("sa_gcal_id", created.id);
  return created.id;
};

// 日付YYYY-MM-DD + 分(0-1440+) -> ISO文字列(JST起点)
const toISO = (dateStr, mins) => {
  const baseDate = new Date(`${dateStr}T00:00:00+09:00`);
  baseDate.setMinutes(baseDate.getMinutes() + mins);
  return baseDate.toISOString();
};

// Googleカレンダーに予定を作成または更新
export const upsertEvent = async (
  calId,
  { taskId, title, dateStr, startMin, durMin, domainLabel, done }
) => {
  const start = toISO(dateStr, startMin);
  const end = toISO(dateStr, startMin + durMin);

  const body = {
    summary: done ? `✓ ${title}` : title,
    description: `[Ss aim] ${domainLabel || ""}`,
    start: { dateTime: start, timeZone: "Asia/Tokyo" },
    end: { dateTime: end, timeZone: "Asia/Tokyo" },
    extendedProperties: { private: { ssAimTaskId: taskId } },
  };

  const existingId = await findEventByTaskId(calId, taskId);
  if (existingId) {
    return apiCall(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
        calId
      )}/events/${existingId}`,
      { method: "PUT", body: JSON.stringify(body) }
    );
  }
  return apiCall(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calId
    )}/events`,
    { method: "POST", body: JSON.stringify(body) }
  );
};

export const deleteEvent = async (calId, taskId) => {
  const existingId = await findEventByTaskId(calId, taskId);
  if (!existingId) return;
  await apiCall(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calId
    )}/events/${existingId}`,
    { method: "DELETE" }
  );
};

const findEventByTaskId = async (calId, taskId) => {
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
    calId
  )}/events?privateExtendedProperty=${encodeURIComponent(
    "ssAimTaskId=" + taskId
  )}&showDeleted=false`;
  const res = await apiCall(url);
  return res.items?.[0]?.id || null;
};

// 期間内のイベント取得（Ss aimタグ付きのみ）
export const fetchEvents = async (calId, fromDate, toDate) => {
  const timeMin = new Date(`${fromDate}T00:00:00+09:00`).toISOString();
  const timeMax = new Date(`${toDate}T23:59:59+09:00`).toISOString();
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
    calId
  )}/events?timeMin=${timeMin}&timeMax=${timeMax}&singleEvents=true&maxResults=250&showDeleted=false`;
  const res = await apiCall(url);
  return (res.items || []).filter(
    (e) => e.extendedProperties?.private?.ssAimTaskId
  );
};

// GCalイベントからローカルschedMapを補正（GCal->アプリ方向の同期）
// 戻り値: { taskId, startMin, durMin, dateStr, title, gcalEventId }
export const fetchAllSsAimEvents = async (calId, daysFromToday = 60) => {
  const today = new Date();
  const future = new Date();
  future.setDate(future.getDate() + daysFromToday);
  const past = new Date();
  past.setDate(past.getDate() - 30);

  const fromDate = past.toISOString().slice(0, 10);
  const toDate = future.toISOString().slice(0, 10);

  const events = await fetchEvents(calId, fromDate, toDate);
  return events.map((e) => {
    const start = new Date(e.start.dateTime);
    const end = new Date(e.end.dateTime);
    const dateStr =
      start.toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }); // YYYY-MM-DD
    const startMin =
      start.getHours() * 60 + start.getMinutes();
    const durMin = Math.round((end - start) / 60000);
    return {
      taskId: e.extendedProperties.private.ssAimTaskId,
      title: e.summary?.replace(/^✓ /, "") || "",
      dateStr,
      startMin,
      durMin,
      gcalEventId: e.id,
    };
  });
};
