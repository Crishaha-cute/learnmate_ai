import { useEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { useWorkspace } from "../hooks/useWorkspace";
import { activitySummary, buildHeatmapWeeks, calendarDateLabel } from "../services/activityHeatmap";
import "../styles/study-heatmap.css";

interface Tooltip { key: string; x: number; y: number; below: boolean }

export function StudyActivityHeatmap() {
  const { calendar, calendarLoading, calendarError, refreshCalendar } = useWorkspace();
  const [selected, setSelected] = useState("");
  const [tooltip, setTooltip] = useState<Tooltip | null>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const [isMobileHeatmap, setIsMobileHeatmap] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 599px)").matches);
  const [windowOffset, setWindowOffset] = useState(0);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 599px)");
    const onChange = () => setIsMobileHeatmap(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const allWeeks = useMemo(() => calendar ? buildHeatmapWeeks(calendar.start_date, calendar.end_date, calendar.days) : [], [calendar]);
  const mobilePageSize = 15;
  const maxOffset = Math.max(0, allWeeks.length - mobilePageSize);
  const clampedOffset = Math.min(windowOffset, maxOffset);
  const weeks = useMemo(() => {
    if (!isMobileHeatmap || allWeeks.length <= mobilePageSize) return allWeeks;
    const end = allWeeks.length - clampedOffset;
    const start = Math.max(0, end - mobilePageSize);
    return allWeeks.slice(start, end);
  }, [allWeeks, clampedOffset, isMobileHeatmap]);
  const cells = useMemo(() => weeks.flatMap(week => week.cells).filter(cell => cell !== null), [weeks]);
  const selectedKey = cells.some(cell => cell.key === selected) ? selected : calendar?.end_date ?? "";
  const selectedCell = cells.find(cell => cell.key === selectedKey) ?? null;
  const hoveredCell = cells.find(cell => cell.key === tooltip?.key) ?? null;

  useEffect(() => {
    if (!calendar) return;
    const timer = window.setInterval(() => {
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: calendar.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
      const value = (type: string) => parts.find(part => part.type === type)?.value;
      if (`${value("year")}-${value("month")}-${value("day")}` !== calendar.end_date) void refreshCalendar();
    }, 60000);
    return () => window.clearInterval(timer);
  }, [calendar, refreshCalendar]);

  const showTooltip = (key: string, event: MouseEvent<HTMLButtonElement> | FocusEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setTooltip({ key, x: Math.min(window.innerWidth - 140, Math.max(140, rect.left + rect.width / 2)), y: rect.top < 100 ? rect.bottom + 8 : rect.top, below: rect.top < 100 });
  };
  const navigate = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const offset = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    const next = cells[Math.max(0, Math.min(cells.length - 1, index + offset))];
    setSelected(next.key);
    scrollArea.current?.querySelector<HTMLButtonElement>(`[data-date="${next.key}"]`)?.focus();
  };

  return <section className="progress-panel progress-calendar" aria-labelledby="calendar-title" aria-busy={calendarLoading}>
    <div className="progress-panel-heading heatmap-heading"><div><span className="progress-eyebrow">PAST YEAR</span><h2 id="calendar-title">Study streak calendar</h2><p>Saved account activity.</p></div></div>
    {calendarError && <p className="form-error" role="alert">{calendarError} <button className="text-action" onClick={() => void refreshCalendar()}>Retry</button></p>}
    {!calendar && calendarLoading && <div className="heatmap-loading" role="status" aria-label="Loading study activity"><div /><div /><span>Loading activity…</span></div>}
    {calendar && <>
      <div className="heatmap-summary" aria-label="Study streak summary"><div><strong>{calendar.current_streak}</strong><span>Current streak</span></div><div><strong>{calendar.longest_streak}</strong><span>Longest streak</span></div><div><strong>{calendar.total_active_days}</strong><span>Active days · past year</span></div></div>
      <div className="heatmap-layout">
        <div className="heatmap-weekday-labels" aria-hidden="true"><span>Mon</span><span /><span>Wed</span><span /><span>Fri</span><span /><span /></div>
        <div ref={scrollArea} className="heatmap-scroll" role="region" aria-label="Study activity; scroll horizontally or use arrow keys on dates" tabIndex={0} onScroll={() => setTooltip(null)}>
          <div className="heatmap-content" style={{ "--heatmap-columns": weeks.length } as CSSProperties}>
            <div className="heatmap-month-row" aria-hidden="true">{weeks.map((week, index) => week.monthLabel && <span key={week.key} style={{ gridColumnStart: index + 1 }}>{week.monthLabel}</span>)}</div>
            <div className="heatmap-weeks">{weeks.map(week => <div className="heatmap-week" key={week.key}>{week.cells.map((cell, row) => cell ? <button key={cell.key} type="button" data-date={cell.key} className={`heatmap-cell heatmap-level-${cell.intensity}${cell.key === calendar.end_date ? " is-today" : ""}${cell.key === selectedKey ? " is-selected" : ""}`} aria-label={`${calendarDateLabel(cell.key)}: ${activitySummary(cell)}`} aria-pressed={cell.key === selectedKey} aria-current={cell.key === calendar.end_date ? "date" : undefined} aria-describedby={tooltip?.key === cell.key ? "study-activity-tooltip" : undefined} tabIndex={cell.key === selectedKey ? 0 : -1} onClick={() => setSelected(cell.key)} onKeyDown={event => navigate(event, cells.findIndex(item => item.key === cell.key))} onMouseEnter={event => showTooltip(cell.key, event)} onMouseLeave={() => setTooltip(null)} onFocus={event => { setSelected(cell.key); showTooltip(cell.key, event); }} onBlur={() => setTooltip(null)} /> : <span className="heatmap-cell heatmap-empty" key={`${week.key}-${row}`} aria-hidden="true" />)}</div>)}</div>
          </div>
        </div>
      </div>
      <div className="heatmap-footer">
        <div className="heatmap-legend" aria-label={`Activity intensity: ${calendar.intensity_thresholds.join(", ")} minimum activities`}><span>Less</span>{calendar.intensity_thresholds.map((minimum, level) => <i className={`heatmap-cell heatmap-level-${level}`} key={minimum} aria-hidden="true" />)}<span>More</span></div>
        {isMobileHeatmap && allWeeks.length > mobilePageSize && (
          <div className="heatmap-pager" aria-label="Calendar weeks navigation">
            <button type="button" disabled={clampedOffset >= maxOffset} onClick={() => setWindowOffset(o => Math.min(maxOffset, o + mobilePageSize))}>Older</button>
            <button type="button" disabled={clampedOffset <= 0} onClick={() => setWindowOffset(o => Math.max(0, o - mobilePageSize))}>Newer</button>
          </div>
        )}
        {calendar.total_active_days === 0 && <span className="heatmap-empty-note">Complete a review to begin.</span>}
      </div>
      <div className="heatmap-day-detail" aria-live="polite"><strong>{calendarDateLabel(selectedKey)}</strong><span>{activitySummary(selectedCell)}</span></div>
      {tooltip && hoveredCell && createPortal(<div id="study-activity-tooltip" className={`heatmap-tooltip${tooltip.below ? " is-below" : ""}`} role="tooltip" style={{ left: tooltip.x, top: tooltip.y }}><strong>{calendarDateLabel(hoveredCell.key)}</strong><span>{activitySummary(hoveredCell)}</span></div>, document.body)}
    </>}
  </section>;
}
