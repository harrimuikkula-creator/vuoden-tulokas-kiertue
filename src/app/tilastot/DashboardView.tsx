import Link from "next/link";
import type {
  AnalyticsSummary,
  CityRow,
  CountRow,
  CountryRow,
  RecentVisit,
} from "@/lib/analytics/types";
import type { WaitlistRecord } from "@/lib/ticketNotify/types";
import styles from "./tilastot.module.css";

const RANGES = [
  { key: "7", label: "7 päivää" },
  { key: "30", label: "30 päivää" },
  { key: "all", label: "Koko aika" },
] as const;

const PLACES = [
  { key: "kaikki", label: "Kaikki maat" },
  { key: "suomi", label: "Vain Suomi" },
  { key: "ulkomaat", label: "Ulkomaat" },
] as const;

const DEVICE_FILTERS = [
  { key: "kaikki", label: "Kaikki laitteet" },
  { key: "puhelin", label: "Puhelin" },
  { key: "tabletti", label: "Tabletti" },
  { key: "tietokone", label: "Tietokone" },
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
  waitlists?: WaitlistRecord[];
};

export default function DashboardView({
  summary,
  waitlists = [],
}: DashboardViewProps) {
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
                  href={statsHref(summary, { range: range.key })}
                  aria-current={summary.rangeKey === range.key ? "page" : undefined}
                >
                  {range.label}
                </a>
              ))}
            </nav>
            <div className={styles.actions}>
              <a className={styles.ghost} href={exportHref(summary)}>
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
          <div className={styles.filters}>
            <nav className={styles.ranges} aria-label="Maa">
              {PLACES.map((place) => (
                <a
                  key={place.key}
                  href={statsHref(summary, { place: place.key })}
                  aria-current={summary.place === place.key ? "page" : undefined}
                >
                  {placeLabel(place.key, place.label, summary)}
                </a>
              ))}
            </nav>
            <nav className={styles.ranges} aria-label="Laite">
              {DEVICE_FILTERS.map((device) => (
                <a
                  key={device.key}
                  href={statsHref(summary, { device: device.key })}
                  aria-current={summary.device === device.key ? "page" : undefined}
                >
                  {device.label}
                </a>
              ))}
            </nav>
          </div>
          <p className={styles.filterNote}>
            Ulkomaiset käynnit ovat usein botteja. Vain Suomi jättää ne pois laskuista.
            {summary.placeCounts.tuntematon > 0
              ? ` Ilman maata: ${numberFormat.format(summary.placeCounts.tuntematon)}.`
              : ""}
          </p>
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
              <CountryTable rows={summary.countries} />
              <CityTable rows={summary.cities} />
              <CountTable title="Suosituimmat sivut" noun="Sivu" rows={summary.pages} />
              <CountTable title="Klikatuimmat kohteet" noun="Kohde" rows={summary.clicks} />
              <CountTable title="Klikkaukset koomikoittain" noun="Koomikko" rows={summary.comedians} />
              <TicketTable rows={summary.tickets} />
              <CountTable title="Tulolähteet" noun="Lähde" rows={summary.sources} />
              <DeviceSplit rows={summary.devices} total={summary.totals.visits} />
            </div>
            <RecentVisits rows={summary.recent} />
          </>
        ) : (
          <p className={styles.panel}>Ei tapahtumia valitulla aikavälillä.</p>
        )}

        <WaitlistBackup waitlists={waitlists} />

        <p className={styles.note}>
          Kävijätunniste on karkea salattu tiiviste. Siitä ei näe nimeä, sähköpostia eikä
          IP-osoitetta. Maa ja kaupunki tulevat verkon karkeasta sijainnista. Sama selain
          ja verkko lasketaan yhdeksi kävijäksi. Lippuilmoitusten sähköpostit näkyvät
          yllä vain tällä salasanasuojatulla sivulla (ja Discord-varmuuskopiossa).
        </p>
      </div>
    </>
  );
}

function statsHref(
  summary: AnalyticsSummary,
  patch: { range?: string; place?: string; device?: string },
) {
  const params = new URLSearchParams();
  params.set("range", patch.range ?? summary.rangeKey);
  const place = patch.place ?? summary.place;
  const device = patch.device ?? summary.device;
  if (place !== "kaikki") params.set("maa", place);
  if (device !== "kaikki") params.set("laite", device);
  return `/tilastot?${params.toString()}`;
}

function exportHref(summary: AnalyticsSummary) {
  const page = statsHref(summary, {});
  return page.replace("/tilastot", "/api/tilastot/export");
}

