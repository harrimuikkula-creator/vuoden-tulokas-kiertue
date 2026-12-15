import type { Metadata } from "next";
import { cookies } from "next/headers";
import { aggregateEvents } from "@/lib/analytics/engine.mjs";
import {
  SESSION_COOKIE,
  dashboardPassword,
  sessionToken,
  tokensMatch,
} from "@/lib/analytics/auth.mjs";
import { readAllEvents } from "@/lib/analytics/store.mjs";
import { listWaitlists } from "@/lib/ticketNotify/store.mjs";
import type { WaitlistRecord } from "@/lib/ticketNotify/types";
import DashboardView from "./DashboardView";
import styles from "./tilastot.module.css";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tilastot · Vuoden Tulokas",
  robots: { index: false, follow: false },
};

type TilastotPageProps = {
  searchParams: Promise<{
    range?: string;
    maa?: string;
    laite?: string;
    virhe?: string;
  }>;
};

export default async function TilastotPage({ searchParams }: TilastotPageProps) {
  const query = await searchParams;
  const session = await readSession();

  if (!session.authed) {
    return (
      <main className={styles.shell}>
        <header className={styles.header}>
          <div className={styles.headerInner}>
            <p className={styles.kicker}>Vuoden Tulokas</p>
            <h1 className={styles.title}>Tilastot</h1>
          </div>
        </header>
        <Login configured={session.configured} invalid={query.virhe === "1"} />
      </main>
    );
  }

  try {
    const [events, waitlistsRaw] = await Promise.all([
      readAllEvents(),
      listWaitlists().catch((error) => {
        console.warn("tilastot: waitlist read failed", error);
        return [] as WaitlistRecord[];
      }),
    ]);
    const summary = aggregateEvents(events, {
      range: query.range,
      maa: query.maa,
      laite: query.laite,
    });
    return (
      <main className={styles.shell}>
        <DashboardView summary={summary} waitlists={waitlistsRaw} />
      </main>
    );
  } catch (error) {
    console.error("tilastot: read failed", error);
    return (
      <main className={styles.shell}>
        <header className={styles.header}>
          <div className={styles.headerInner}>
            <p className={styles.kicker}>Vuoden Tulokas</p>
            <h1 className={styles.title}>Tilastot</h1>
          </div>
        </header>
        <p className={styles.login}>Tilastoja ei juuri nyt saatu luettua. Yritä hetken päästä uudelleen.</p>
      </main>
    );
  }
}

async function readSession() {
  const password = dashboardPassword();
  if (!password) return { configured: false, authed: false };
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value || "";
  return {
    configured: true,
    authed: tokensMatch(token, sessionToken(password)),
  };
}

function Login({ configured, invalid }: { configured: boolean; invalid: boolean }) {
  return (
    <section className={styles.login}>
      <h2>Kirjaudu</h2>
      {configured ? (
        <>
          <p className={styles.muted}>
            Sivu näyttää kiertuesivuston käynnit ja klikkaukset. Salasana on vain tätä näkymää varten.
          </p>
          <form className={styles.form} method="post" action="/api/tilastot/login">
            <label htmlFor="password">Salasana</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              autoFocus
            />
            <button className={styles.submit} type="submit">
              Avaa tilastot
            </button>
          </form>
          {invalid ? (
            <p className={styles.error} role="alert">
              Väärä salasana.
            </p>
          ) : null}
        </>
      ) : (
        <p>
          Tilastosivu on lukittu, kunnes Netlifyyn on asetettu ympäristömuuttuja{" "}
          <strong>ANALYTICS_PASSWORD</strong>.
        </p>
      )}
    </section>
  );
}
