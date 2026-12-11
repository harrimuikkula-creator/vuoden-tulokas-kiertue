import Link from "next/link";
import type { AnalyticsSummary, CountRow } from "@/lib/analytics/types";
import styles from "./tilastot.module.css";

const RANGES = [
  { key: "7", label: "7 päivää" },
  { key: "30", label: "30 päivää" },
  { key: "all", label: "Koko aika" },
] as const;

const DEVICE_LABELS: Record<string, string> = {
  puhelin: "Puhelin",
  tabletti: "Tabletti",
  tietokone: "Tietokone",
  tuntematon: "Tuntematon",
};

const numberFormat = new Intl.NumberFormat("fi-FI");

type DashboardViewProps = {
  summary: AnalyticsSummary;
};

export default function DashboardView({ summary }: DashboardViewProps) {
  const hasData = summary.totals.visits + summary.totals.clicks > 0;

  return (
    <>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <p className={styles.kicker}>Vuoden Tulokas</p>
          <h1 className={styles.title}>Tilastot</h1>
          <p className={styles.period}>{summary.periodLabel}</p>
          <div className={styles.toolbar}>
            <nav className={styles.ranges} aria-label="Aikaväli">
              {RANGES.map((range) => (
                <a
                  key={range.key}
                  href={`/tilastot?range=${range.key}`}
                  aria-current={summary.rangeKey === range.key ? "page" : undefined}
                >
                  {range.label}
                </a>
              ))}
            </nav>
            <div className={styles.actions}>
              <a className={styles.ghost} href={`/api/tilastot/export?range=${summary.rangeKey}`}>
                Lataa CSV
              </a>
              <form method="post" action="/api/tilastot/logout">
                <button className={styles.ghostButton} type="submit">
                  Kirjaudu ulos
                </button>
              </form>
              <Link className={styles.ghost} href="/">
                Sivustolle
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className={styles.content}>
        <section className={styles.stats} aria-label="Yhteenveto">
          <article className={styles.stat}>
            <span>Käynnit</span>
            <strong>{numberFormat.format(summary.totals.visits)}</strong>
          </article>
          <article className={styles.stat}>
            <span>Eri kävijät</span>
            <strong>{numberFormat.format(summary.totals.visitors)}</strong>
          </article>
          <article className={styles.stat}>
            <span>Klikkaukset</span>
            <strong>{numberFormat.format(summary.totals.clicks)}</strong>
          </article>
        </section>

        {hasData ? (
          <>
            <section className={styles.panel} aria-labelledby="paivat">
              <h2 id="paivat">Käynnit ja eri kävijät päivittäin</h2>
              <p className={styles.legend}>
                <span>
                  <i className={styles.swatch} aria-hidden="true" /> Käynnit
                </span>
                <span>
                  <i className={styles.swatchAlt} aria-hidden="true" /> Eri kävijät
                </span>
              </p>
              <DailyChart days={summary.days} />
            </section>

            <div className={styles.grid}>
              <CountTable title="Suosituimmat sivut" noun="Sivu" rows={summary.pages} />
              <CountTable title="Klikatuimmat kohteet" noun="Kohde" rows={summary.clicks} />
              <CountTable title="Klikkaukset koomikoittain" noun="Koomikko" rows={summary.comedians} />
              <TicketTable rows={summary.tickets} />
              <CountTable title="Tulolähteet" noun="Lähde" rows={summary.sources} />
              <DeviceSplit rows={summary.devices} total={summary.totals.visits} />
            </div>
          </>
        ) : (
          <p className={styles.panel}>Ei tapahtumia valitulla aikavälillä.</p>
        )}

        <p className={styles.note}>
          Kävijätunniste on karkea salattu tiiviste. Siitä ei näe nimeä, sähköpostia eikä
          IP-osoitetta. Sama selain ja verkko lasketaan yhdeksi kävijäksi.
        </p>
      </div>
    </>
  );
}

