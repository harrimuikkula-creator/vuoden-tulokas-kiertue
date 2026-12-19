import Image from "next/image";
import type { Metadata } from "next";
import ComedianStage from "@/components/ComedianStage";
import TicketNotify from "@/components/TicketNotify";
import TrackedLink from "@/components/TrackedLink";
import { SITE_CLICK_ATTR, siteClickDataAttr } from "@/lib/trackSiteClick";
import { getSiteContent } from "@/lib/content";
import { loadSiteComedians } from "@/lib/publicCast";
import styles from "./page.module.css";

/** Refresh sheet content about once a minute. */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { copy, assets } = await getSiteContent();
  return {
    title: copy.tourName,
    description: copy.metaDescription,
    openGraph: {
      title: copy.tourName,
      description: copy.metaDescription,
      images: [assets.posterSrc],
      locale: "fi_FI",
      type: "website",
    },
  };
}

export default async function Home() {
  const [{ copy, shows, quotes, assets }, lineup] = await Promise.all([
    getSiteContent(),
    loadSiteComedians(),
  ]);
  const teaserVideoUrl = copy.teaserVideoUrl;

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <nav className={styles.topBar} aria-label="Päänavigaatio">
          <div className={styles.ctaGroup}>
            <a
              className={styles.ctaPrimary}
              href="#keikat"
              {...{
                [SITE_CLICK_ATTR]: siteClickDataAttr({
                  kind: "button",
                  label: copy.navShows,
                  href: "#keikat",
                }),
              }}
            >
              {copy.navShows}
            </a>
            <a
              className={styles.ctaSecondary}
              href="#koomikot"
              {...{
                [SITE_CLICK_ATTR]: siteClickDataAttr({
                  kind: "button",
                  label: copy.navComedians,
                  href: "#koomikot",
                }),
              }}
            >
              {copy.navComedians}
            </a>
          </div>
          <p className={styles.heroTaglineBar}>{copy.tourTagline}</p>
        </nav>
        <div className={styles.heroStage}>
          <div className={styles.heroMedia} aria-hidden="true">
            <Image
              className={`${styles.heroPoster} ${styles.heroPosterFill}`}
              src={assets.posterSrc}
              alt={copy.tourName}
              width={2400}
              height={1350}
              priority
              unoptimized
            />
            {/* Mobiili: leveyteen skaalautuva posteri — bränditeksti ei leikkaudu */}
            <Image
              className={styles.heroPosterIntrinsic}
              src={assets.posterSrcMobile ?? assets.posterSrc}
              alt=""
              width={1143}
              height={1600}
              priority
              sizes="100vw"
            />
            <div className={styles.heroScrim} />
          </div>
          <div className={styles.heroBanner}>
            <div className={styles.heroBannerCopy}>
              <p className={styles.heroTagline}>{copy.tourTagline}</p>
            </div>
            <Image
              className={styles.brandMark}
              src={assets.logoSrc}
              alt={copy.tourName}
              width={840}
              height={560}
              priority
            />
          </div>
        </div>
      </header>

      <main>
        <section className={`${styles.section} ${styles.teaser}`} id="tarina">
          <div className={`${styles.sectionInner} ${styles.teaserGrid}`}>
            <div>
              {copy.storyEyebrow ? (
                <p className={styles.sectionEyebrow}>{copy.storyEyebrow}</p>
              ) : null}
              {copy.storyTitle ? <h2 className={styles.sectionTitle}>{copy.storyTitle}</h2> : null}
              {copy.tourStory ? <p className={styles.sectionLead}>{copy.tourStory}</p> : null}
            </div>
            <div>
              {teaserVideoUrl ? (
                <iframe
                  className={styles.teaserFrame}
                  src={teaserVideoUrl}
                  title="Kiertueen teaser"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className={styles.teaserImageWrap}>
                  <Image
                    className={styles.teaserImage}
                    src={assets.teaserImageSrc}
                    alt={`${copy.tourName} lavalla`}
                    width={1200}
                    height={1600}
                    sizes="(max-width: 860px) 100vw, 50vw"
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {quotes.length > 0 ? (
          <section className={`${styles.section} ${styles.quotes}`} id="arvostelut">
            <div className={styles.sectionInner}>
              {copy.quotesEyebrow ? (
                <p className={styles.sectionEyebrow}>{copy.quotesEyebrow}</p>
              ) : null}
              {copy.quotesTitle ? <h2 className={styles.sectionTitle}>{copy.quotesTitle}</h2> : null}
              <ul className={styles.quoteList}>
                {quotes.map((quote) => (
                  <li key={quote.id} className={styles.quoteItem}>
                    <blockquote>
                      <p className={styles.quoteText}>{quote.text}</p>
                      {quote.attribution ? (
                        <footer className={styles.quoteAttr}>{quote.attribution}</footer>
                      ) : null}
                    </blockquote>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}

        <section className={`${styles.section} ${styles.shows}`} id="keikat">
          <div className={styles.sectionInner}>
            <p className={styles.sectionEyebrow}>{copy.showsEyebrow}</p>
            <h2 className={styles.sectionTitle}>{copy.showsTitle}</h2>
            {copy.showsLead ? <p className={styles.sectionLead}>{copy.showsLead}</p> : null}
            <ul className={styles.showList}>
              {shows.map((show) => {
                const city = show.city.trim();
                const venue = show.venue.trim();
                const heading = city || venue;
                const detail = city && venue ? venue : "";

                return (
                  <li key={show.id} className={styles.showRow}>
                    <time
                      className={styles.showDate}
                      dateTime={
                        show.startTime ? `${show.dateIso}T${show.startTime}` : show.dateIso
                      }
                    >
                      {show.date}
                      {show.startTime ? (
                        <span className={styles.showTime}>
                          klo {show.startTime.replace(":", ".")}
                        </span>
                      ) : null}
                    </time>
                    <div className={styles.showPlace}>
                      {heading ? <h3 className={styles.showCity}>{heading}</h3> : null}
                      {detail ? <p className={styles.showVenue}>{detail}</p> : null}
                    </div>
                    {show.ticketUrl ? (
                      <TrackedLink
                        className={styles.ticketBtn}
                        href={show.ticketUrl}
                        kind="ticket"
                        label={`${show.venue}, ${show.city}`}
                        meta={{
                          city: show.city,
                          venue: show.venue,
                          date: show.date,
                          showId: show.id,
                        }}
                      >
                        {copy.ticketLabel}
                      </TrackedLink>
                    ) : (
                      <div className={styles.ticketNotifySlot}>
                        <TicketNotify
                          showId={show.id}
                          city={show.city}
                          venue={show.venue}
                          date={show.date}
                          notifyLabel={copy.ticketNotifyLabel}
                          emailPlaceholder={copy.ticketNotifyEmailPlaceholder}
                          submitLabel={copy.ticketNotifySubmit}
                          successMessage={copy.ticketNotifySuccess}
                          errorMessage={copy.ticketNotifyError}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section className={`${styles.section} ${styles.comedians}`} id="koomikot">
          <div className={styles.sectionInner}>
            <p className={styles.sectionEyebrow}>{copy.comediansEyebrow}</p>
            <h2 className={styles.sectionTitle}>{copy.comediansTitle}</h2>
            <ComedianStage comedians={lineup} />
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <p className={styles.footerBrand}>{copy.tourName}</p>
          <Image
            className={styles.footerLogo}
            src={assets.logoSrc}
            alt={copy.tourName}
            width={840}
            height={560}
          />
          <p className={styles.footerPrivacy}>
            Tietosuoja: Keräämme anonyymia tilastotietoa sivuston käynneistä ja
            klikkauksista (sijainti, laite, tuloreitti sekä lippu-, some- ja
            klippilinkit). Jos pyydät lippuilmoitusta, tallennamme
            sähköpostiosoitteesi vain kyseisen keikan ilmoitusta varten ja
            poistamme sen lähetyksen jälkeen.{" "}
            <strong>
              Tietoja ei käytetä mainontaan eikä luovuteta eteenpäin.
            </strong>
          </p>
        </div>
      </footer>
    </div>
  );
}
