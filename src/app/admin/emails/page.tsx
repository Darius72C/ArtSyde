import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { CampaignEditor } from "@/components/admin/CampaignEditor";
import { Segments } from "@/components/admin/Segments";
import { WelcomeEditor } from "@/components/admin/WelcomeEditor";
import { AdminPage, DbNotice, Empty, Loading, PageTitle, Panel, StatusLabel, TableScroll, table, td, th } from "@/components/admin/ui";
import { CAMPAIGNS, CAMPAIGN_KINDS, campaignKey, mergeCampaign, type CampaignKind, type CampaignTexts } from "@/lib/campaigns";
import { WELCOME_KEY, mergeWelcome, type WelcomeTexts } from "@/lib/email-texts";
import { requireAdmin } from "@/server/admin/auth";
import { removeSubscriber } from "@/server/admin/campaigns";
import { saveNewsletterOffer } from "@/server/admin/emails";
import { DEFAULT_OFFER_CODE, OFFER_KEY, sourceLabel, type NewsletterOffer } from "@/lib/newsletter";
import { promoLabel } from "@/lib/promos";
import { load } from "@/server/admin/queries";
import { SIGNUP_CREDITS } from "@/server/auth";
import { db } from "@/server/db";
import { campaignEmail } from "@/server/email/campaign";
import { emailAd, emailImage, latestProducts } from "@/server/email/image";
import { emailConfigured } from "@/server/email/send";
import { welcomeEmail } from "@/server/email/welcome";
import { r2Config } from "@/server/r2";

export const metadata: Metadata = { title: "E-mails" };

const BASE = "/admin/emails";
const SAMPLE = { name: "Awa Koné", email: "awa@exemple.com" };
type Tab = "bienvenue" | CampaignKind | "inscrits";
const TABS: { slug: Tab; label: string }[] = [{ slug: "bienvenue", label: "Bienvenue" }, ...CAMPAIGN_KINDS.map((k) => ({ slug: k as Tab, label: CAMPAIGNS[k].label })), { slug: "inscrits", label: "Inscrits" }];
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const when = (d: Date) => d.toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

/** The saved words of a setting, read fresh (this is where they are edited). */
const savedOf = async <T,>(key: string) => ((await db.siteSetting.findUnique({ where: { key } }).catch(() => null))?.value ?? {}) as Partial<T>;

async function Welcome({ configured }: { configured: boolean }) {
  const saved = await savedOf<WelcomeTexts>(WELCOME_KEY);
  const welcome = welcomeEmail({ ...SAMPLE, credits: SIGNUP_CREDITS, image: await emailImage(), texts: mergeWelcome(saved), ad: await emailAd() });
  return (
    <Panel title="Bienvenue — à la création d'un compte">
      <WelcomeEditor saved={saved} initial={{ subject: welcome.subject, html: welcome.html }} configured={configured} imageConfigured={r2Config() !== null} />
    </Panel>
  );
}

async function Campaign({ kind, configured }: { kind: CampaignKind; configured: boolean }) {
  const [saved, image, products, ad, subscribers] = await Promise.all([savedOf<CampaignTexts>(campaignKey(kind)), emailImage(), latestProducts(), emailAd(), db.subscriber.count({ where: { unsubscribedAt: null } }).catch(() => 0)]);
  const e = campaignEmail(kind, mergeCampaign(kind, saved), { ...SAMPLE, image, products, ad });
  return (
    <Panel title={`${CAMPAIGNS[kind].label} — aux inscrits à la newsletter`}>
      <CampaignEditor kind={kind} saved={saved} initial={{ subject: e.subject, html: e.html }} configured={configured} imageConfigured={r2Config() !== null} subscribers={subscribers} />
    </Panel>
  );
}

