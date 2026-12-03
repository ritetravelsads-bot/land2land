import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Breadcrumbs, GuideHero, OfficialPortalNote, PolicyCard } from "@/components/guides/guide-ui"
import { getStateBySlug, INDIAN_STATES, LAND_POLICY_GUIDES } from "@/lib/land-guides"

type RouteParams = { params: Promise<{ state: string }> }

export function generateStaticParams() {
  return INDIAN_STATES.map(({ slug }) => ({ state: slug }))
}

export async function generateMetadata({ params }: RouteParams): Promise<Metadata> {
  const { state: slug } = await params
  const state = getStateBySlug(slug)
  if (!state) return { title: "Land Guides | Land2Land" }
  return {
    title: `${state.name} Land Guides & Policies | Land2Land`,
    description: `Explore ${state.name} land record, agricultural eligibility, land-use conversion, registration, and due-diligence guides.`,
    alternates: { canonical: `https://land2land.com/guides/${state.slug}` },
  }
}

export default async function StateLandGuidesPage({ params }: RouteParams) {
  const { state: slug } = await params
  const state = getStateBySlug(slug)
  if (!state) notFound()

  return (
    <main className="min-h-screen bg-background">
      <GuideHero eyebrow="State land guides" title={`${state.name} land policies & guides`} description={`Browse practical checklists for researching land eligibility, records, conversion, registration, and title considerations in ${state.name}.`} />
      <Breadcrumbs items={[{ label: "Land guides", href: "/guides" }, { label: state.name }]} />
      <section className="mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {LAND_POLICY_GUIDES.map((policy) => <PolicyCard key={policy.slug} stateSlug={state.slug} stateName={state.name} policy={policy} />)}
        </div>
        <div className="mt-8"><OfficialPortalNote stateSlug={state.slug} stateName={state.name} /></div>
        <p className="mt-5 text-xs leading-relaxed text-muted-foreground">The topics help you prepare questions and documents; they do not summarize every state or district rule. Confirm the current position for the specific parcel before acting.</p>
      </section>
    </main>
  )
}
