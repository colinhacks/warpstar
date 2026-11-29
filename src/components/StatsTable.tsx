import type { Forecast, RepoStats } from "../lib/history";
import { formatCount, formatDay, formatFull, formatPercent, formatRate } from "../lib/format";

export interface StatsRow {
  key: string;
  name: string;
  color: string;
  stats: RepoStats;
  forecast: Forecast | null;
}

interface StatsTableProps {
  rows: StatsRow[];
  showForecast: boolean;
  forecastDays: number;
}

const th = "px-4 py-2.5 text-xs font-medium whitespace-nowrap text-ink-3";
const td = "tabular px-4 py-3 text-right whitespace-nowrap text-ink";

export function StatsTable({ rows, showForecast, forecastDays }: StatsTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className={`${th} w-full text-left`}>
              Repository
            </th>
            <th scope="col" className={`${th} text-right`}>
              Stars
            </th>
            <th scope="col" className={`${th} text-right`}>
              New
            </th>
            <th scope="col" className={`${th} text-right`}>
              Per day
            </th>
            <th scope="col" className={`${th} text-right`}>
              Best day
            </th>
            <th scope="col" className={`${th} text-right`} title="Days with at least one new star">
              Active days
            </th>
            {showForecast && (
              <th scope="col" className={`${th} text-right`}>
                In {forecastDays} days
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, name, color, stats, forecast }) => {
            const [owner, repo] = name.split("/");
            return (
              <tr key={key} className="border-b border-line last:border-0">
                <th scope="row" className="px-4 py-3 text-left font-normal whitespace-nowrap">
                  <span className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="h-[3px] w-3 shrink-0 rounded-full"
                      style={{ background: color }}
                    />
                    <span>
                      <span className="text-ink-3">{owner}/</span>
                      <span className="font-medium text-ink">{repo}</span>
                    </span>
                  </span>
                </th>
                <td className={td} title={formatFull(stats.total)}>
                  {formatCount(stats.total)}
                </td>
                <td className={td} title={formatFull(stats.gained)}>
                  {stats.gained > 0 ? `+${formatCount(stats.gained)}` : "0"}
                </td>
                <td className={td}>{formatRate(stats.perDay)}</td>
                <td className={td}>
                  {stats.best ? (
                    <>
                      {formatCount(stats.best.count)}
                      <span className="ml-1.5 text-ink-3">{formatDay(stats.best.day)}</span>
                    </>
                  ) : (
                    <span className="text-ink-3">None</span>
                  )}
                </td>
                <td className={td}>{formatPercent(stats.activeShare)}</td>
                {showForecast && (
                  <td className={td} title={forecast ? formatFull(forecast.to.value) : undefined}>
                    {forecast ? (
                      <>
                        ≈ {formatCount(forecast.to.value)}
                        <span className="ml-1.5 text-ink-3">{formatRate(forecast.slope)}/day</span>
                      </>
                    ) : (
                      <span className="text-ink-3">Not enough data</span>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