function DailyChart({ days }: { days: AnalyticsSummary["days"] }) {
  const width = Math.max(640, days.length * 36 + 56);
  const height = 230;
  const padLeft = 36;
  const padRight = 20;
  const padTop = 12;
  const padBottom = 32;
  const innerWidth = width - padLeft - padRight;
  const innerHeight = height - padTop - padBottom;
  const max = Math.max(1, ...days.map((day) => Math.max(day.visits, day.visitors)));
  const groupWidth = days.length ? innerWidth / days.length : innerWidth;
  const barWidth = Math.min(14, Math.max(7, groupWidth * 0.3));
  const labelStep = days.length > 40 ? 7 : days.length > 16 ? 3 : 1;
  const ticks = chartTicks(max);

  return (
    <>
    <div
      className={styles.chartScroll}
      style={{ ["--chart-min" as string]: `${Math.max(days.length * 32, 280)}px` }}
    >
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby="paivat">
        {ticks.map((tick) => {
          const y = padTop + innerHeight - (tick / max) * innerHeight;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="rgba(18,18,18,0.12)"
              />
              <text x={padLeft - 6} y={y + 4} textAnchor="end" fontSize="11" fill="#3a3a3a">
                {tick}
              </text>
            </g>
          );
        })}
        {days.map((day, index) => {
          const x = padLeft + index * groupWidth + groupWidth / 2;
          const visitHeight = (day.visits / max) * innerHeight;
          const visitorHeight = (day.visitors / max) * innerHeight;
          const showLabel = index % labelStep === 0 || index === days.length - 1;
          return (
            <g key={day.date}>
              {day.visits > 0 ? (
                <rect
                  x={x - barWidth - 1}
                  y={padTop + innerHeight - visitHeight}
                  width={barWidth}
                  height={visitHeight}
                  fill="#1e3278"
                >
                  <title>{`${day.label}: ${day.visits} käyntiä`}</title>
                </rect>
              ) : null}
              {day.visitors > 0 ? (
                <rect
                  x={x + 1}
                  y={padTop + innerHeight - visitorHeight}
                  width={barWidth}
                  height={visitorHeight}
                  fill="#c62828"
                >
                  <title>{`${day.label}: ${day.visitors} eri kävijää`}</title>
                </rect>
              ) : null}
              {showLabel ? (
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#3a3a3a"
                >
                  {day.label}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
      <table className="sr-only">
        <caption>Käynnit ja eri kävijät päivittäin</caption>
        <thead>
          <tr>
            <th>Päivä</th>
            <th>Käynnit</th>
            <th>Eri kävijät</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.date}>
              <td>{day.date}</td>
              <td>{day.visits}</td>
              <td>{day.visitors}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function chartTicks(max: number) {
  if (max <= 4) return Array.from({ length: max + 1 }, (_, value) => value);
  return [0, Math.round(max / 2), max];
}

function CountTable({
  title,
  noun,
  rows,
}: {
  title: string;
  noun: string;
  rows: CountRow[];
}) {
  const peak = rows[0]?.count || 1;
  return (
    <section className={styles.panel}>
      <h2>{title}</h2>
      {rows.length ? (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{noun}</th>
              <th className={styles.count}>Määrä</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <td className={styles.name}>
                  {row.name}
                  <span className={styles.meter} aria-hidden="true">
                    <span style={{ width: `${Math.max(4, (row.count / peak) * 100)}%` }} />
                  </span>
                </td>
                <td className={styles.count}>{numberFormat.format(row.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={styles.muted}>Ei vielä tietoja.</p>
      )}
    </section>
  );
}

function TicketTable({ rows }: { rows: AnalyticsSummary["tickets"] }) {
  return (
    <section className={styles.panel}>
      <h2>Lippuklikit keikoittain</h2>
      {rows.length ? (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Keikka</th>
              <th>Kaupunki</th>
              <th className={styles.count}>Liput</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <td className={styles.name}>{row.name}</td>
                <td>{row.city || "—"}</td>
                <td className={styles.count}>{numberFormat.format(row.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={styles.muted}>Ei vielä lippuklikkejä.</p>
      )}
    </section>
  );
}

function DeviceSplit({ rows, total }: { rows: CountRow[]; total: number }) {
  return (
    <section className={styles.panel}>
      <h2>Laitteet</h2>
      {total > 0 ? (
        <div className={styles.devices}>
          {rows.map((row) => {
            const share = total ? Math.round((row.count / total) * 100) : 0;
            return (
              <div className={styles.deviceRow} key={row.name}>
                <span>{DEVICE_LABELS[row.name] || row.name}</span>
                <div className={styles.deviceTrack} aria-hidden="true">
                  <span style={{ width: `${share}%` }} />
                </div>
                <strong>
                  {numberFormat.format(row.count)} · {share} %
                </strong>
              </div>
            );
          })}
        </div>
      ) : (
        <p className={styles.muted}>Ei vielä käyntejä.</p>
      )}
    </section>
  );
}
