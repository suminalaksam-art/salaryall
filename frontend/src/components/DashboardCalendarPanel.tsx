import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, DollarSign } from 'lucide-react';

export interface CalendarEventItem {
  id: string;
  date: string; // YYYY-MM-DD
  endDate?: string; // optional range end YYYY-MM-DD
  title: string;
  subtitle: string;
  kind: 'attendance' | 'leave' | 'payroll';
}

interface DashboardCalendarPanelProps {
  events: CalendarEventItem[];
  actionLabel: string;
  onActionClick: () => void;
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const DashboardCalendarPanel: React.FC<DashboardCalendarPanelProps> = ({
  events,
  actionLabel,
  onActionClick,
}) => {
  const today = useMemo(() => new Date(), []);
  const [viewMonth, setViewMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDate, setSelectedDate] = useState(() => toDateKey(today));

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const cells: Array<{ dateKey: string; dayNum: number; inMonth: boolean }> = [];

    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const d = new Date(year, month - 1, dayNum);
      cells.push({ dateKey: toDateKey(d), dayNum, inMonth: false });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      cells.push({ dateKey: toDateKey(d), dayNum: day, inMonth: true });
    }

    const remainder = (7 - (cells.length % 7)) % 7;
    for (let nextDay = 1; nextDay <= remainder; nextDay++) {
      const d = new Date(year, month + 1, nextDay);
      cells.push({ dateKey: toDateKey(d), dayNum: nextDay, inMonth: false });
    }

    return cells;
  }, [viewMonth]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of events) {
      if (!ev.date) continue;
      if (ev.endDate && ev.endDate >= ev.date) {
        const start = new Date(`${ev.date}T00:00:00`);
        const end = new Date(`${ev.endDate}T00:00:00`);
        let guard = 0;
        for (let cur = new Date(start); cur <= end && guard < 31; cur.setDate(cur.getDate() + 1)) {
          const key = toDateKey(cur);
          const list = map.get(key) || [];
          list.push(ev);
          map.set(key, list);
          guard += 1;
        }
      } else {
        const list = map.get(ev.date) || [];
        list.push(ev);
        map.set(ev.date, list);
      }
    }
    return map;
  }, [events]);

  const selectedDayEvents = eventsByDate.get(selectedDate) || [];
  const selectedDateObj = new Date(`${selectedDate}T00:00:00`);
  const selectedHeading = Number.isNaN(selectedDateObj.getTime())
    ? selectedDate
    : selectedDateObj.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        weekday: 'long',
      });

  const monthLabel = viewMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const todayKey = toDateKey(today);

  return (
    <aside
      aria-label="Schedule and activity calendar"
      className="surface-card flex h-full flex-col rounded-2xl p-5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-display text-sm font-semibold text-[#0F172A]">{selectedHeading}</div>
          <div className="text-xs text-slate-500">{monthLabel}</div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
            }
            className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-[#ECFDF5] hover:text-[#047857]"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
            }
            className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-[#ECFDF5] hover:text-[#047857]"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Month Grid */}
      <div className="mt-4">
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500">
          {WEEKDAYS.map((wd, idx) => (
            <div key={idx} className="py-1">
              {wd}
            </div>
          ))}
        </div>

        <div className="mt-1 grid grid-cols-7 gap-1 text-center">
          {calendarCells.map((cell) => {
            const dayEvents = eventsByDate.get(cell.dateKey) || [];
            const isSelected = cell.dateKey === selectedDate;
            const isToday = cell.dateKey === todayKey;
            const hasLeave = dayEvents.some((e) => e.kind === 'leave');
            const hasPayroll = dayEvents.some((e) => e.kind === 'payroll');
            const hasAttendance = dayEvents.some((e) => e.kind === 'attendance');

            let btnStyle = 'text-slate-700 hover:bg-[#F8FAFC]';
            if (!cell.inMonth) {
              btnStyle = 'text-slate-300 hover:bg-slate-50';
            } else if (isSelected) {
              btnStyle = 'bg-[#10B981] text-white font-semibold shadow-sm';
            } else if (hasPayroll) {
              btnStyle = 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] font-semibold';
            } else if (hasLeave) {
              btnStyle = 'bg-amber-50 text-amber-800 border border-amber-200 font-semibold';
            } else if (isToday) {
              btnStyle = 'border border-[#10B981] text-[#047857] font-semibold';
            }

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => setSelectedDate(cell.dateKey)}
                className={`relative mx-auto flex h-8 w-8 items-center justify-center rounded-full font-mono text-xs transition-colors ${btnStyle}`}
              >
                {cell.dayNum}
                {!isSelected && cell.inMonth && (hasAttendance || hasLeave || hasPayroll) && (
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-0.5 h-1 w-1 rounded-full ${
                      hasPayroll
                        ? 'bg-[#047857]'
                        : hasLeave
                          ? 'bg-amber-600'
                          : 'bg-[#10B981]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#E2E8F0] pt-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#047857]" aria-hidden="true" />
            Payroll
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-600" aria-hidden="true" />
            Leave
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#10B981]" aria-hidden="true" />
            Attendance
          </span>
        </div>
      </div>

      {/* Day Activity Timeline */}
      <div className="mt-5 flex flex-1 flex-col border-t border-[#E2E8F0] pt-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#0F172A]">Day Activity</span>
          <span className="font-mono text-[11px] text-slate-500">
            {selectedDayEvents.length} {selectedDayEvents.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
          {selectedDayEvents.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl bg-[#F8FAFC] px-4 py-7 text-center">
              <CalendarDays className="h-5 w-5 text-slate-400" />
              <p className="mt-2 text-xs font-medium text-slate-700">No entries on this date</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Select a highlighted date or log new activity.
              </p>
            </div>
          ) : (
            selectedDayEvents.slice(0, 6).map((ev) => {
              const cardClasses =
                ev.kind === 'payroll'
                  ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                  : ev.kind === 'leave'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0]';

              const iconColor =
                ev.kind === 'payroll'
                  ? 'text-[#047857]'
                  : ev.kind === 'leave'
                    ? 'text-amber-700'
                    : 'text-[#10B981]';

              const Icon =
                ev.kind === 'payroll'
                  ? DollarSign
                  : ev.kind === 'leave'
                    ? CalendarDays
                    : Clock;

              return (
                <div
                  key={ev.id}
                  className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 ${cardClasses}`}
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/90">
                    <Icon className={`h-3.5 w-3.5 ${iconColor}`} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold">{ev.title}</div>
                    <div className="mt-0.5 truncate font-mono text-[11px] opacity-80">
                      {ev.subtitle}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={onActionClick}
          className="mt-4 w-full whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#A7F3D0] hover:bg-[#ECFDF5] hover:text-[#047857]"
        >
          {actionLabel}
        </button>
      </div>
    </aside>
  );
};