function placeLabel(
  key: (typeof PLACES)[number]["key"],
  label: string,
  summary: AnalyticsSummary,
) {
  if (key === "suomi") {
    return `${label} (${numberFormat.format(summary.placeCounts.suomi)})`;
  }
  if (key === "ulkomaat") {
    return `${label} (${numberFormat.format(summary.placeCounts.ulkomaat)})`;
  }
  return label;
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

function CountryTable({ rows }: { rows: CountryRow[] }) {
  return (
    <section className={styles.panel}>
      <h2>Maat</h2>
      {rows.length ? (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Maa</th>
              <th className={styles.count}>Käynnit</th>
              <th className={styles.count}>Kävijät</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <td className={styles.name}>{row.name}</td>
                <td className={styles.count}>{numberFormat.format(row.count)}</td>
                <td className={styles.count}>{numberFormat.format(row.visitors)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={styles.muted}>Ei vielä maita.</p>
      )}
    </section>
  );
}

function CityTable({ rows }: { rows: CityRow[] }) {
  return (
    <section className={styles.panel}>
      <h2>Kaupungit</h2>
      {rows.length ? (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Kaupunki</th>
              <th>Maa</th>
              <th className={styles.count}>Käynnit</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.country}-${row.name}`}>
                <td className={styles.name}>{row.name}</td>
                <td>{row.country}</td>
                <td className={styles.count}>{numberFormat.format(row.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={styles.muted}>Ei vielä kaupunkeja.</p>
      )}
    </section>
  );
}

function RecentVisits({ rows }: { rows: RecentVisit[] }) {
  return (
    <section className={styles.panel}>
      <h2>Viimeisimmät käynnit</h2>
      {rows.length ? (
        <div className={styles.tableScroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Aika</th>
                <th>Maa</th>
                <th>Kaupunki</th>
                <th>Sivu</th>
                <th>Lähde</th>
                <th>Laite</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={`${row.ts}-${row.path}-${index}`}>
                  <td>{row.time}</td>
                  <td>{row.country}</td>
                  <td>{row.city}</td>
                  <td className={styles.name}>{row.path}</td>
                  <td>{row.source}</td>
                  <td>{DEVICE_LABELS[row.device] || row.device}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={styles.muted}>Ei käyntejä tällä rajauksella.</p>
      )}
    </section>
  );
}

function WaitlistBackup({ waitlists }: { waitlists: WaitlistRecord[] }) {
  const pendingCount = waitlists.reduce(
    (sum, row) => sum + (row.emails?.length || 0),
    0,
  );
  const logCount = waitlists.reduce((sum, row) => sum + (row.log?.length || 0), 0);

  return (
    <section className={styles.panel} aria-labelledby="lippuilmoitukset">
      <h2 id="lippuilmoitukset">Lippuilmoitukset (backup)</h2>
      <p className={styles.muted}>
        Odottavat: {numberFormat.format(pendingCount)} · Lokissa yhteensä:{" "}
        {numberFormat.format(logCount)}. Osoitteet säilyvät lokissa myös
        lähetyksen jälkeen.
      </p>
      {waitlists.length === 0 ? (
        <p className={styles.muted}>Ei vielä ilmoittautumisia.</p>
      ) : (
        <div className={styles.waitlistStack}>
          {waitlists.map((row) => {
            const place =
              [row.venue, row.city].filter(Boolean).join(", ") || row.showId;
            const pending = row.emails || [];
            const history = [...(row.log || [])].sort((a, b) =>
              String(b.subscribedAt).localeCompare(String(a.subscribedAt)),
            );
            return (
              <article key={row.showId} className={styles.waitlistShow}>
                <h3>
                  {place}
                  {row.date ? ` · ${row.date}` : ""}
                </h3>
                {pending.length > 0 ? (
                  <>
                    <p className={styles.waitlistLabel}>Jonossa</p>
                    <ul className={styles.waitlistEmails}>
                      {pending.map((email) => (
                        <li key={`pending-${row.showId}-${email}`}>{email}</li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className={styles.muted}>Ei odottavia osoitteita.</p>
                )}
                {history.length > 0 ? (
                  <>
                    <p className={styles.waitlistLabel}>Historia / backup</p>
                    <div className={styles.tableScroll}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>Sähköposti</th>
                            <th>Ilmoittautui</th>
                            <th>Tila</th>
                          </tr>
                        </thead>
                        <tbody>
                          {history.map((entry) => (
                            <tr
                              key={`${row.showId}-${entry.email}-${entry.subscribedAt}`}
                            >
                              <td className={styles.name}>{entry.email}</td>
                              <td>{formatStamp(entry.subscribedAt)}</td>
                              <td>
                                {entry.notifiedAt
                                  ? `Lähetetty ${formatStamp(entry.notifiedAt)}`
                                  : "Odottaa"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function formatStamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || "—";
  return new Intl.DateTimeFormat("fi-FI", {
    timeZone: "Europe/Helsinki",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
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