async function Subscribers() {
  const r = await load(() =>
    Promise.all([
      db.subscriber.findMany({ orderBy: { createdAt: "desc" }, take: 300 }),
      db.subscriber.count({ where: { unsubscribedAt: null } }),
      db.promoCode.findMany({ where: { active: true }, orderBy: { createdAt: "desc" } }),
      savedOf<NewsletterOffer>(OFFER_KEY),
      db.subscriber.groupBy({ by: ["source"], where: { unsubscribedAt: null }, _count: true }),
    ]),
  );
  if (r.problem) return <DbNotice problem={r.problem} />;
  const [rows, active, promos, saved, bySource] = r.data;
  const offer = { code: "code" in saved ? saved.code : DEFAULT_OFFER_CODE };
  return (
    <>
    <Panel title="Offre de bienvenue">
      <p className="-mt-2 mb-5 max-w-2xl text-sm text-muted">
        Le code promo donné à chaque nouvel inscrit : annoncé dans la fenêtre d&apos;inscription qui s&apos;ouvre sur le site, affiché dès l&apos;inscription et envoyé par e-mail. Crée le code dans Promotions (conseil : « une seule commande par numéro » coché).
      </p>
      <form action={saveNewsletterOffer} className="flex flex-wrap items-center gap-3">
        <label className="min-w-[240px] flex-1 sm:max-w-sm">
          <span className="sr-only">Code offert</span>
          <select name="code" defaultValue={offer.code ?? ""} className="field">
            <option value="">Aucun code (la fenêtre propose les nouveautés)</option>
            {promos.map((p) => (
              <option key={p.id} value={p.code}>
                {`${p.code} · ${promoLabel(p)}${p.endsAt ? ` · jusqu'au ${when(p.endsAt)}` : ""}`}
              </option>
            ))}
          </select>
        </label>
        <button className="btn">Enregistrer</button>
      </form>
      {offer.code && !promos.some((p) => p.code === offer.code) && <p className="mt-3 text-sm text-danger">Le code {offer.code} n&apos;existe pas ou n&apos;est pas actif dans Promotions : la fenêtre ne propose pas de remise.</p>}
      {bySource.length > 0 && <p className="mt-5 text-sm text-muted">D&apos;où viennent les inscrits : {bySource.map((b) => `${sourceLabel(b.source)} ${b._count}`).join(" · ")}</p>}
    </Panel>
    <Panel title={`${active} inscrit${active > 1 ? "s" : ""} à la newsletter`}>
      <p className="-mt-2 mb-6 max-w-2xl text-sm text-muted">Les adresses laissées dans la fenêtre d&apos;inscription, le formulaire de l&apos;accueil ou à la commande. Chaque e-mail envoyé contient un lien pour se désabonner. La liste montre les 300 dernières.</p>
      {rows.length ? (
        <TableScroll>
          <table className={`${table} min-w-[640px]`}>
            <thead>
              <tr>
                <th className={th}>Adresse</th>
                <th className={th}>Inscrit le</th>
                <th className={th}>Origine</th>
                <th className={th}>État</th>
                <th className={th}>
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td className={td}>{s.email}</td>
                  <td className={`${td} whitespace-nowrap text-sm tabular-nums text-muted`}>{when(s.createdAt)}</td>
                  <td className={`${td} whitespace-nowrap text-sm text-muted`}>{sourceLabel(s.source)}</td>
                  <td className={td}>{s.unsubscribedAt ? <StatusLabel tone="danger">Désabonné le {when(s.unsubscribedAt)}</StatusLabel> : <StatusLabel tone="ok">Inscrit</StatusLabel>}</td>
                  <td className={`${td} text-right`}>
                    {!s.unsubscribedAt && (
                      <form action={removeSubscriber.bind(null, s.id)}>
                        <button className="text-[15px] text-danger hover:underline">Retirer</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      ) : (
        <Empty title="Personne pour l'instant.">La fenêtre d&apos;inscription du site, le formulaire de l&apos;accueil et la case à cocher de la commande remplissent cette liste.</Empty>
      )}
    </Panel>
    </>
  );
}

async function Emails({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  await requireAdmin();
  const wanted = one((await searchParams).modele);
  const tab = TABS.find((t) => t.slug === wanted)?.slug ?? "bienvenue";
  const configured = emailConfigured();
  return (
    <div className="space-y-5">
      <Panel title="Envoi">
        <p className="text-[15px]">
          {configured ? (
            <span className="text-ok">Brevo est configuré : les e-mails partent.</span>
          ) : (
            <span className="text-new">Brevo n&apos;est pas encore configuré : rien n&apos;est envoyé pour l&apos;instant (les e-mails sont notés dans le journal).</span>
          )}
        </p>
        <p className="mt-2 text-sm text-muted">Variables : BREVO_API_KEY, EMAIL_FROM (adresse vérifiée dans Brevo), et en option EMAIL_FROM_NAME et EMAIL_REPLY_TO.</p>
      </Panel>
      <Segments id="emails" label="Modèle" items={TABS.map((t) => ({ href: `${BASE}?modele=${t.slug}`, label: t.label, active: t.slug === tab }))} />
      {tab === "bienvenue" ? <Welcome configured={configured} /> : tab === "inscrits" ? <Subscribers /> : <Campaign kind={tab} configured={configured} />}
    </div>
  );
}

export default function Page({ searchParams }: PageProps<"/admin/emails">) {
  return (
    <AdminPage>
      <PageTitle eyebrow="E-mails" lines={[{ text: "E-mails.", muted: "Bienvenue, newsletter, promotions, annonces." }]} />
      <Suspense fallback={<Loading />}>
        <Emails searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}
